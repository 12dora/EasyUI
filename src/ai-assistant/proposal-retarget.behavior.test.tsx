// @vitest-environment happy-dom
/** 用户风险:改过一格后换客户,其余格仍是上一个客户的内容;没显示过的内容被写入;单价显示与写入不同。 */
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { click, settle } from "../enterprise/behavior-test-utils";
import { card, installAiHooks, must, type } from "./ai-assistant.test-support";
import type { AiCheckResult, AiEntityValue, AiProposal, AiRow, AiTableEdits, AiValues } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installAiHooks();

const LINES: AiProposal = {
  id: "p4",
  title: "登记合同",
  state: "pending",
  fields: [
    { key: "customer", label: "客户", kind: "entity", reload: true },
    {
      key: "lines",
      label: "明细",
      kind: "table",
      columns: [
        { key: "product", label: "产品", kind: "text" },
        { key: "qty", label: "数量", kind: "number" },
        { key: "price", label: "单价", kind: "money", decimals: 6 },
      ],
    },
  ],
  values: { customer: { id: "a", label: "甲公司" }, lines: linesOf("a") },
  matches: [{ field: "customer", noun: "客户", state: "ambiguous", candidates: ["a", "b", "c", "s"].map((id) => ({ id, label: `客户 ${id}` })) }],
};
function linesOf(id: string): AiRow[] {
  return Array.from({ length: id === "s" ? 2 : 3 }, (_, index) => ({ product: `${id}${index}`, qty: index + 1, price: 0.8545 }));
}
/** 与内核同一规则:改过的格取本人的值,其余按目标重算;行数不同则保留收到的行并给出标记。 */
const check = async (_id: string, values: AiValues, edited: readonly string[], _signal: AbortSignal, tables: AiTableEdits): Promise<AiCheckResult> => {
  const customer = (edited.includes("customer") ? values.customer : LINES.values.customer) as AiEntityValue;
  const base = linesOf(customer.id ?? "a");
  const table = tables.lines;
  const baseline = { customer: LINES.values.customer, lines: base };
  if (!table) return { issues: [], baseline, values: { customer, lines: base } };
  const given = values.lines as readonly AiRow[];
  if (table.total !== base.length) return { issues: [], baseline, values: { customer, lines: given }, unaligned: { lines: `mark-${customer.id}` } };
  const lines = table.kept.map((row, index) => ({ ...base[row], ...Object.fromEntries(table.cells.filter((cell) => cell.row === row).map(({ column }) => [column, given[index]?.[column]])) }));
  return { issues: [], baseline, values: { customer, lines } };
};
const pick = async (id: string) => {
  await click(must(`card-match-customer-choice-id:${id}`));
  await settle();
};
const cell = (row: number, column: string) => (must(`card-lines-${row}-${column}`) as HTMLInputElement).value;
const products = () => [0, 1, 2].map((row) => cell(row, "product"));

describe("改过表格后换目标", () => {
  it("只改过一格:其余格按新客户重算并显示;连换两次同样;写入的就是显示的", async () => {
    const { onApply } = await card(LINES, { onCheck: check });
    await type("card-lines-1-qty", "9");
    await pick("b");
    expect([products(), cell(1, "qty")]).toEqual([["b0", "b1", "b2"], "9"]);
    expect(must("card-updated").textContent).toBe("已更新：明细");
    expect(must("card-lines").querySelectorAll("[data-part='ai-cell-changed']")).toHaveLength(1);
    await pick("c");
    expect([products(), cell(1, "qty")]).toEqual([["c0", "c1", "c2"], "9"]);
    await click(must("card-confirm"));
    await settle();
    const lines = linesOf("c").map((row, index) => (index === 1 ? { ...row, qty: 9 } : row));
    expect(onApply).toHaveBeenCalledWith("p4", { customer: { id: "c", label: "客户 c" }, lines }, ["lines", "customer"], { lines: { total: 3, kept: [0, 1, 2], cells: [{ row: 1, column: "qty" }] } });
  });

  it("取消勾选的行换客户后仍不写入,其余行按新客户重算", async () => {
    const { onApply } = await card(LINES, { onCheck: check });
    await click(must("card-lines").querySelectorAll<HTMLInputElement>("tr[data-row-key] input[type='checkbox']")[1]!);
    await pick("b");
    expect([cell(0, "product"), cell(2, "product")]).toEqual(["b0", "b2"]);
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p4", expect.objectContaining({ lines: [linesOf("b")[0], linesOf("b")[2]] }), ["lines", "customer"], { lines: { total: 3, kept: [0, 2], cells: [] } });
  });

  it("换客户后改一格再改回:再换客户时这一格照常重算", async () => {
    await card(LINES, { onCheck: check });
    await pick("b");
    await type("card-lines-0-product", "X");
    await type("card-lines-0-product", "b0");
    await pick("c");
    expect(products()).toEqual(["c0", "c1", "c2"]);
  });
});

