/** 用户风险:换客户后改过的表格被换掉、改回去的格仍被当成修改、取消勾选的行号错位、新出现的内容没看到就写入。 */
import { describe, expect, it } from "vitest";

import { withCell } from "./ai-model";
import { editedKeys, newDraft, onSource, shownValues, tableEdits, withChecked, withEdit, withSelectedRows, type Draft } from "./draft-model";
import type { AiCellValue, AiField, AiValues } from "./types";

const PRICE = { key: "price", label: "单价", kind: "money", decimals: 6 } as const;
const FIELDS: AiField[] = [
  { key: "customer", label: "客户", kind: "entity", reload: true },
  { key: "note", label: "备注", kind: "text" },
  { key: "lines", label: "明细", kind: "table", columns: [{ key: "product", label: "产品", kind: "text" }, PRICE] },
];
const valuesOf = (id: string, note: string, count = 2) => ({
  customer: { id, label: id },
  note,
  lines: Array.from({ length: count }, (_, index) => ({ product: `${id}${index + 1}`, price: "0.8545" })),
});
const A = valuesOf("a", "识别");
const B = valuesOf("b", "推出");
const C = valuesOf("c", "再推出");
const EMPTY = newDraft(A);

const cell = (draft: Draft, row: number, column: string, value: AiCellValue) => withEdit(FIELDS, draft, "lines", withCell(shownValues(draft).lines, row, column, value));
const cellsOf = (draft: Draft) => tableEdits(FIELDS, draft).lines?.cells;
/** 与内核同一规则:目标是 `target` 时的检查结果。 */
function checked(draft: Draft, target: AiValues) {
  const baseline = { ...target, customer: A.customer };
  const { lines } = tableEdits(FIELDS, draft);
  const own = shownValues(draft);
  const rows = lines?.kept.map((row) => {
    const mine = lines.cells.filter((at) => at.row === row).map(({ column }) => [column, (own.lines as typeof A.lines)[row]?.[column as "product"]]);
    return { ...(target.lines as typeof A.lines)[row], ...Object.fromEntries(mine) };
  });
  const edits = Object.fromEntries(editedKeys(draft).map((key) => [key, own[key]]));
  return withChecked(FIELDS, draft, { issues: [], baseline, values: { ...baseline, ...edits, lines: rows ?? target.lines } });
}
const to = (draft: Draft, target: typeof A) => checked(withEdit(FIELDS, draft, "customer", target.customer), target).draft;
const products = (draft: Draft) => (shownValues(draft).lines as typeof A.lines).map((row) => row.product);

describe("登记内容的底稿", () => {
  it("换目标后改一格再改回:不再算修改,再换目标照常重算", () => {
    const moved = to(EMPTY, B);
    const edited = cell(moved, 0, "product", "X");
    expect(cellsOf(edited)).toEqual([{ row: 0, column: "product" }]);
    const undone = cell(edited, 0, "product", "b1");
    expect(editedKeys(undone)).toEqual(["customer"]);
    expect(products(to(undone, C))).toEqual(["c1", "c2"]);
  });

  it("先改后换目标:改回新目标的值即取消;填成原目标的值算修改", () => {
    const moved = to(cell(EMPTY, 0, "product", "X"), B);
    expect(products(moved)).toEqual(["X", "b2"]);
    expect(editedKeys(cell(moved, 0, "product", "b1"))).toEqual(["customer"]);
    expect(products(to(cell(moved, 0, "product", "a1"), C))).toEqual(["a1", "c2"]);
  });

  it("识别值是文字形式的数字:填回同一个数即取消修改", () => {
    const edited = cell(EMPTY, 0, "price", 1.5);
    expect(cellsOf(edited)).toEqual([{ row: 0, column: "price" }]);
    expect(editedKeys(cell(edited, 0, "price", 0.8545))).toEqual([]);
  });

  it("取消勾选的行也换成重算的值,勾选不变;全部勾回即不算修改", () => {
    const picked = to(withSelectedRows(FIELDS, EMPTY, "lines", [1]), B);
    expect(tableEdits(FIELDS, picked)).toEqual({ lines: { total: 2, kept: [1], cells: [] } });
    expect(products(picked)).toEqual(["b1", "b2"]);
    expect(editedKeys(withSelectedRows(FIELDS, picked, "lines", [0, 1]))).toEqual(["customer"]);
  });

  it("行数对不上:保留本人的行,每种重算结果提示一次;换到行数相同的目标时只保留改过的格", () => {
    const target = valuesOf("s", "短", 1);
    const edited = withEdit(FIELDS, cell(EMPTY, 0, "product", "X"), "customer", target.customer);
    const answer = (mark: string) => ({ issues: [], baseline: { ...target, customer: A.customer }, values: { ...target, lines: shownValues(edited).lines }, unaligned: { lines: mark } });
    const first = withChecked(FIELDS, edited, answer("m1"));
    expect([first.review, products(first.draft), tableEdits(FIELDS, first.draft).lines?.acknowledged]).toEqual([true, ["X", "a2"], "m1"]);
    expect(first.updated.map((field) => field.key)).toEqual(["note"]);
    expect(withChecked(FIELDS, first.draft, answer("m1")).review).toBe(false);
    expect(withChecked(FIELDS, first.draft, answer("m2")).review).toBe(true);
    const back = to(first.draft, C);
    expect([products(back), cellsOf(back)]).toEqual([["X", "c2"], [{ row: 0, column: "product" }]]);
    expect(tableEdits(FIELDS, back).lines).not.toHaveProperty("acknowledged");
  });
});

