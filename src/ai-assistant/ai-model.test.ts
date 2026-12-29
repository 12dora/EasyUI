/** 用户风险:取消勾选的行仍被写入、问题标到别的行、改回原值仍显示已修改、显示为空的识别值被原样写入。 */
import { describe, expect, it } from "vitest";

import { defaultLabelsOf } from "../label-locale";
import { locateEvidence, sectionsOf } from "./ai-evidence";
import { AI_ASSISTANT_LABEL_CATALOG } from "./ai-labels";
import { changedPaths, displayValue, evidenceAt, matchView, mergeIssues, missingIssues, payloadOf, restoreRowPaths, sameShown, tableIssueLines } from "./ai-model";
import { DEFAULT_FILE_RULES, fileProblem } from "./file-rules";
import type { AiField, AiMatch } from "./types";

const labels = defaultLabelsOf(AI_ASSISTANT_LABEL_CATALOG);
const TABLE: AiField = {
  key: "rates",
  label: "运价",
  kind: "table",
  columns: [
    { key: "port", label: "目的港", kind: "text", required: true },
    { key: "price", label: "价格", kind: "money", required: true },
  ],
};
const VALUES = { rates: [{ port: "A", price: 1 }, { port: "B", price: null }, { port: "C", price: 3 }] };

describe("表格行", () => {
  it("提交内容不含取消勾选的行;宿主按收到的行号报的问题回到原来的行", () => {
    const excluded = { rates: [1] };
    expect(payloadOf(VALUES, excluded).rates).toEqual([{ port: "A", price: 1 }, { port: "C", price: 3 }]);
    expect(restoreRowPaths([{ level: "error", field: "rates.1.price", message: "x" }], VALUES, excluded)[0]?.field).toBe("rates.2.price");
  });

  it("缺项只查勾选的行;必填的表格一行不留不能确认,选填的可以", () => {
    expect(missingIssues([TABLE], VALUES, {}, labels).map((issue) => issue.field)).toEqual(["rates.1.price"]);
    expect(missingIssues([TABLE], VALUES, { rates: [1] }, labels)).toEqual([]);
    expect(missingIssues([{ ...TABLE, required: true }], VALUES, { rates: [0, 1, 2] }, labels)[0]?.message).toBe("至少选择一行");
    expect(missingIssues([TABLE], VALUES, { rates: [0, 1, 2] }, labels)).toEqual([]);
  });

  it("取消勾选的行上的服务端问题不再计入", () => {
    const server = [{ level: "error" as const, field: "rates.1", message: "重复" }];
    expect(mergeIssues(server, [], {})).toHaveLength(1);
    expect(mergeIssues(server, [], { rates: [1] })).toHaveLength(0);
  });

  it("问题清单写明行与列,错误在前", () => {
    const issues = [{ level: "warning" as const, field: "rates.0.price", message: "偏高" }, { level: "error" as const, field: "rates.2", message: "重复" }];
    expect(tableIssueLines(issues, TABLE, labels).map((line) => line.text)).toEqual(["第 3 行：重复", "第 1 行 价格：偏高"]);
  });
});

