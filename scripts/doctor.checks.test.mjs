/**
 * `easyui-doctor` 的补充用例:smells 接线的解析、vitest inline 的静态读取(正则 / 无法判断)、vitest 预设的识别、
 * Dockerfile 按阶段判定、--app 时锁文件只看所选 importer。基础用例见 doctor.test.mjs。
 */
import { describe, expect, it } from "vitest";

import { ROOT, goodHost, memoryFs, patchJson, withChanges } from "./__fixtures__/doctor-host.mjs";
import { runDoctor, scopedFs } from "./doctor-core.mjs";

function diagnose(files, app = null) {
  return runDoctor({ fs: scopedFs(memoryFs(files), ROOT), app });
}

function pick(report, id) {
  const all = report.checks.filter((check) => check.id === id);
  return all.find((check) => check.status !== "pass") ?? all[0];
}

const SMELLS = 'import smells from "@easy-enterprise/ui/eslint-smells";\nexport default [...smells];\n';

function withScripts(files, name, scripts) {
  return patchJson(files, name, (pkg) => ({ ...pkg, scripts }));
}

describe("smells 接线", () => {
  it("GATES.md 写法:展开进 eslint.config.mjs,脚本用默认 --config", () => {
    const files = withScripts(withChanges({ "apps/web/eslint.smells.config.mjs": null, "apps/web/eslint.config.mjs": SMELLS }), "apps/web/package.json", {
      test: "vitest run",
      lint: "easyui-check-smells --config eslint.config.mjs --targets src app --baseline .code-smells-baseline.json",
    });
    expect(pick(diagnose(files), "smells-wiring")?.status).toBe("pass");
    const implicit = withScripts(files, "apps/web/package.json", { test: "vitest run", lint: "next lint && easyui-check-smells --targets app" });
    expect(pick(diagnose(implicit), "smells-wiring")?.status).toBe("pass");
  });

  it("config 没展开片段、文件不存在、没有脚本都是警告", () => {
    const plain = withChanges({ "apps/web/eslint.smells.config.mjs": "export default [];\n" });
    expect(pick(diagnose(plain), "smells-wiring")?.detail).toContain("没有展开");
    expect(pick(diagnose(withChanges({ "apps/web/eslint.smells.config.mjs": null })), "smells-wiring")?.detail).toContain("不存在");
    const none = withScripts(goodHost(), "apps/web/package.json", { test: "vitest run" });
    const check = pick(diagnose(none), "smells-wiring");
    expect(check?.status).toBe("warn");
    expect(check?.detail).toContain("没有 easyui-check-smells");
    expect(diagnose(none).ok).toBe(true);
  });

  it("根 package.json 接线:--targets 覆盖本应用才算(多应用工作区子应用形态)", () => {
    const base = withScripts(goodHost(), "apps/web/package.json", { test: "vitest run" });
    const rootScript = (targets) => ({
      ...base,
      "package.json": JSON.stringify({ packageManager: "pnpm@11.2.2", scripts: { smells: `easyui-check-smells --config eslint.smells.config.mjs --targets ${targets} --baseline b.json` } }),
      "eslint.smells.config.mjs": SMELLS,
    });
    expect(pick(diagnose(rootScript("src apps/web/app apps/web/components")), "smells-wiring")?.status).toBe("pass");
    const miss = pick(diagnose(rootScript("src apps/other/app")), "smells-wiring");
    expect(miss?.status).toBe("warn");
    expect(miss?.detail).toContain("没有覆盖 apps/web");
  });
});

describe("vitest inline 的静态读取", () => {
  const config = (inline) => withChanges({ "apps/web/vitest.config.ts": `${inline.prelude ?? ""}export default { esbuild: { jsx: "automatic" }, test: { server: { deps: { ${inline.body} } } } };` });
  const status = (inline) => pick(diagnose(config(inline)), "vitest-inline")?.status;

  it("正则字面量匹配本包就算:转义斜杠与 [\\\\/] 两种写法", () => {
    expect(status({ body: String.raw`inline: [/@easy-enterprise\/ui/]` })).toBe("pass");
    expect(status({ body: String.raw`inline: [/framer-motion/, /@easy-enterprise[\\/]ui/]` })).toBe("pass");
  });

  it("只有别的正则(motion)仍然失败", () => {
    const check = pick(diagnose(config({ body: String.raw`inline: [/framer-motion/, /[\\/]motion[\\/]/]` })), "vitest-inline");
    expect(check?.status).toBe("fail");
  });

  it("变量、展开、简写读不出来:警告「无法静态判断」,不拦退出码", () => {
    for (const inline of [
      { prelude: "const inline = ['x'];\n", body: "inline" },
      { body: "inline: someList" },
      { body: 'inline: [...extra, "motion"]' },
    ]) {
      const report = diagnose(config(inline));
      const check = pick(report, "vitest-inline");
      expect(check?.status, inline.body).toBe("warn");
      expect(check?.detail).toContain("无法静态判断");
      expect(report.ok).toBe(true);
    }
  });
});

