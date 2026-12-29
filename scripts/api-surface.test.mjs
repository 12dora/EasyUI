/**
 * 公共 API 快照脚本的单测。
 *
 * 快照写错同样只会"变绿":漏分类、漏入口都意味着导出面被悄悄改掉却没人知道。
 * 这里盯三件事:名字分类规则、快照 diff 的方向性、以及在一个真实的小型临时包上跑完整流程。
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  checkSurface,
  classifyName,
  collectDataParts,
  diffDataParts,
  diffSurfaces,
  extractDataParts,
  formatDataPartDiff,
  formatDiff,
  generateSurface,
  selectEntries,
  serializeSurface,
} from "./api-surface.mjs";

const VALUE = { isValue: true, isClass: false, isCallable: false };

describe("classifyName", () => {
  it("非值导出一律是 type", () => {
    expect(classifyName("ButtonProps", { ...VALUE, isValue: false })).toBe("type");
  });

  it("use 前缀的可调用值是 hook", () => {
    expect(classifyName("useToggle", { ...VALUE, isCallable: true })).toBe("hook");
  });

  it("PascalCase 的可调用值是 component", () => {
    expect(classifyName("Button", { ...VALUE, isCallable: true })).toBe("component");
  });

  it("小写开头的可调用值是 function,不可调用的值是 const", () => {
    expect(classifyName("formatDate", { ...VALUE, isCallable: true })).toBe("function");
    expect(classifyName("MOTION", VALUE)).toBe("const");
    expect(classifyName("Context", VALUE)).toBe("const");
  });

  it("class 优先于可调用判断", () => {
    expect(classifyName("Store", { ...VALUE, isClass: true, isCallable: true })).toBe("class");
  });

  it("use 后接小写不算 hook", () => {
    expect(classifyName("user", { ...VALUE, isCallable: true })).toBe("function");
  });
});

describe("selectEntries", () => {
  const exportsField = {
    ".": "./src/index.ts",
    "./theme.css": "./src/theme.css",
    "./primitives/*": "./src/primitives/*.tsx",
    "./antd": "./src/antd/index.tsx",
    "./antd/theme": "./src/antd/theme.ts",
    "./eslint-smells": "./eslint.smells.config.mjs",
  };
  let root;

  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "easyui-api-entries-"));
    mkdirSync(path.join(root, "src/primitives"), { recursive: true });
    for (const name of ["button.tsx", "form.tsx", "button.test.tsx", "button.behavior.test.tsx", "index.ts", "notes.md"]) {
      writeFileSync(path.join(root, "src/primitives", name), "export {};\n");
    }
    mkdirSync(path.join(root, "src/primitives/nested"));
    writeFileSync(path.join(root, "src/primitives/nested/deep.tsx"), "export {};\n");
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("没有 root 时只保留显式 .ts/.tsx 入口", () => {
    expect(selectEntries(exportsField).map(([key]) => key)).toEqual([".", "./antd", "./antd/theme"]);
  });

  it("通配导出逐文件展开,排除测试、非 tsx 与子目录", () => {
    const entries = selectEntries(exportsField, root);

    expect(entries.filter(([key]) => key.startsWith("./primitives/"))).toEqual([
      ["./primitives/button", "./src/primitives/button.tsx"],
      ["./primitives/form", "./src/primitives/form.tsx"],
    ]);
  });

  it("通配目录不存在时展开为空,显式入口优先于同名展开项", () => {
    expect(selectEntries({ "./nope/*": "./src/nope/*.tsx" }, root)).toEqual([]);
    const entries = selectEntries({ "./primitives/button": "./src/x.ts", "./primitives/*": "./src/primitives/*.tsx" }, root);

    expect(entries.filter(([key]) => key === "./primitives/button")).toEqual([["./primitives/button", "./src/x.ts"]]);
  });
});

describe("selectEntries 的 .mjs 入口", () => {
  let root;

  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "easyui-api-mjs-"));
    mkdirSync(path.join(root, "src/tool"), { recursive: true });
    writeFileSync(path.join(root, "src/tool/index.mjs"), "export const A = 1;\n");
    writeFileSync(path.join(root, "src/tool/index.d.mts"), "export const A: number;\n");
    writeFileSync(path.join(root, "bin.mjs"), "export {};\n");
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("带 .d.mts 声明的 .mjs 入口按声明文件进快照,没有声明的 .mjs 不是入口", () => {
    const entries = selectEntries({ "./tool": "./src/tool/index.mjs", "./bin": "./bin.mjs" }, root);

    expect(entries).toEqual([["./tool", "./src/tool/index.d.mts"]]);
  });

  it("generateSurface 能展开 .d.mts 声明的导出", () => {
    writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "fixture", exports: { "./tool": "./src/tool/index.mjs" } }));

    expect(generateSurface(root).entries["./tool"]).toEqual({ A: "const" });
  });
});

describe("diffSurfaces", () => {
  it("完全一致时没有差异", () => {
    const surface = { ".": { Button: "component" } };

    expect(diffSurfaces(surface, surface)).toEqual({});
  });

  it("识别新增 / 移除 / 种类变更,并按入口归类", () => {
    const before = { ".": { Button: "component", gone: "function", Tone: "type" } };
    const after = { ".": { Button: "component", Tone: "const", fresh: "hook" } };

    expect(diffSurfaces(before, after)).toEqual({
      ".": { added: ["fresh"], removed: ["gone"], changed: ["Tone(type -> const)"] },
    });
  });

  it("整个入口新增或消失都算差异", () => {
    const diff = diffSurfaces({ ".": { A: "type" } }, { "./shell": { B: "type" } });

    expect(diff["."].removed).toEqual(["A"]);
    expect(diff["./shell"].added).toEqual(["B"]);
  });

  it("formatDiff 输出每个入口的中文分组", () => {
    const text = formatDiff({ ".": { added: ["X"], removed: [], changed: ["Y(type -> const)"] } });

    expect(text).toContain("新增: X");
    expect(text).toContain("变更: Y(type -> const)");
    expect(text).not.toContain("移除");
  });
});

describe("在临时包上生成快照", () => {
  let root;
  const silent = { error: () => undefined };

  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "easyui-api-surface-"));
    mkdirSync(path.join(root, "src"));
    writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({
        name: "fixture",
        exports: { ".": "./src/index.ts", "./theme.css": "./src/theme.css", "./ui/*": "./src/ui/*.ts" },
      }),
    );
    mkdirSync(path.join(root, "src/ui"));
    writeFileSync(path.join(root, "src/ui/chip.ts"), "export const CHIP = 1;\n");
    writeFileSync(
      path.join(root, "src/lib.ts"),
      [
        "export interface BoxProps { size: number }",
        "export type Tone = 'a' | 'b';",
        "export const LIMIT = 3;",
        "export function Box(props: BoxProps): string { return String(props.size); }",
        "export function useBox(): number { return 1; }",
        "export function pad(value: string): string { return value; }",
        "export class Store {}",
      ].join("\n"),
    );
    writeFileSync(
      path.join(root, "src/barrel.ts"),
      "export type { Store as StoreType, pad as padType } from './lib';\n",
    );
    writeFileSync(
      path.join(root, "src/index.ts"),
      [
        "export { Box, useBox, pad, Store, LIMIT } from './lib';",
        "export type { BoxProps, Tone, LIMIT as LimitType } from './lib';",
        "export { StoreType, padType } from './barrel';",
      ].join("\n") + "\n",
    );
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("按种类分类并按名字排序", () => {
    const { entries } = generateSurface(root);

    expect(Object.keys(entries)).toEqual([".", "./ui/chip"]);
    expect(entries["./ui/chip"]).toEqual({ CHIP: "const" });
    expect(entries["."]).toEqual({
      Box: "component",
      BoxProps: "type",
      LIMIT: "const",
      LimitType: "type",
      Store: "class",
      StoreType: "type",
      Tone: "type",
      pad: "function",
      padType: "type",
      useBox: "hook",
    });
  });

  it("序列化稳定:两次生成逐字节一致,紧凑 JSON,以换行结尾", () => {
    const first = serializeSurface(generateSurface(root));

    expect(serializeSurface(generateSurface(root))).toBe(first);
    expect(first.endsWith("}\n")).toBe(true);
    expect(first.includes("\n  ")).toBe(false);
    expect(JSON.parse(first)._comment).toContain("api-surface.mjs");
  });

  it("checkSurface:缺文件与过期都返回 1,一致返回 0", () => {
    expect(checkSurface(root, silent)).toBe(1);

    writeFileSync(path.join(root, "api-surface.json"), serializeSurface(generateSurface(root)));
    expect(checkSurface(root, silent)).toBe(0);

    writeFileSync(path.join(root, "src/extra.ts"), "export const EXTRA = 1;\n");
    writeFileSync(path.join(root, "src/index.ts"), "export * from './lib';\nexport { EXTRA } from './extra';\n");
    expect(checkSurface(root, silent)).toBe(1);
  });
});

describe("extractDataParts", () => {
  it("取 JSX 字面量、表达式里的结果分支与模板的静态形状", () => {
    const source = [
      'export const A = () => <div data-part="card" />;',
      'export const B = ({ on }: { on: boolean }) => <div data-part={on ? "row-on" : "row-off"} />;',
      "export const C = ({ side }: { side: string }) => <div data-part={`split-pane-${side}`} />;",
      'export const D = ({ x }: { x?: string }) => <div data-part={x ?? "fallback"} />;',
    ].join("\n");

    expect(extractDataParts(source, "x.tsx").sort()).toEqual(["card", "fallback", "row-off", "row-on", "split-pane-*"]);
  });

  it("取对象字面量里的 data-part,忽略注释、条件里的比较字面量与纯变量", () => {
    const source = [
      '// <div data-part="in-comment" />',
      'const props = { "data-part": "from-object", other: "nope" };',
      'export const A = ({ kind, part }: { kind: string; part: string }) => <i data-part={kind === "wide" ? "w" : "n"} data-other="x" />;',
      "export const B = ({ part }: { part: string }) => <i data-part={part} />;",
      "export const C = ({ id }: { id: string }) => <i data-part={`${id}`} />;",
    ].join("\n");

    expect(extractDataParts(source, "x.tsx").sort()).toEqual(["from-object", "n", "w"]);
  });
});

describe("part 传参写法", () => {
  it("`part=\"…\"`、`shellPart=\"…\"`、`tabPart=\"…\"` 属性与 `{ part: \"…\" }` 对象属性同样计入词表", () => {
    const source = [
      'export const A = () => <TemplateRegion part="template-header" order={0} />;',
      'export const B = () => <EdgeDockTab shellPart="floating-bar-dock-shell" tabPart="floating-bar-dock" />;',
      'export const SLOTS = [{ part: "page-header-meta", node: null }];',
    ].join("\n");

    expect(extractDataParts(source, "x.tsx").sort()).toEqual([
      "floating-bar-dock",
      "floating-bar-dock-shell",
      "page-header-meta",
      "template-header",
    ]);
  });
});

describe("Playwright 巡检依赖的 data-part", () => {
  it("src/testing-playwright/*.mjs 里选择器用到的 data-part 都在真实快照词表里", () => {
    const root = path.resolve(import.meta.dirname, "..");
    // gallery-toolbar 这类陈列站自己的外壳部件(gallery/src)不进库快照,但巡检同样会选它。
    const known = new Set([...collectDataParts(root), ...collectDataParts(path.join(root, "gallery"))]);
    const dir = path.join(root, "src/testing-playwright");
    const used = new Set();
    for (const name of readdirSync(dir).filter((file) => /\.mjs$/.test(file))) {
      const text = readFileSync(path.join(dir, name), "utf8");
      for (const match of text.matchAll(/data-part[~|^$*]?=\\?["']?([a-z][a-z0-9-]*)/g)) used.add(match[1]);
    }

    expect(used.size).toBeGreaterThan(10);
    expect([...used].filter((part) => !known.has(part)).sort()).toEqual([]);
  }, 30_000); // 要扫一遍 src 与 gallery 的全部源码,单独跑约 5 s;并行门禁下给足余量
});

describe("data-part 词表", () => {
  let root;

  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), "easyui-api-parts-"));
    mkdirSync(path.join(root, "src/nested"), { recursive: true });
    writeFileSync(path.join(root, "src/a.tsx"), 'export const A = () => <b data-part="zeta" />;\n');
    writeFileSync(path.join(root, "src/nested/b.ts"), 'export const B = { "data-part": "alpha" };\n');
    writeFileSync(path.join(root, "src/a.test.tsx"), 'export const T = () => <b data-part="only-in-test" />;\n');
    writeFileSync(path.join(root, "src/x-fixtures.tsx"), 'export const F = () => <b data-part="only-in-fixture" />;\n');
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("collectDataParts 扫生产源码、去重并按码点排序,跳过测试与夹具;没有 src 返回空", () => {
    expect(collectDataParts(root)).toEqual(["alpha", "zeta"]);
    expect(collectDataParts(path.join(root, "missing"))).toEqual([]);
  });

  it("generateSurface 把词表写进快照", () => {
    writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "fixture", exports: { ".": "./src/a.tsx" } }));

    expect(generateSurface(root).dataParts).toEqual(["alpha", "zeta"]);
  });

  it("diffDataParts / formatDataPartDiff:改名显示为一删一增,无差异不输出", () => {
    const delta = diffDataParts(["a", "old"], ["a", "new"]);

    expect(delta).toEqual({ added: ["new"], removed: ["old"] });
    expect(formatDataPartDiff(delta)).toContain("新增: new");
    expect(formatDataPartDiff(delta)).toContain("移除: old");
    expect(formatDataPartDiff(diffDataParts(["a"], ["a"]))).toBe("");
    expect(diffDataParts(undefined, ["a"])).toEqual({ added: ["a"], removed: [] });
  });

  it("checkSurface:只改 data-part 名也算过期,旧快照没有词表同样过期", () => {
    const silent = { error: () => undefined };
    writeFileSync(path.join(root, "api-surface.json"), serializeSurface(generateSurface(root)));
    expect(checkSurface(root, silent)).toBe(0);

    writeFileSync(path.join(root, "src/a.tsx"), 'export const A = () => <b data-part="zeta-renamed" />;\n');
    expect(checkSurface(root, silent)).toBe(1);

    const legacy = generateSurface(root);
    delete legacy.dataParts;
    writeFileSync(path.join(root, "api-surface.json"), serializeSurface(legacy));
    expect(checkSurface(root, silent)).toBe(1);
  });
});
