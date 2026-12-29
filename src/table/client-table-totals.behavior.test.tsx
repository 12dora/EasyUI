// @vitest-environment happy-dom
/**
 * User risk: an in-memory table that sums its rows must not drift by cents, must not add dollars to
 * yuan, and must not start summing columns nobody asked it to (unit-price columns use the same money
 * preset). Opt-in is `aggregate: "sum"` only.
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { formatMoney } from "../format";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable, type ClientTableBaseProps } from "./client-table";
import { moneyColumn, quantityColumn } from "./column-presets";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  amount: string;
  currency: string;
  qty: number;
}

const ROWS: Row[] = [
  { id: "a", name: "甲", amount: "0.1", currency: "CNY", qty: 1.5 },
  { id: "b", name: "乙", amount: "0.2", currency: "CNY", qty: 2 },
  { id: "c", name: "丙", amount: "50.00", currency: "USD", qty: 0.25 },
];

const NAME: MobileColumn<Row> = { title: "名称", dataIndex: "name", key: "name" };
const QTY = quantityColumn<Row>({ title: "数量", key: "qty", aggregate: "sum" }, { pick: (row) => row.qty });

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render(columns: ColumnsType<Row>, overrides: Partial<ClientTableBaseProps<Row>> & { rows?: Row[] } = {}, compact = false) {
  const table = <ClientTable<Row> testId="m" rowKey="id" columns={columns} rows={ROWS} pagination={false} {...overrides} />;
  const node = compact ? <CompactLayoutProvider compact>{table}</CompactLayoutProvider> : table;
  if (view) await view.rerender(node);
  else view = await mount(node);
}

function footerTexts(): string[] {
  return Array.from(view!.host.querySelectorAll(".ant-table-summary td")).map((cell) => cell.textContent ?? "");
}

describe("ClientTable aggregate sums", () => {
  it("sums opted-in columns exactly and formats them like the cells", async () => {
    // formatTotal 直接给出原始字符串:浮点累加会得到 0.30000000000000004。
    const exact: MobileColumn<Row> = { title: "金额", key: "amount", aggregate: "sum", aggregateValue: (row) => (row.currency === "CNY" ? row.amount : null), formatTotal: (total) => total };
    await render([NAME, exact, QTY]);
    expect(footerTexts()).toEqual(["合计", "0.3", "3.75"]);
  });

  it("splits a multi-currency column per currency (moneyColumn currency function) and never sums across", async () => {
    const amount = moneyColumn<Row>({ title: "金额", key: "amount", aggregate: "sum" }, { pick: (row) => row.amount, currency: (row) => row.currency });
    await render([NAME, amount]);
    expect(footerTexts()[1]).toBe(`${formatMoney("0.3", { currency: "CNY" })} · ${formatMoney("50", { currency: "USD" })}`);
  });

  it("takes a currency accessor on a hand-written column", async () => {
    const amount: MobileColumn<Row> = { title: "金额", dataIndex: "amount", aggregate: "sum", aggregateCurrency: (row) => row.currency };
    await render([NAME, amount]);
    expect(footerTexts()[1]).toBe("CNY 0.3 · USD 50");
  });

  it("does not sum money or quantity presets unless the column opts in", async () => {
    const amount = moneyColumn<Row>({ title: "单价", key: "price" }, { pick: (row) => row.amount });
    const qty = quantityColumn<Row>({ title: "数量", key: "qty" }, { pick: (row) => row.qty });
    await render([NAME, amount, qty]);
    expect(view!.host.querySelector(".ant-table-summary")).toBeNull();
  });

  it("pages locally: 本页合计 sums the current page, 全部合计 every row", async () => {
    const rows = Array.from({ length: 25 }, (_, index): Row => ({ id: `r${index}`, name: `n${index}`, amount: "1", currency: "CNY", qty: 1 }));
    await render([NAME, QTY], { rows, pagination: { pageSize: 10 } });
    expect(footerTexts()).toEqual(["本页合计", "10", "全部合计", "25"]);
    expect(Array.from(view!.host.querySelectorAll('[data-part="total-row"]')).map((row) => row.getAttribute("data-total"))).toEqual(["page", "all"]);
  });

  it("keeps one 合计 row when every row fits on the page", async () => {
    await render([NAME, QTY], { pagination: { pageSize: 10 } });
    expect(footerTexts()).toEqual(["合计", "3.75"]);
  });

  it("draws no footer for an empty table and lets a host summary win even when empty", async () => {
    await render([NAME, QTY], { rows: [] });
    expect(view!.host.querySelector(".ant-table-summary")).toBeNull();
    expect(view!.host.querySelector('[data-part="total-label"]')).toBeNull();
    await render([NAME, QTY], { rows: [], summary: () => <tr data-test-id="host-empty-summary" /> });
    expect(view!.host.querySelector('[data-test-id="host-empty-summary"]')).not.toBeNull();
    await render([NAME, QTY], { summary: () => <tr data-test-id="host-summary" /> });
    expect(view!.host.querySelector('[data-test-id="host-summary"]')).not.toBeNull();
    expect(view!.host.querySelector('[data-part="total-label"]')).toBeNull();
  });

  it("keeps cells aligned behind a selection column", async () => {
    await render([NAME, QTY], { rowSelection: { selectedRowKeys: [], onChange: () => undefined } });
    expect(footerTexts()).toEqual(["", "合计", "3.75"]);
  });
});

describe("ClientTable sums on phone cards", () => {
  it("shows the 合计 card with the same sums and hides it when rows are empty", async () => {
    await render([NAME, QTY], {}, true);
    const card = view!.host.querySelector<HTMLElement>('[data-test-id="m-cards-totals"]');
    expect(card?.textContent).toContain("合计");
    expect(card?.querySelector("dd")?.textContent).toBe("3.75");

    await render([NAME, QTY], { rows: [] }, true);
    expect(view!.host.querySelector('[data-test-id="m-cards-totals"]')).toBeNull();
  });

  it("shows 本页合计 and 全部合计 cards when the cards page locally", async () => {
    const rows = Array.from({ length: 25 }, (_, index): Row => ({ id: `r${index}`, name: `n${index}`, amount: "1", currency: "CNY", qty: 1 }));
    await render([NAME, QTY], { rows, pagination: { pageSize: 10 } }, true);
    const page = view!.host.querySelector<HTMLElement>('[data-test-id="m-cards-page-totals"]');
    const all = view!.host.querySelector<HTMLElement>('[data-test-id="m-cards-totals"]');
    expect(page?.textContent).toContain("本页合计");
    expect(page?.querySelector("dd")?.textContent).toBe("10");
    expect(all?.textContent).toContain("全部合计");
    expect(all?.querySelector("dd")?.textContent).toBe("25");
    expect(page!.compareDocumentPosition(all!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
