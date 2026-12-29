/**
 * 用户风险:从 Excel 复制一块数字贴进计划表,千分位 / 引号 / 末尾换行把格错位;产品、包装这类选项列被贴进自由文字,数据认不出;
 * 超过最大行数还在加行;合计行混进拖拽落点。钉住粘贴的纯计算与合计行的排布。
 */
import type { FormInstance } from "antd";
import { describe, expect, it } from "vitest";

import { PASTE_REJECT, isBlock, parsePastedNumber, parseTsv, pasteAcceptorOf, pasteResult, planPaste } from "./editable-table-paste";
import { isSummaryKey, outsideSummaries, withSummaryRows } from "./editable-table-summary";
import type { EditableColumn, EditableRow } from "./editable-table-types";

type Row = Record<string, unknown>;

const editor = () => null;
const form = {} as FormInstance;
const CTX = { index: 0, form };

describe("parseTsv", () => {
  it("行按换行、格按制表符分;末尾换行不算一行;\\r\\n 与 \\n 都认", () => {
    expect(parseTsv("a\tb\r\nc\td\r\n")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(parseTsv("x\ny")).toEqual([["x"], ["y"]]);
  });

  it("Excel 的引号格:里面的换行 / 制表符照原样,\"\" 是一个引号;空格保留", () => {
    expect(parseTsv('"多\n行"\t"a""b"\t\n')).toEqual([["多\n行", 'a"b', ""]]);
  });

  it("单格不是块(交给控件自己粘贴)", () => {
    expect(isBlock(parseTsv("12"))).toBe(false);
    expect(isBlock(parseTsv("12\n"))).toBe(false);
    expect(isBlock(parseTsv("1\t2"))).toBe(true);
    expect(isBlock(parseTsv("1\n2"))).toBe(true);
  });
});

describe("parsePastedNumber", () => {
  it("去掉千分位、空格、%,全角转半角;空串清空;非数字拒收", () => {
    expect(parsePastedNumber("1,234.5")).toBe(1234.5);
    expect(parsePastedNumber(" １２ ")).toBe(12);
    expect(parsePastedNumber("15%")).toBe(15);
    expect(parsePastedNumber("")).toBeNull();
    expect(parsePastedNumber("abc")).toBe(PASTE_REJECT);
  });
});

describe("pasteAcceptorOf — 按值类型的缺省", () => {
  it("数字类解析数字,文字类去首尾空白,选项类 / 没写 kind 一律拒收,列的 paste 优先", () => {
    expect(pasteAcceptorOf<Row>({ key: "q", title: "", kind: "quantity", editor }).accept("1,000", {}, CTX)).toBe(1000);
    expect(pasteAcceptorOf<Row>({ key: "t", title: "", kind: "text", editor }).accept("  备注 ", {}, CTX)).toBe("备注");
    expect(pasteAcceptorOf<Row>({ key: "s", title: "", kind: "select", editor }).accept("箱装", {}, CTX)).toBe(PASTE_REJECT);
    expect(pasteAcceptorOf<Row>({ key: "n", title: "", editor }).accept("x", {}, CTX)).toBe(PASTE_REJECT);
    const mapped = pasteAcceptorOf<Row>({ key: "s", title: "", kind: "select", editor, paste: (text) => (text === "箱装" ? "box" : PASTE_REJECT) });
    expect(mapped.accept("箱装", {}, CTX)).toBe("box");
    expect(mapped.reason).toBe("noMatch");
    expect(pasteAcceptorOf<Row>({ key: "q", title: "", kind: "money", editor }).reason).toBe("invalid");
  });
});

describe("planPaste", () => {
  const columns: EditableColumn<Row>[] = [
    { key: "product", title: "", kind: "select", editor, paste: (text) => (text === "产品A" ? "p1" : PASTE_REJECT) },
    { key: "total", title: "", kind: "quantity" },
    { key: "qty", title: "", kind: "quantity", editor },
  ];
  const acceptors = columns.map(pasteAcceptorOf);

  it("从落点向右、向下填;只读列占位不写;拒收的格记下原因;超出的列丢掉", () => {
    const plan = planPaste({
      grid: parseTsv("产品A\t99\t12\textra\n未知\t0\tx\n"),
      startRow: 0,
      startColumn: 0,
      acceptors,
      rowCount: 2,
      limit: Number.POSITIVE_INFINITY,
      rowValue: () => ({}),
      form,
    });
    expect(plan.addRows).toBe(0);
    expect(plan.writes).toEqual([
      { index: 0, key: "product", value: "p1" },
      { index: 0, key: "qty", value: 12 },
    ]);
    expect(plan.rejects).toEqual([
      { index: 1, key: "product", reason: "noMatch" },
      { index: 1, key: "qty", reason: "invalid" },
    ]);
  });

  it("行不够时加行,到上限为止;不能加行(上限 0)时多出的行丢掉", () => {
    const base = { grid: parseTsv("1\n2\n3\n4"), startRow: 1, startColumn: 2, acceptors, rowCount: 2, rowValue: () => ({}), form };
    const limited = planPaste({ ...base, limit: 4 });
    expect(limited.addRows).toBe(2);
    expect(limited.writes.map((write) => write.index)).toEqual([1, 2, 3]);
    const fixed = planPaste({ ...base, limit: 0 });
    expect(fixed.addRows).toBe(0);
    expect(fixed.writes.map((write) => write.index)).toEqual([1]);
  });
});

describe("planPaste — 联动字段", () => {
  it("pasteResult 的 patch 写进同一行;右边的列看得到左边列的值与联动;普通对象照原样当值", () => {
    const seen: unknown[] = [];
    const columns: EditableColumn<Row>[] = [
      { key: "product", title: "", kind: "select", editor, paste: (text) => pasteResult<Row>(text === "产品A" ? "p1" : "p2", { section: "分类甲", model: undefined }) },
      {
        key: "model",
        title: "",
        kind: "select",
        editor,
        paste: (text, row, context) => {
          seen.push([row.product, row.section, context.index]);
          return { value: text, label: text };
        },
      },
    ];
    const plan = planPaste({ grid: parseTsv("产品A\tA1\n"), startRow: 3, startColumn: 0, acceptors: columns.map(pasteAcceptorOf), rowCount: 4, limit: 10, rowValue: () => ({ section: "旧" }), form });
    expect(seen).toEqual([["p1", "分类甲", 3]]);
    expect(plan.writes).toEqual([
      { index: 3, key: "product", value: "p1" },
      { index: 3, key: "section", value: "分类甲" },
      { index: 3, key: "model", value: undefined },
      { index: 3, key: "model", value: { value: "A1", label: "A1" } },
    ]);
  });
});

describe("withSummaryRows — 合计行排布", () => {
  const rows: EditableRow[] = [0, 1, 2, 3].map((index) => ({ key: index + 10, name: index, index }));

  it("每段连续同组的行之后一条合计行,多于一组时末尾一条总计行;不相邻的同组各算一段", () => {
    const out = withSummaryRows(rows, ["a", "a", "b", "a"]);
    expect(out.map((row) => String(row.key))).toEqual(["10", "11", "summary:10", "12", "summary:12", "13", "summary:13", "summary:total"]);
    expect(out.filter((row) => typeof row.key === "string").every((row) => isSummaryKey(String(row.key)))).toBe(true);
  });

  it("只有一组:没有总计行;没给 groupBy:只有总计行;没有行:什么都不加", () => {
    expect(withSummaryRows(rows.slice(0, 2), ["a", "a"]).map((row) => String(row.key))).toEqual(["10", "11", "summary:10"]);
    expect(withSummaryRows(rows.slice(0, 2), null).map((row) => String(row.key))).toEqual(["10", "11", "summary:total"]);
    expect(withSummaryRows([], ["a"])).toEqual([]);
    expect(isSummaryKey("10")).toBe(false);
  });

  it("拖拽:合计行既不能拖也不能当落点", () => {
    expect(outsideSummaries("10", "11")).toBe(true);
    expect(outsideSummaries("10", "summary:10")).toBe(false);
    expect(outsideSummaries("summary:total", "11")).toBe(false);
  });
});