describe("只读字段", () => {
  it("显示为文字,没有输入框与必填标记,为空也不拦;写入前变了先显示新的", async () => {
    const terms = { key: "terms", label: "付款条件", kind: "textarea", required: true, readOnly: true } as const;
    const line = { key: "lines", label: "明细", kind: "table", columns: [{ key: "unit", label: "单位", kind: "text", required: true, readOnly: true }] } as const;
    const proposal: AiProposal = { ...LINES, matches: [], fields: [terms, line], values: { terms: "预付\n30%", lines: [{ unit: "吨" }, { unit: null }] } };
    const next = { ...proposal.values, terms: null };
    const onApply = vi.fn().mockResolvedValueOnce({ ok: false, changed: true }).mockResolvedValue({ ok: true });
    await card(proposal, { onApply, onCheck: async () => ({ issues: [], values: next, baseline: next }) });
    expect(must("card-terms").textContent).toBe("预付\n30%");
    expect(must("card-lines-0-unit").textContent).toBe("吨");
    expect(must("card-fields").querySelectorAll("textarea, input:not([type='checkbox']), [aria-required='true']")).toHaveLength(0);
    expect(must("card-fields").textContent).not.toContain("*");
    await click(must("card-confirm"));
    await settle();
    expect(must("card-terms").textContent).toBe("空");
    expect(must("card-updated").textContent).toContain("已更新：付款条件");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenLastCalledWith("p4", next, [], {});
  });
});

describe("写入前先核对", () => {
  it("行数对不上:保留本人的行并请核对,再确认时带上标记", async () => {
    const { onApply } = await card(LINES, { onCheck: check });
    await type("card-lines-1-qty", "9");
    await pick("s");
    expect(products()).toEqual(["a0", "a1", "a2"]);
    expect(must("card-updated").textContent).toBe("内容已更新，请核对后再确认");
    expect(onApply).not.toHaveBeenCalled();
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p4", expect.anything(), ["lines", "customer"], { lines: expect.objectContaining({ acknowledged: "mark-s" }) });
  });

  it("宿主刷新了内容:没改过的格换新,旧的问题作废,留有修改的立即重新检查", async () => {
    const onCheck = vi.fn(check).mockResolvedValueOnce({ issues: [{ level: "error", message: "产品已停用" }] });
    const { refresh, onApply } = await card(LINES, { onCheck });
    await type("card-lines-1-qty", "9");
    await click(must("card-confirm"));
    await settle();
    expect(must("card").textContent).toContain("产品已停用");
    const lines = linesOf("a").map((row) => ({ ...row, price: 2 }));
    onCheck.mockImplementation(async (_id, values) => ({ issues: [], values, baseline: { ...LINES.values, lines } }));
    await refresh({ ...LINES, values: { ...LINES.values, lines } });
    expect(onCheck).toHaveBeenCalledTimes(2);
    expect(must("card").textContent).not.toContain("产品已停用");
    expect([cell(0, "price"), cell(1, "price"), cell(1, "qty")]).toEqual(["2.00", "2.00", "9"]);
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it("确认前的检查多出有值的列:先显示并请核对,不写入", async () => {
    const wide = LINES.fields;
    const fields = wide.map((field) => (field.key === "lines" ? { ...field, columns: field.columns!.slice(0, 2) } : field));
    const onCheck = vi.fn(async (_id: string, values: AiValues): Promise<AiCheckResult> => ({ issues: [], fields: wide, values, baseline: LINES.values }));
    const { onApply } = await card({ ...LINES, fields }, { onCheck });
    await type("card-lines-1-qty", "9");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).not.toHaveBeenCalled();
    expect(must("card-updated").textContent).toContain("已更新：明细");
    expect(cell(0, "price")).toBe("0.8545");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it("单价按给定的小数位显示与修改,不四舍五入到两位;两位以内补足两位", async () => {
    const { onApply } = await card(LINES);
    expect(cell(0, "price")).toBe("0.8545");
    await type("card-lines-0-price", "1.123456");
    await type("card-lines-1-price", "1.5");
    await act(async () => {
      must("card-lines-1-price").dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    expect(cell(1, "price")).toBe("1.50");
    await click(must("card-confirm"));
    await settle();
    expect(onApply).toHaveBeenCalledWith("p4", expect.objectContaining({ lines: [{ ...linesOf("a")[0], price: 1.123456 }, { ...linesOf("a")[1], price: 1.5 }, linesOf("a")[2]] }), ["lines"], expect.anything());
  });
});
