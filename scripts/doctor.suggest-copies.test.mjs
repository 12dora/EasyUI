/**
 * `easyui-doctor --suggest` 的「抄来的库代码」检测器用例(suggest-copied-*):内存文件系统,每个检测器一个正例与若干反例。
 * 库的导出面与文案目录由测试自己写进「已安装包」(api-surface.json、src/*labels*.ts),不依赖真实库。
 */
import { describe, expect, it } from "vitest";

import { ROOT, memoryFs, withChanges } from "./__fixtures__/doctor-host.mjs";
import { scopedFs } from "./doctor-core.mjs";
import { runSuggest } from "./doctor-suggest.mjs";

const LIB_DIR = "apps/web/node_modules/@easy-enterprise/ui";
const APPS = [{ dir: "apps/web" }];

const PLAYWRIGHT_EXPORTS = {
  ALIGNMENT_TOLERANCE_PX: "const",
  AlignKit: "type",
  collectAlignmentViolations: "function",
  installKit: "function",
  openStable: "function",
  seedLocalStorage: "function",
  settle: "function",
};

const SURFACE = {
  entries: {
    ".": {
      usePrefersReducedMotion: "hook",
      useHasPermission: "hook",
      useUiLocale: "hook",
      useAsyncData: "hook",
      useShellIdentity: "hook",
      useStickyStuck: "hook",
      StatCard: "component",
      Card: "component",
      formatThing: "function",
      createEnterpriseLabelCatalog: "function",
      LOCAL_ACCOUNTS_LABEL_CATALOG: "const",
    },
    "./primitives": { usePrefersReducedMotion: "hook", useHasPermission: "hook", useStickyStuck: "hook", StatCard: "component", Card: "component" },
    "./enterprise": { createEnterpriseLabelCatalog: "function" },
    "./enterprise-local-accounts": { LOCAL_ACCOUNTS_LABEL_CATALOG: "const" },
    "./testing/playwright": PLAYWRIGHT_EXPORTS,
  },
};

/** 库文案目录:`key0: "目录文案0"` … 共 count 条。 */
function libraryCatalogSource(count) {
  const rows = Array.from({ length: count }, (_, index) => `    key${index}: "目录文案${index}",`);
  return ["export const LOCAL_ACCOUNTS_LABEL_CATALOG = {", '  "zh-CN": {', ...rows, "  },", "};"].join("\n");
}

/** 宿主里的文案对象:前 same 条与库目录相同,其余是宿主自己的文案。 */
function hostCatalogSource(total, same) {
  const rows = Array.from({ length: total }, (_, index) => `  key${index}: "${index < same ? "目录文案" : "宿主自己的文案"}${index}",`);
  return `export const labels = {\n${rows.join("\n")}\n};`;
}

/** sources 的键相对 apps/web;installed:false 表示库没装(没有 surface 也没有源码,退回 CLI 自己的包)。 */
function suggest(sources, { surface = SURFACE, library = {}, installed = true, version = "0.14.0" } = {}) {
  const files = { [`${LIB_DIR}/package.json`]: JSON.stringify({ name: "@easy-enterprise/ui", version }) };
  if (installed) {
    files[`${LIB_DIR}/api-surface.json`] = JSON.stringify(surface);
    for (const [name, code] of Object.entries(library)) files[`${LIB_DIR}/${name}`] = code;
  }
  for (const [name, code] of Object.entries(sources)) files[`apps/web/${name}`] = code;
  return runSuggest({ fs: scopedFs(memoryFs(withChanges(files)), ROOT), apps: APPS });
}

function hits(checks, id) {
  return checks.filter((check) => check.id === id && check.status === "warn");
}

const LIB_FILE = { "src/enterprise-local-accounts/local-accounts-labels.ts": libraryCatalogSource(24) };