describe("vitest 预设", () => {
  const INLINE_ONLY = 'export default { esbuild: { jsx: "automatic" }, test: { server: { deps: { inline: ["@easy-enterprise/ui"] } } } };';
  const config = (text) => withChanges({ "apps/web/vitest.config.ts": text });

  it("金样用预设:vitest-preset 通过,vitest-inline 认预设提供的 inline", () => {
    const report = diagnose(goodHost());
    expect(pick(report, "vitest-preset")?.status).toBe("pass");
    const inline = pick(report, "vitest-inline");
    expect(inline?.status).toBe("pass");
    expect(inline?.detail).toContain("预设");
  });

  it("自己写 inline、不用预设:只给警告,修复里是一行写法", () => {
    const report = diagnose(config(INLINE_ONLY));
    expect(pick(report, "vitest-inline")?.status).toBe("pass");
    const check = pick(report, "vitest-preset");
    expect(check?.status).toBe("warn");
    expect(check?.fix).toContain("easyUiVitestPreset({ root: import.meta.dirname })");
    expect(report.ok).toBe(true);
  });

  it("as 改名与命名空间导入都认;只引入不调用、注释里的调用不算", () => {
    const status = (text) => pick(diagnose(config(text)), "vitest-preset")?.status;
    expect(status('import { easyUiVitestPreset as ui } from "@easy-enterprise/ui/vitest"\nexport default mergeConfig(ui({ root: __dirname }), {})')).toBe("pass");
    expect(status('import * as easy from "@easy-enterprise/ui/vitest";\nexport default mergeConfig(easy.easyUiVitestPreset(), {});')).toBe("pass");
    expect(status(`import { easyUiVitestPreset } from "@easy-enterprise/ui/vitest";\n${INLINE_ONLY}`)).toBe("warn");
    expect(status(`// mergeConfig(easyUiVitestPreset(), {})\n${INLINE_ONLY}`)).toBe("warn");
    expect(pick(diagnose(config('import { easyUiVitestPreset } from "@easy-enterprise/ui/vitest";\nexport default {};')), "vitest-inline")?.status).toBe("fail");
  });

  it("从同一入口拆成多条 import 也认", () => {
    const split = 'import { PREBUNDLE } from "@easy-enterprise/ui/vitest";\nimport { easyUiVitestPreset } from "@easy-enterprise/ui/vitest";\nexport default mergeConfig(easyUiVitestPreset(), { esbuild: { jsx: "automatic" } });';
    const report = diagnose(config(split));
    expect(pick(report, "vitest-preset")?.status).toBe("pass");
    expect(pick(report, "vitest-inline")?.status).toBe("pass");
  });

  it("没有 vitest.config 时看带 test 配置的 vite.config(EasyAuth 形态)", () => {
    const shared = (body) => withChanges({ "apps/web/vitest.config.ts": null, "apps/web/vite.config.ts": body });
    const PRESET_VITE = 'import { easyUiVitestPreset } from "@easy-enterprise/ui/vitest";\nimport { defineConfig, mergeConfig } from "vitest/config";\nexport default defineConfig(({ command }) => mergeConfig(easyUiVitestPreset({ root: import.meta.dirname }), { esbuild: { jsx: "automatic" }, build: {}, test: { environment: "jsdom" } }));';
    const adopted = diagnose(shared(PRESET_VITE));
    for (const id of ["vitest-inline", "vitest-preset", "vitest-esbuild-jsx"]) {
      expect(pick(adopted, id)?.status, id).toBe("pass");
      expect(pick(adopted, id)?.file, id).toBe("apps/web/vite.config.ts");
    }
    const inlineOnly = diagnose(shared('import { defineConfig } from "vite";\nexport default defineConfig({ esbuild: { jsx: "automatic" }, test: { server: { deps: { inline: ["@easy-enterprise/ui"] } } } });'));
    expect(pick(inlineOnly, "vitest-inline")?.status).toBe("pass");
    expect(pick(inlineOnly, "vitest-preset")?.status).toBe("warn");
    const buildOnly = diagnose(shared('import { defineConfig } from "vite";\nexport default defineConfig({ build: {} });'));
    expect(pick(buildOnly, "vitest-inline")?.status).toBe("fail");
    expect(pick(buildOnly, "vitest-preset")?.status).toBe("skip");
  });
});