describe("值", () => {
  it("空串与空值相同;新建记录按名称比", () => {
    expect(sameShown({ kind: "money" }, "0.85450", 0.8545)).toBe(true);
    expect(sameShown({ kind: "text" }, "1.0", "1")).toBe(false);
    expect(sameShown({ kind: "text" }, "", null)).toBe(true);
    expect(sameShown({ kind: "entity" }, { id: null, label: "甲" }, { id: null, label: "乙" })).toBe(false);
    expect(sameShown({ kind: "entity" }, { id: "1", label: "甲" }, { id: "1", label: "甲公司" })).toBe(true);
  });

  it("改过的单元格逐格标出,改回即取消", () => {
    const edited = { rates: [{ port: "A", price: 2 }, ...VALUES.rates.slice(1)] };
    expect([...changedPaths([TABLE], VALUES, edited)]).toEqual(["rates", "rates.0.price"]);
    expect(changedPaths([TABLE], VALUES, VALUES).size).toBe(0);
  });

  it("控件显示不出来的识别值按缺项拦住,可选字段也拦", () => {
    const fields: AiField[] = [{ key: "n", label: "数量", kind: "number" }, { key: "d", label: "日期", kind: "date" }];
    expect(missingIssues(fields, { n: "约 25", d: "下周" }, {}, labels).map((issue) => issue.field)).toEqual(["n", "d"]);
    expect(missingIssues(fields, { n: "2,500", d: "2026-10-01" }, {}, labels)).toEqual([]);
  });

  it("显示:选项取名称、数字带单位、空值写明", () => {
    expect(displayValue({ kind: "select", options: [{ value: "a", label: "甲" }] }, "a", labels)).toBe("甲");
    expect(displayValue({ kind: "number", unit: "吨" }, 25, labels)).toBe("25\u00A0吨");
    expect(displayValue({ kind: "money", unit: "USD", decimals: 6 }, "1234.8545", labels)).toBe("1,234.8545\u00A0USD");
    expect(displayValue({ kind: "money", decimals: 6 }, 1.5, labels)).toBe("1.50");
    // 与库内数字格式同一口径:按十进制进位,负号用减号,舍成 0 的负数不带号。
    expect(displayValue({ kind: "number", decimals: 2 }, 1.005, labels)).toBe("1.01");
    expect(displayValue({ kind: "number", decimals: 2 }, -1234.5, labels)).toBe("\u22121,234.5");
    expect(displayValue({ kind: "money", decimals: 2 }, -0.001, labels)).toBe("0.00");
    expect(displayValue({ kind: "money" }, 0.8545, labels)).toBe("0.85");
    expect(displayValue({ kind: "number" }, 0.8545, labels)).toBe("0.8545");
    expect(displayValue({ kind: "text" }, "", labels)).toBe("空");
  });
});

describe("匹配状态", () => {
  const match: AiMatch = { field: "c", noun: "客户", state: "ambiguous", candidates: [{ id: "1", label: "甲" }], newLabel: "乙" };
  it("未选 / 选候选 / 选新建", () => {
    expect(matchView(match, null)).toEqual({ state: "ambiguous", count: 1 });
    expect(matchView(match, { id: "1", label: "甲" }).state).toBe("matched");
    expect(matchView(match, { id: null, label: "乙" })).toEqual({ state: "new", label: "乙" });
  });
});

describe("识别依据", () => {
  const sections = sectionsOf({ title: "t", text: "您好，单价 100 元。", files: [{ id: "f", name: "a.pdf", pages: ["第一页 单价 100 元", "数量 25\n  吨，ＡＢＣ"] }, { id: "scan", name: "b.png" }] });
  it("单元格取行的依据", () => {
    expect(evidenceAt({ "rates.1": { quote: "行" } }, "rates.1.price")?.quote).toBe("行");
    expect(evidenceAt({ "rates.1": { quote: "行" } }, "rates.2.price")).toBeNull();
  });
  it("先在指明的附件找;跨行、全半角仍能对上,并给回原文的位置", () => {
    expect(locateEvidence(sections, { quote: "单价 100 元" })?.section).toBe("body");
    expect(locateEvidence(sections, { quote: "单价 100 元", file: "f", page: 1 })?.section).toBe("f#1");
    const found = locateEvidence(sections, { quote: "25 吨，abc", file: "f" });
    expect(sections.find((section) => section.key === found?.section)?.text.slice(found?.start, found?.end)).toBe("25\n  吨，ＡＢＣ");
  });
  it("找不到返回空", () => {
    expect(locateEvidence(sections, { quote: "不存在" })).toBeNull();
    expect(locateEvidence(sections, { quote: "  " })).toBeNull();
  });
});

describe("文件检查", () => {
  const file = (name: string, size = 1) => ({ name, size });
  it("类型、单个大小、个数、合计", () => {
    const check = (files: { name: string; size: number }[]) => fileProblem(files, DEFAULT_FILE_RULES, labels);
    expect(check([file("报价.PDF")])).toBeNull();
    expect(check([file("a.zip")])).toBe("不支持的文件类型：a.zip");
    expect(check([file("a.pdf", 21 * 1024 * 1024)])).toBe("a.pdf 超过 20 MB");
    expect(check(Array.from({ length: 11 }, () => file("a.pdf")))).toBe("一次最多 10 个文件");
    expect(check([file("a.pdf", 16 * 1024 * 1024), file("b.pdf", 16 * 1024 * 1024)])).toBe("文件合计超过 30 MB");
  });
});