describe("suggest-copied-hook", () => {
  it("自写的同名 Hook(函数声明 / 箭头函数)报,给出子路径 import 与行号", () => {
    const code = [
      "export function usePrefersReducedMotion() {",
      "  return false;",
      "}",
      "export const useStickyStuck = () => false;",
    ].join("\n");
    const found = hits(suggest({ "lib/motion.ts": code }), "suggest-copied-hook");
    expect(found.map((check) => [check.file, check.line, check.replacement])).toEqual([
      ["apps/web/lib/motion.ts", 1, 'import { usePrefersReducedMotion } from "@easy-enterprise/ui/primitives";'],
      ["apps/web/lib/motion.ts", 4, 'import { useStickyStuck } from "@easy-enterprise/ui/primitives";'],
    ]);
    expect(found[0]?.detail).toContain("usePrefersReducedMotion");
    expect(found[0]?.fix).toContain("@easy-enterprise/ui/primitives");
  });

  it("依赖 Provider 的库 Hook(useHasPermission / useUiLocale)同名也不报:换成库版本会改行为", () => {
    const code = [
      "export function useHasPermission(code: string) {",
      "  return useShellIdentity().permissions.includes(code);",
      "}",
      "export const useUiLocale = () => 'zh-CN';",
    ].join("\n");
    expect(hits(suggest({ "lib/permission.ts": code }), "suggest-copied-hook")).toEqual([]);
  });

  it("从库导入(含别名包装)、库没有的名字、非 use 函数、已有专门检测器的名字、测试文件都不报", () => {
    const wrapper = [
      'import { usePrefersReducedMotion as useLibMotion } from "@easy-enterprise/ui/primitives";',
      "export function usePrefersReducedMotion() { return useLibMotion(); }",
    ].join("\n");
    const imported = 'import { useStickyStuck } from "@easy-enterprise/ui";\nexport const x = useStickyStuck;';
    const own = "export function useOwnThing() { return 1; }\nexport function formatThing() { return 2; }";
    const covered = "export function useAsyncData() { return null; }\nexport function useShellIdentity() { return null; }";
    const test = "function usePrefersReducedMotion() { return true; }";
    const found = suggest({ "a.ts": wrapper, "b.tsx": imported, "c.ts": own, "d.ts": covered, "e.test.ts": test });
    expect(hits(found, "suggest-copied-hook")).toEqual([]);
  });

  it("库没有这个导出(surface 里没有)时同名函数不报", () => {
    const surface = { entries: { ".": { useStickyStuck: "hook" } } };
    const found = suggest({ "a.ts": "export function usePrefersReducedMotion() { return false; }" }, { surface });
    expect(hits(found, "suggest-copied-hook")).toEqual([]);
  });
});

describe("suggest-copied-component", () => {
  it("自写的 StatCard 报,指向库组件", () => {
    const found = hits(suggest({ "components/stat-card.tsx": "export function StatCard() { return null; }" }), "suggest-copied-component");
    expect(found.map((check) => [check.line, check.replacement])).toEqual([[1, 'import { StatCard } from "@easy-enterprise/ui/primitives";']]);
  });

  it("同名通用组件(Card)、包装库 StatCard 的、库没有该组件的都不报", () => {
    const wrapper = 'import { StatCard as LibStatCard } from "@easy-enterprise/ui";\nexport function StatCard() { return <LibStatCard />; }';
    const generic = "export function Card() { return null; }";
    const found = suggest({ "a.tsx": wrapper, "b.tsx": generic });
    expect(hits(found, "suggest-copied-component")).toEqual([]);
    const surface = { entries: { ".": { Card: "component" } } };
    expect(hits(suggest({ "c.tsx": "export function StatCard() { return null; }" }, { surface }), "suggest-copied-component")).toEqual([]);
  });
});

describe("suggest-copied-playwright", () => {
  it("带库独有记号的名字凑到 2 个、或普通名字凑到 3 个就报,给出 testing/playwright 的 import", () => {
    const distinctive = "export function installKit() {}\nexport function collectAlignmentViolations() {}";
    const plain = "export async function openStable() {}\nexport async function settle() {}\nexport const seedLocalStorage = async () => {};";
    const found = hits(suggest({ "e2e/align.ts": distinctive, "e2e/helpers.mjs": plain }), "suggest-copied-playwright");
    expect(found.map((check) => [check.file, check.line])).toEqual([
      ["apps/web/e2e/align.ts", 1],
      ["apps/web/e2e/helpers.mjs", 1],
    ]);
    expect(found[0]?.replacement).toBe('import { installKit, collectAlignmentViolations } from "@easy-enterprise/ui/testing/playwright";');
    expect(found[0]?.fix).toContain("@easy-enterprise/ui/testing/playwright");
  });

  it("抄来的页内工具箱(window.__easyAlignKit)报,行号指向它", () => {
    const code = ["const a = 1;", "window.__easyAlignKit = { tolerance: 1 };"].join("\n");
    const found = hits(suggest({ "e2e/kit.js": code }), "suggest-copied-playwright");
    expect(found.map((check) => check.line)).toEqual([2]);
    expect(found[0]?.detail).toContain("__easyAlignKit");
  });

  it("只有两个普通名字、从库导入、库没有该入口、无关文件都不报", () => {
    const two = "export async function openStable() {}\nexport async function settle() {}";
    const imported = [
      'import { installKit, collectAlignmentViolations } from "@easy-enterprise/ui/testing/playwright";',
      "export const run = () => [installKit, collectAlignmentViolations];",
    ].join("\n");
    const found = suggest({ "e2e/a.ts": two, "e2e/b.ts": imported, "e2e/c.ts": "export const x = 1;" });
    expect(hits(found, "suggest-copied-playwright")).toEqual([]);
    const surface = { entries: { ".": { Card: "component" } } };
    expect(hits(suggest({ "e2e/d.ts": "export function installKit() {}\nexport function collectAlignmentViolations() {}" }, { surface }), "suggest-copied-playwright")).toEqual([]);
  });
});