describe("Dockerfile 按阶段判定", () => {
  const docker = (body) => withChanges({ "apps/web/Dockerfile": body });
  const check = (body) => pick(diagnose(docker(body)), "dockerfile-vendor-first");

  it("每个安装依赖的阶段都要有 vendor:第二个阶段缺失会点名", () => {
    const result = check("FROM node AS deps\nCOPY vendor ./vendor\nRUN pnpm install\nFROM node AS other\nCOPY package.json ./\nRUN pnpm install\n");
    expect(result?.status).toBe("fail");
    expect(result?.detail).toContain("阶段 other");
  });

  it("单个 tgz 路径、COPY . . 都算;COPY . . 在说明里点出", () => {
    expect(check("FROM node\nCOPY vendor/easy-enterprise-ui-0.6.1.tgz ./vendor/\nRUN pnpm install\n")?.status).toBe("pass");
    const dot = check("FROM node\nCOPY package.json ./\nCOPY . .\nRUN pnpm install\n");
    expect(dot?.status).toBe("pass");
    expect(dot?.detail).toContain("COPY . .(第 3 行)");
  });

  it("COPY --from 带来 node_modules 的阶段可以没有 vendor;续行里的 install 也认", () => {
    const reuse = check("FROM node AS deps\nCOPY vendor ./vendor\nRUN pnpm install\nFROM node AS builder\nCOPY --from=deps /app/node_modules ./node_modules\nRUN pnpm install --offline\n");
    expect(reuse?.status).toBe("pass");
    const wrapped = check("FROM node\nRUN corepack enable && \\\n    pnpm install --frozen-lockfile\n");
    expect(wrapped?.status).toBe("fail");
    expect(wrapped?.detail).toContain("第 2 行");
  });

  it("只有 COPY --from 别的阶段的 vendor 不算", () => {
    expect(check("FROM node\nCOPY --from=base /app/vendor ./vendor\nRUN pnpm install\n")?.status).toBe("fail");
  });
});

describe("--app 与锁文件", () => {
  const LOCK = `lockfileVersion: '9.0'

importers:

  .: {}

  apps/web:
    dependencies:
      '@easy-enterprise/ui':
        specifier: file:../../vendor/easy-enterprise-ui-0.6.1.tgz
        version: file:vendor/easy-enterprise-ui-0.6.1.tgz

  apps/other:
    dependencies:
      '@easy-enterprise/ui':
        specifier: workspace:*
        version: link:../../packages/easy-enterprise

packages: {}
`;
  const files = withChanges({
    "pnpm-lock.yaml": LOCK,
    "apps/other/package.json": JSON.stringify({ dependencies: { "@easy-enterprise/ui": "file:../../vendor/easy-enterprise-ui-0.6.1.tgz" } }),
  });

  it("不指定 --app:别的应用 importer 里的残留也算", () => {
    const check = pick(diagnose(files), "legacy-submodule-refs");
    expect(check?.status).toBe("fail");
    expect(check?.detail).toContain("pnpm-lock.yaml:");
  });

  it("--app web:只看 web 的 importer 块,通过", () => {
    expect(pick(diagnose(files, "web"), "legacy-submodule-refs")?.status).toBe("pass");
  });

  it("--app other:命中的是 other 的块,行号不变", () => {
    const check = pick(diagnose(files, "other"), "legacy-submodule-refs");
    expect(check?.status).toBe("fail");
    expect(check?.detail).toContain("pnpm-lock.yaml:17 link:");
  });

  it("根包是另一个应用时,--app 不扫根 package.json 的残留", () => {
    const root = JSON.stringify({ packageManager: "pnpm@11.2.2", dependencies: { "@easy-enterprise/ui": "workspace:*" }, scripts: { "ui:test": "x" } });
    const mixed = withChanges({ "package.json": root });
    expect(pick(diagnose(mixed), "legacy-submodule-refs")?.status).toBe("fail");
    expect(pick(diagnose(mixed, "web"), "legacy-submodule-refs")?.status).toBe("pass");
  });
});
