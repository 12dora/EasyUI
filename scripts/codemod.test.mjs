/**
 * `easyui-codemod` 单测:`table-catalog-labels` 的改写结果、跳过用例、幂等,以及 diff / 参数解析。
 * 解析用仓库自带的 typescript;读已安装包(目录 / Button 取值)时回退到本仓库的 src。
 * CLI 端到端(临时目录 + --write 往返)见 codemod.cli.test.mjs。
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { UsageError, findTransform, listTransforms, parseArgs, transformText } from "./codemod-core.mjs";
import { unifiedDiff } from "./codemod-diff.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const packageText = (rel) => readFileSync(`${REPO}${rel}`, "utf8");

/** 跑一个转换,返回 { after, notes };没有触发关键字时 after 就是原文。 */
function run(name, text, file = "sample.tsx") {
  const outcome = transformText({ ts, transform: findTransform(name), file, text, packageText });
  return outcome ?? { after: text, notes: [], edits: 0 };
}

const skipNotes = (outcome) => outcome.notes.filter((note) => note.kind === "skip").map((note) => note.message);

describe("table-catalog-labels", () => {
  const head = 'import { ClientTable, DataTable } from "@easy-enterprise/ui";\n';
  const zhLabels = '{ search: "搜索", reset: "重置", filter: "筛选", sortAsc: "升序", sortDesc: "降序", empty: "暂无数据", pageSize: "条/页" }';

  it("字面量 labels 整个删掉(含前面的空白),多行属性连行一起消失", () => {
    const source = `${head}const a = <ClientTable labels={${zhLabels}} rows={r} />;\nconst b = (\n  <DataTable\n    columns={c}\n    labels={${zhLabels}}\n  />\n);\n`;
    expect(run("table-catalog-labels", source).after).toBe(`${head}const a = <ClientTable rows={r} />;\nconst b = (\n  <DataTable\n    columns={c}\n  />\n);\n`);
  });

  it("同文件 const 解析:有差异的键保留成精简 labels(自定义文案不丢),常量无引用时提示;幂等", () => {
    const decl = `const tableLabels = ${zhLabels.replace("暂无数据", "暂无课程统计")};\n`;
    const first = run("table-catalog-labels", `${head}${decl}const a = <DataTable labels={tableLabels} />;\n`);
    expect(first.after).toBe(`${head}${decl}const a = <DataTable labels={{ empty: "暂无课程统计" }} />;\n`);
    const messages = first.notes.map((note) => note.message).join("\n");
    expect(messages).toContain("6/7");
    expect(messages).toContain("只保留有差异的键:empty");
    expect(messages).toContain("常量 tableLabels 在本文件内已无引用");
    expect(run("table-catalog-labels", first.after).edits).toBe(0);
  });

  it("嵌套键有差异时保留嵌套结构;差异在非内联值里则跳过", () => {
    const nested = `{ ${zhLabels.slice(2, -2)}, dateRange: { confirm: "好", reset: "重置" } }`;
    expect(run("table-catalog-labels", `${head}const a = <DataTable labels={${nested}} />;\n`).after).toBe(`${head}const a = <DataTable labels={{ dateRange: { confirm: "好" } }} />;\n`);
    const indirect = `${head}const dr = { confirm: "好", reset: "重置" };\nconst a = <DataTable labels={{ ${zhLabels.slice(2, -2)}, dateRange: dr }} />;\n`;
    const outcome = run("table-catalog-labels", indirect);
    expect(outcome.after).toBe(indirect);
    expect(skipNotes(outcome)[0]).toContain("无法保留");
  });

  it("英文目录:有 locale 上下文才改;没有就跳过(删改后会回到默认中文)", () => {
    const en = '{ search: "Search", reset: "Reset", filter: "Filter", sortAsc: "Sort ascending", sortDesc: "Sort descending", empty: "No data", pageSize: "/ page" }';
    const bare = `${head}const a = <ClientTable labels={${en}} />;\n`;
    expect(run("table-catalog-labels", bare).after).toBe(bare);
    expect(skipNotes(run("table-catalog-labels", bare))[0]).toContain("没有 locale");
    expect(run("table-catalog-labels", `${head}const a = <ClientTable locale="en" labels={${en}} />;\n`).after).toBe(`${head}const a = <ClientTable locale="en" />;\n`);
    const provider = `${head}const a = <UiLocaleProvider locale="en"><ClientTable labels={${en.replace("Sort ascending", "Ascending")}} /></UiLocaleProvider>;\n`;
    expect(run("table-catalog-labels", provider).after).toBe(`${head}const a = <UiLocaleProvider locale="en"><ClientTable labels={{ sortAsc: "Ascending" }} /></UiLocaleProvider>;\n`);
  });

  it("键太少 / 匹配率低 / 取值无法静态解析 / 展开:保留并说明", () => {
    const few = `${head}const a = <ClientTable labels={{ search: "搜索", empty: "暂无数据" }} />;\n`;
    expect(skipNotes(run("table-catalog-labels", few))[0]).toContain("不足 6 个");
    const custom = `${head}const a = <ClientTable labels={{ search: "查", reset: "清", filter: "滤", sortAsc: "上", sortDesc: "下", empty: "空", pageSize: "页" }} />;\n`;
    expect(skipNotes(run("table-catalog-labels", custom))[0]).toContain("0/7");
    const access = `${head}const a = <ClientTable labels={t.common.table} />;\n`;
    expect(skipNotes(run("table-catalog-labels", access))[0]).toContain("t.common.table");
    const spread = `${head}const a = <ClientTable labels={{ ...base, search: "搜索" }} />;\n`;
    expect(skipNotes(run("table-catalog-labels", spread))[0]).toContain("展开");
    for (const source of [few, custom, access, spread]) expect(run("table-catalog-labels", source).after).toBe(source);
  });

  it("不是本库的 DataTable(本地 fork)不动", () => {
    const source = `import { DataTable } from "@/components/data-table";\nconst a = <DataTable labels={${zhLabels}} />;\n`;
    const outcome = run("table-catalog-labels", source);
    expect(outcome.after).toBe(source);
    expect(skipNotes(outcome)[0]).toContain("@/components/data-table");
  });
});