describe("suggest-copied-label-catalog", () => {
  it("整份贴进来的文案目录(≥20 条、≥60% 相同)报,指向库导出的目录", () => {
    const found = hits(suggest({ "i18n/labels.ts": hostCatalogSource(24, 20) }, { library: LIB_FILE }), "suggest-copied-label-catalog");
    expect(found.map((check) => [check.file, check.line])).toEqual([["apps/web/i18n/labels.ts", 1]]);
    expect(found[0]?.detail).toContain("20/24");
    expect(found[0]?.detail).toContain("src/enterprise-local-accounts/local-accounts-labels.ts");
    expect(found[0]?.replacement).toBe('import { LOCAL_ACCOUNTS_LABEL_CATALOG } from "@easy-enterprise/ui/enterprise-local-accounts";');
    expect(found[0]?.fix).toContain("createEnterpriseLabelCatalog");
  });

  it("嵌在 zh-CN 层里的整份目录也报,且只报最外层命中的一处", () => {
    const code = `export const catalog = { "zh-CN": ${hostCatalogSource(22, 22).replace("export const labels = ", "").replace(/;$/, "")}, en: {} };`;
    const found = hits(suggest({ "i18n/catalog.ts": code }, { library: LIB_FILE }), "suggest-copied-label-catalog");
    expect(found).toHaveLength(1);
  });

  it("相同比例不足 60%、不足 20 条、测试文件、库没装源码都不报", () => {
    const options = { library: LIB_FILE };
    expect(hits(suggest({ "a.ts": hostCatalogSource(24, 12) }, options), "suggest-copied-label-catalog")).toEqual([]);
    expect(hits(suggest({ "a.ts": hostCatalogSource(19, 19) }, options), "suggest-copied-label-catalog")).toEqual([]);
    expect(hits(suggest({ "a.test.ts": hostCatalogSource(24, 24) }, options), "suggest-copied-label-catalog")).toEqual([]);
    expect(hits(suggest({ "a.ts": hostCatalogSource(24, 24) }), "suggest-copied-label-catalog")).toEqual([]);
  });
});

describe("suggest-easyframe-mocks", () => {
  const route = (quote) => `export async function mock(page) { await page.route(${quote}**/api/v1/**${quote}, handler); }`;

  it("e2e / spec 里 page.route 平台接口且未导入 installEasyFrameMocks 时报,三种引号都认", () => {
    const found = hits(
      suggest(
        { "e2e/platform.ts": route('"'), "tests/routes.spec.ts": route("'"), "e2e/helpers.mjs": route("`") },
        { version: "0.18.0" },
      ),
      "suggest-easyframe-mocks",
    );
    expect(found.map((check) => [check.file, check.line, check.replacement])).toEqual([
      ["apps/web/e2e/helpers.mjs", 1, "installEasyFrameMocks(page, { fallback: … })"],
      ["apps/web/e2e/platform.ts", 1, "installEasyFrameMocks(page, { fallback: … })"],
      ["apps/web/tests/routes.spec.ts", 1, "installEasyFrameMocks(page, { fallback: … })"],
    ]);
    expect(found[0]?.fix).toContain("@easy-enterprise/ui/testing/playwright");
    expect(found[0]?.detail).toContain("installEasyFrameMocks");
  });

  it("已导入 installEasyFrameMocks、非 e2e/spec、库低于 0.18 都不报", () => {
    const imported = [
      'import { installEasyFrameMocks } from "@easy-enterprise/ui/testing/playwright";',
      route('"'),
    ].join("\n");
    const aliased = [
      'import { installEasyFrameMocks as mockApi } from "@easy-enterprise/ui/testing/playwright";',
      route('"'),
    ].join("\n");
    const page = route('"');
    const ignored = `// easyui-suggest-ignore suggest-easyframe-mocks\n${page}`;
    const found = suggest(
      { "e2e/a.ts": imported, "e2e/b.ts": aliased, "e2e/c.ts": ignored, "lib/mock.ts": page },
      { version: "0.18.0" },
    );
    expect(hits(found, "suggest-easyframe-mocks")).toEqual([]);
    expect(hits(suggest({ "e2e/platform.ts": page }, { version: "0.17.0" }), "suggest-easyframe-mocks")).toEqual([]);
  });
});

describe("suggest-copied-* 汇总", () => {
  it("干净的宿主没有任何 suggest-copied-* 警告,扫描汇总仍是 pass", () => {
    const found = suggest({ "a.ts": "export const x = 1;" }, { library: LIB_FILE });
    expect(found.filter((check) => check.id.startsWith("suggest-copied-"))).toEqual([]);
    expect(found.find((check) => check.id === "suggest-scan")?.status).toBe("pass");
  });
});
