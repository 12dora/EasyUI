/**
 * 入口扇出棘轮:轻入口(文案目录、查询状态、单个控件、常用基础件)触达的源文件数不得超过
 * scripts/entry-fanout-budget.json 的上限,也不得碰到列出的第三方包。宿主测试内联本包,
 * 入口多连一条到大桶的边,每个测试文件都要多转译、执行几百个模块。
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { NON_LITERAL_IMPORT, ROOT, checkBudget, closure, createGraph, formatBudget, fsIo, heaviestCuts, loadBudget, packageName, resolveRelative, runtimeSpecifiers, sourceEntries } from "./entry-fanout.mjs";

function memoryIo(files) {
  return { read: (file) => files[file] ?? null, exists: (file) => file in files };
}

describe("runtimeSpecifiers", () => {
  it("静态导入、再导出、import() 都算;纯类型导入导出跳过", () => {
    const source = [
      'import { a } from "./a";',
      'import type { B } from "./b";',
      'import { type C } from "./c";',
      'import { type D, d } from "./d";',
      'import "./side-effect";',
      'export * from "./e";',
      'export type { F } from "./f";',
      'export { type G } from "./g";',
      'const lazy = () => import("./h");',
      'import React from "react";',
    ].join("\n");
    expect(runtimeSpecifiers(source, "x.tsx")).toEqual(["./a", "./d", "./side-effect", "./e", "./h", "react"]);
  });

  it("参数不是字面量的 import() 记为伪包名,不静默丢弃", () => {
    expect(runtimeSpecifiers("const m = (name) => import(name);", "x.ts")).toEqual([NON_LITERAL_IMPORT]);
  });

  it("写成 .js / .mjs 的相对说明符解析到同名 .ts(x),真实的 .mjs 文件照常解析", () => {
    const exists = (file) => ["src/a.ts", "src/b.tsx", "src/kit.mjs"].includes(file);
    expect(resolveRelative("src/x.ts", "./a.js", exists)).toBe("src/a.ts");
    expect(resolveRelative("src/x.ts", "./b.jsx", exists)).toBe("src/b.tsx");
    expect(resolveRelative("src/x.ts", "./kit.mjs", exists)).toBe("src/kit.mjs");
  });

  it("包名:带 scope 取两段,node: 内置模块不算", () => {
    expect(packageName("antd/es/table")).toBe("antd");
    expect(packageName("@tiptap/react")).toBe("@tiptap/react");
    expect(packageName("node:fs")).toBeNull();
  });
});

describe("closure / heaviestCuts / checkBudget", () => {
  const files = {
    "src/entry.ts": 'export * from "./light"; export { heavy } from "./barrel";',
    "src/light.ts": 'export const light = 1;',
    "src/barrel/index.ts": 'export * from "./a"; export * from "./b";',
    "src/barrel/a.tsx": 'import { Select } from "antd"; export const heavy = Select;',
    "src/barrel/b.ts": 'export const b = 1;',
  };
  const edgesOf = createGraph(memoryIo(files));
  const entries = [["./entry", "src/entry.ts"]];

  it("跟随相对路径(含 index),统计第三方包", () => {
    const result = closure(edgesOf, ["src/entry.ts"]);
    expect([...result.files].sort()).toEqual(["src/barrel/a.tsx", "src/barrel/b.ts", "src/barrel/index.ts", "src/entry.ts", "src/light.ts"]);
    // a.tsx 经自动 JSX 运行时加载 react,不写 import 也算。
    expect([...result.packages]).toEqual(["react", "antd"]);
  });

  it("最该切的边是引入大桶的那条,下游不重复列出", () => {
    expect(heaviestCuts(edgesOf, ["src/entry.ts"])).toEqual([
      { from: "src/entry.ts", to: "src/barrel/index.ts", saved: 3 },
      { from: "src/entry.ts", to: "src/light.ts", saved: 1 },
    ]);
  });

  it("超预算与碰到禁用包都报,说明里带切口与引入链", () => {
    expect(checkBudget({ budget: { "./entry": { modules: 5 } }, entries, edgesOf })).toEqual([]);
    const [problem] = checkBudget({ budget: { "./entry": { modules: 2, forbid: ["antd"] } }, entries, edgesOf });
    expect(problem).toContain("./entry 触达了不允许的第三方包 antd");
    expect(problem).toContain("src/entry.ts → src/barrel/index.ts → src/barrel/a.tsx → antd");
    expect(problem).toContain("./entry 触达 5 个模块,预算 2");
    expect(problem).toContain("src/entry.ts → src/barrel/index.ts(切掉少 3 个)");
  });

  it("轻入口碰到非字面量 import() 即报，不能绕过检查", () => {
    const io = memoryIo({ "src/dyn.ts": "export const load = (name) => import(name);" });
    const problems = checkBudget({ budget: { "./dyn": { modules: 5 } }, entries: [["./dyn", "src/dyn.ts"]], edgesOf: createGraph(io) });
    expect(problems.join("\n")).toContain(NON_LITERAL_IMPORT);
  });

  it("预算里的入口在 exports 里不存在时报错", () => {
    expect(checkBudget({ budget: { "./gone": { modules: 1 } }, entries, edgesOf })[0]).toContain("./gone:package.json#exports 里没有这个入口");
  });

  it("预算文件一行一个入口,仍是合法 JSON", () => {
    const budget = { "./a": { modules: 3, forbid: ["antd", "motion"] }, "./b": { modules: 1 } };
    const text = formatBudget(budget);
    expect(text.split("\n")[1]).toBe('  "./a": {"modules": 3, "forbid": ["antd", "motion"]},');
    expect(JSON.parse(text)).toEqual(budget);
  });
});

describe("本仓入口扇出", () => {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const entries = sourceEntries(pkg.exports);
  const budget = loadBudget();

  it("预算文件格式与 --update 的输出一致", () => {
    expect(readFileSync(path.join(ROOT, "scripts/entry-fanout-budget.json"), "utf8")).toBe(formatBudget(budget));
  });

  it("轻入口都在预算内", () => {
    const problems = checkBudget({ budget, entries, edgesOf: createGraph(fsIo()) });
    expect(problems, `\n${problems.join("\n\n")}`).toEqual([]);
  });
});