describe("diff / 参数 / 登记", () => {
  it("unifiedDiff:带上下文的 hunk 与行号;相同内容返回空串", () => {
    const before = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"].join("\n");
    const after = before.replace("e", "E");
    expect(unifiedDiff("x.ts", before, after)).toBe("--- a/x.ts\n+++ b/x.ts\n@@ -2,7 +2,7 @@\n b\n c\n d\n-e\n+E\n f\n g\n h");
    expect(unifiedDiff("x.ts", before, before)).toBe("");
  });

  it("parseArgs:转换名、开关、取值;未知参数 / 多个名字 / 缺值抛 UsageError", () => {
    expect(parseArgs(["test-id-props", "--write", "--json", "--cwd", "fe", "--app", "web"], "/c")).toEqual({
      name: "test-id-props", cwd: "fe", app: "web", write: true, json: true, list: false, help: false,
    });
    expect(parseArgs([], "/c").write).toBe(false);
    expect(() => parseArgs(["--nope"])).toThrow(UsageError);
    expect(() => parseArgs(["a", "b"])).toThrow(UsageError);
    expect(() => parseArgs(["--app"])).toThrow(UsageError);
  });

  it("findTransform:未知名字抛 UsageError 并列出可选项;listTransforms 七项", () => {
    expect(() => findTransform("nope")).toThrow(/table-catalog-labels/);
    expect(listTransforms().map((item) => item.name)).toEqual(["table-catalog-labels", "subpath-imports", "test-id-props", "type-scale", "form-span", "form-grid", "field-0.34"]);
  });
});