describe("收下宿主的结果", () => {
  it("宿主没给基准:改过的字段沿用原基准", () => {
    const edited = withEdit(FIELDS, EMPTY, "note", "手填");
    const { draft } = withChecked(FIELDS, edited, { issues: [], values: { ...B, note: "手填" } });
    expect(shownValues(draft)).toEqual({ ...B, note: "手填" });
    expect(editedKeys(withEdit(FIELDS, draft, "note", "识别"))).toEqual([]);
  });

  it("本人填的数字照宿主取整后的显示", () => {
    const edited = cell(EMPTY, 0, "price", 1.23456789);
    const rows = [{ product: "a1", price: 1.234568 }, A.lines[1]!];
    const { draft, updated } = withChecked(FIELDS, edited, { issues: [], baseline: A, values: { ...A, lines: rows } });
    expect(shownValues(draft).lines).toEqual(rows);
    expect(updated.map((field) => field.key)).toEqual(["lines"]);
  });

  it("只读列照宿主给的,不算本人的修改", () => {
    const fields = FIELDS.map((field) => (field.key === "lines" ? { ...field, columns: [field.columns![0]!, { ...PRICE, readOnly: true }] } : field));
    const edited = withEdit(fields, EMPTY, "lines", [{ product: "X", price: "9" }, A.lines[1]!]);
    expect(tableEdits(fields, edited).lines?.cells).toEqual([{ row: 0, column: "product" }]);
    const kept = withChecked(fields, edited, { issues: [], values: { ...A, lines: [{ product: "X" }, { product: "a2" }] }, baseline: valuesOf("a", "识别", 3), unaligned: { lines: "m" } });
    expect(shownValues(kept.draft).lines).toEqual([{ product: "X" }, { product: "a2" }]);
  });

  it("新出现的列或字段有值:算更新;没有值的不算", () => {
    const narrow = FIELDS.map((field) => (field.key === "lines" ? { ...field, columns: field.columns!.slice(0, 1) } : field));
    const updated = (before: AiField[], values: AiValues) => withChecked(before, newDraft(values), { issues: [], fields: FIELDS, values, baseline: values }).updated.map((field) => field.key);
    expect(updated(narrow, A)).toEqual(["lines"]);
    expect(updated(FIELDS.slice(0, 1), { ...A, note: null })).toEqual(["lines"]);
    expect(updated([...FIELDS], A)).toEqual([]);
  });

  it("识别值刷新:只保留改过的格与勾选;内容没变时底稿不动", () => {
    const edited = withSelectedRows(FIELDS, cell(EMPTY, 0, "product", "X"), "lines", [0]);
    expect(onSource(FIELDS, edited, structuredClone(A))).toBe(edited);
    const fresh = onSource(FIELDS, edited, { ...B, customer: A.customer });
    expect([products(fresh), shownValues(fresh).note, tableEdits(FIELDS, fresh).lines?.kept]).toEqual([["X", "b2"], "推出", [0]]);
  });

  it("重算后没有给的字段为空,也算更新", () => {
    const { draft, updated } = withChecked(FIELDS, EMPTY, { issues: [], values: { customer: A.customer, lines: A.lines } });
    expect(shownValues(draft).note).toBeNull();
    expect(updated.map((field) => field.key)).toEqual(["note"]);
  });

  it("本人清空、宿主又补上的值照宿主的显示;填了的不动", () => {
    const cleared = withEdit(FIELDS, withEdit(FIELDS, EMPTY, "customer", null), "note", "手填");
    const { draft } = withChecked(FIELDS, cleared, { issues: [], values: { ...B, note: "手填" } });
    expect(shownValues(draft)).toEqual({ ...B, note: "手填" });
    expect(editedKeys(draft)).toEqual(["note"]);
  });

  it("名称变了、编号没变:采用新名称但不提示", () => {
    const customer = { id: "a", label: "甲公司（新名）" };
    const { draft, updated } = withChecked(FIELDS, EMPTY, { issues: [], values: { ...A, customer } });
    expect(shownValues(draft).customer).toEqual(customer);
    expect(updated).toEqual([]);
  });
});
