// @vitest-environment happy-dom
/**
 * User risk: a list page's totals are what finance reads first. The footer must come from the server
 * envelope (the whole filtered set, not the page), be formatted like the column's own cells, never add
 * across currencies, line up under the right columns whatever tool columns sit in front (selection,
 * expand arrow, drag handle), never double up with a host-supplied `summary`, and reach the phone as
 * one 「合计」 card.
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { formatMoney } from "../format";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { moneyColumn, quantityColumn } from "./column-presets";
import { DataTable, type DataTableBaseProps } from "./data-table";
import { parseTableQuery, tableListParams, type Page, type TableQuery, type TableTotals } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  amount: string;
  currency: string;
  qty: string;
  children?: Row[];
}

const ROWS: Row[] = [
  { id: "a", name: "华东精工", amount: "1000.00", currency: "CNY", qty: "10" },
  { id: "b", name: "远航贸易", amount: "234.50", currency: "CNY", qty: "2.5" },
];
/** 带子行的一页:箭头列只在有父行时出现。 */
const TREE: Row[] = [{ ...ROWS[0]!, children: [{ id: "a1", name: "一厂", amount: "1", currency: "CNY", qty: "1" }] }, ROWS[1]!];

const NAME: ColumnsType<Row>[number] = { title: "客户", dataIndex: "name", key: "name" };
const AMOUNT = moneyColumn<Row>({ title: "金额", key: "amount" }, { pick: (row) => row.amount, currency: (row) => row.currency });
const QTY = quantityColumn<Row>({ title: "数量", key: "qty_kg" }, { pick: (row) => row.qty, unit: "kg" });
const COLUMNS: ColumnsType<Row> = [NAME, AMOUNT, QTY];

const TOTALS: TableTotals = { amount: "1234.5", qty_kg: "12.5" };

let view: MountedView | null = null;

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

/** happy-dom 没有 matchMedia:补一个所有断点同值的(`matches` 为真 = 每个断点都命中)。 */
function mockScreens(matches: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

beforeEach(() => mockScreens(false));

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

function stubQuery(): TableQuery {
  const state = parseTableQuery("", { keys: [] });
  const noop = () => undefined;
  return {
    query: state,
    filtered: false,
    listParams: tableListParams(state),
    apply: noop,
    setSearch: noop,
    setFilter: noop,
    setSort: noop,
    setPage: noop,
    setPageSize: noop,
    reset: noop,
    toListParams: () => tableListParams(state),
  };
}

function pageOf(totals?: TableTotals, items: Row[] = ROWS, total = 42, pageTotals?: TableTotals): Page<Row> {
  return { items, page: 1, pageSize: 20, total, totals, pageTotals };
}

type Overrides = Partial<DataTableBaseProps<Row>> & { items?: Row[]; total?: number; pageTotals?: TableTotals };

async function render(totals: TableTotals | undefined, overrides: Overrides = {}, compact = false) {
  const { items, total, pageTotals, ...props } = overrides;
  const table = <DataTable<Row> testId="bank" rowKey="id" columns={COLUMNS} page={pageOf(totals, items, total, pageTotals)} query={stubQuery()} {...props} />;
  const node = compact ? <CompactLayoutProvider compact>{table}</CompactLayoutProvider> : table;
  if (view) await view.rerender(node);
  else view = await mount(node);
}

function footerCells(): HTMLElement[] {
  return Array.from(view!.host.querySelectorAll<HTMLElement>(".ant-table-summary td"));
}

function footerTexts(): string[] {
  return footerCells().map((cell) => cell.textContent ?? "");
}

describe("DataTable totals footer", () => {
  it("draws the footer from Page.totals, formatted like the column cells, with 合计 in the first non-total column", async () => {
    await render(TOTALS);
    expect(footerTexts()).toEqual(["合计", "1,234.50", "12.5kg"]);
    expect(view!.host.querySelectorAll(".ant-table-summary")).toHaveLength(1);
  });

  it("follows the locale for the label", async () => {
    await render(TOTALS, { locale: "en" });
    expect(footerTexts()[0]).toBe("Total");
  });

  it("puts 合计 in the first column that has no total, and matches totals by dataIndex too", async () => {
    const byIndex: ColumnsType<Row> = [moneyColumn<Row>({ title: "金额", dataIndex: "amount" }, { pick: (row) => row.amount }), NAME];
    await render({ amount: "5" }, { columns: byIndex });
    expect(footerTexts()).toEqual(["5.00", "合计"]);
  });

  it("shows one figure per currency and never sums across them", async () => {
    await render({ amount: { CNY: "1234", USD: "56" } });
    const expected = `${formatMoney("1234", { currency: "CNY" })} · ${formatMoney("56", { currency: "USD" })}`;
    expect(footerTexts()[1]).toBe(expected);
    expect(view!.host.querySelectorAll('.ant-table-summary [data-part="total-figure"]')).toHaveLength(2);
  });

  it("keeps cells aligned behind a selection column and an expand-arrow column", async () => {
    await render(TOTALS, { rowSelection: { selectedRowKeys: [], onChange: () => undefined }, expandPlacement: "column", expandable: { expandedRowKeys: ["a"] }, items: TREE });
    const cells = footerCells();
    expect(cells.map((cell) => cell.textContent)).toEqual(["", "", "合计", "1,234.50", "12.5kg"]);
    expect(cells[0]?.className).toContain("ant-table-selection-column");
    expect(cells[1]?.className).toContain("eui-expand-column");
  });

  it("keeps cells aligned behind the drag-handle column", async () => {
    await render(TOTALS, { sortable: { onReorder: vi.fn() }, rowSelection: { selectedRowKeys: [], onChange: () => undefined } });
    expect(footerTexts()).toEqual(["", "", "合计", "1,234.50", "12.5kg"]);
  });

  it("skips responsive columns that antd drops at the current breakpoint, so cells stay aligned", async () => {
    const note: ColumnsType<Row>[number] = { title: "备注", dataIndex: "name", key: "note", responsive: ["xl"] };
    await render(TOTALS, { columns: [NAME, note, AMOUNT] });
    expect(footerTexts()).toEqual(["合计", "1,234.50"]);
  });

  it("puts 合计 in the first visible column when the first column is responsive-hidden", async () => {
    const first: ColumnsType<Row>[number] = { ...NAME, key: "first", responsive: ["xl"] };
    const id: ColumnsType<Row>[number] = { title: "编号", dataIndex: "id", key: "id" };
    await render(TOTALS, { columns: [first, id, AMOUNT] });
    expect(footerTexts()).toEqual(["合计", "1,234.50"]);
  });

  it("keeps a responsive column's cell when its breakpoint matches", async () => {
    // 所有断点都命中时紧凑版式也命中:强制保留表格形态。
    mockScreens(true);
    const note: ColumnsType<Row>[number] = { title: "备注", dataIndex: "name", key: "note", responsive: ["xl"] };
    await render(TOTALS, { columns: [NAME, note, AMOUNT], mobile: "table" });
    expect(footerTexts()).toEqual(["合计", "", "1,234.50"]);
  });

  it("lets a host summary win instead of doubling the footer", async () => {
    await render(TOTALS, {
      summary: () => (
        <tr data-test-id="host-summary">
          <td>host</td>
        </tr>
      ),
    });
    expect(view!.host.querySelector('[data-test-id="host-summary"]')).not.toBeNull();
    expect(view!.host.querySelector('[data-part="total-label"]')).toBeNull();
  });

  it("draws no footer without totals, with empty totals, or for columns opted out with aggregate none", async () => {
    await render(undefined);
    expect(view!.host.querySelector(".ant-table-summary")).toBeNull();
    await render({});
    expect(view!.host.querySelector(".ant-table-summary")).toBeNull();
    await render({ amount: "9" }, { columns: [NAME, { ...AMOUNT, aggregate: "none" }] });
    expect(view!.host.querySelector(".ant-table-summary")).toBeNull();
  });

  it("draws no auto footer when the table has no rows (page.total === 0 or items is empty), unless host passes summary", async () => {
    await render({ amount: "0", qty_kg: "0" }, { items: [], total: 0 });
    expect(view!.host.querySelector(".ant-table-summary")).toBeNull();
    expect(view!.host.querySelector('[data-part="total-label"]')).toBeNull();

    await render(TOTALS, { items: [], total: 10 });
    expect(view!.host.querySelector(".ant-table-summary")).toBeNull();

    await render(TOTALS, { items: ROWS, total: 0 });
    expect(view!.host.querySelector(".ant-table-summary")).toBeNull();

    await render(
      { amount: "0" },
      {
        items: [],
        total: 0,
        summary: () => (
          <tr data-test-id="host-empty-summary">
            <td>custom</td>
          </tr>
        ),
      },
    );
    expect(view!.host.querySelector('[data-test-id="host-empty-summary"]')).not.toBeNull();
  });
});

const PAGE_TOTALS: TableTotals = { amount: "1234.5", qty_kg: "12.5" };
const ALL_TOTALS: TableTotals = { amount: "98765.4", qty_kg: "300" };

describe("DataTable page totals (本页合计 + 全部合计)", () => {
  it("draws 本页合计 above 全部合计 when Page.pageTotals is given and the set spans several pages", async () => {
    await render(ALL_TOTALS, { pageTotals: PAGE_TOTALS, total: 42 });
    expect(footerTexts()).toEqual(["本页合计", "1,234.50", "12.5kg", "全部合计", "98,765.40", "300kg"]);
    const rows = Array.from(view!.host.querySelectorAll('.ant-table-summary [data-part="total-row"]'));
    expect(rows.map((row) => row.getAttribute("data-total"))).toEqual(["page", "all"]);
    expect(view!.host.querySelector('[data-test-id="bank-page-total-amount"]')?.textContent).toBe("1,234.50");
    expect(view!.host.querySelector('[data-test-id="bank-total-amount"]')?.textContent).toBe("98,765.40");
  });

  it("keeps the label in the same column on both rows and splits currencies per row", async () => {
    await render({ amount: { CNY: "10", USD: "5" } }, { pageTotals: { amount: { USD: "5" } }, total: 42 });
    expect(footerTexts()).toEqual(["本页合计", formatMoney("5", { currency: "USD" }), "", "全部合计", `${formatMoney("10", { currency: "CNY" })} · ${formatMoney("5", { currency: "USD" })}`, ""]);
  });

  it("draws one 合计 row when everything fits on the page or no page totals come back", async () => {
    await render(ALL_TOTALS, { pageTotals: PAGE_TOTALS, total: ROWS.length });
    expect(footerTexts()).toEqual(["合计", "98,765.40", "300kg"]);
    await render(ALL_TOTALS, { total: 42 });
    expect(footerTexts()).toEqual(["合计", "98,765.40", "300kg"]);
  });

  it("keeps both rows aligned behind a selection column and an expand-arrow column", async () => {
    await render(ALL_TOTALS, { pageTotals: PAGE_TOTALS, rowSelection: { selectedRowKeys: [], onChange: () => undefined }, expandPlacement: "column", expandable: { expandedRowKeys: ["a"] }, items: TREE });
    const rows = Array.from(view!.host.querySelectorAll<HTMLElement>('.ant-table-summary [data-part="total-row"]'));
    expect(rows.map((row) => Array.from(row.querySelectorAll("td")).map((cell) => cell.textContent))).toEqual([
      ["", "", "本页合计", "1,234.50", "12.5kg"],
      ["", "", "全部合计", "98,765.40", "300kg"],
    ]);
    for (const row of rows) {
      const cells = row.querySelectorAll("td");
      expect(cells[0]?.className).toContain("ant-table-selection-column");
      expect(cells[1]?.className).toContain("eui-expand-column");
    }
  });

  it("treats pageTotals: null (single-page envelope) as one 合计 row", async () => {
    await render(ALL_TOTALS, { pageTotals: null as unknown as TableTotals, total: 42 });
    expect(footerTexts()).toEqual(["合计", "98,765.40", "300kg"]);
    await render(ALL_TOTALS, { pageTotals: null as unknown as TableTotals, total: 42 }, true);
    expect(view!.host.querySelector('[data-test-id="bank-cards-page-totals"]')).toBeNull();
    expect(view!.host.querySelector('[data-test-id="bank-cards-totals"]')?.textContent).toContain("合计");
  });

  it("follows the locale and host label overrides", async () => {
    await render(ALL_TOTALS, { pageTotals: PAGE_TOTALS, locale: "en" });
    expect(footerTexts().filter((text) => /total/i.test(text))).toEqual(["Page total", "Grand total"]);
    await render(ALL_TOTALS, { pageTotals: PAGE_TOTALS, labels: { sortAsc: "升序", sortDesc: "降序", empty: "无", pageSize: "条/页", pageTotal: "当页小计", allTotal: "总计" } });
    expect(footerTexts().filter((text) => /计/.test(text))).toEqual(["当页小计", "总计"]);
  });

  it("shows 本页合计 and 全部合计 cards on the phone", async () => {
    await render(ALL_TOTALS, { pageTotals: PAGE_TOTALS }, true);
    const page = view!.host.querySelector<HTMLElement>('[data-test-id="bank-cards-page-totals"]');
    const all = view!.host.querySelector<HTMLElement>('[data-test-id="bank-cards-totals"]');
    expect(page?.textContent).toContain("本页合计");
    expect(Array.from(page!.querySelectorAll("dd")).map((node) => node.textContent)).toEqual(["1,234.50", "12.5kg"]);
    expect(all?.textContent).toContain("全部合计");
    expect(Array.from(all!.querySelectorAll("dd")).map((node) => node.textContent)).toEqual(["98,765.40", "300kg"]);
    expect(page!.compareDocumentPosition(all!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("DataTable totals on phone cards", () => {
  it("shows one 合计 card with a label: value line per total column, before the pager", async () => {
    await render(TOTALS, {}, true);
    const card = view!.host.querySelector<HTMLElement>('[data-test-id="bank-cards-totals"]');
    expect(card).not.toBeNull();
    expect(card?.textContent).toContain("合计");
    expect(Array.from(card!.querySelectorAll("dt")).map((node) => node.textContent)).toEqual(["金额", "数量"]);
    expect(Array.from(card!.querySelectorAll("dd")).map((node) => node.textContent)).toEqual(["1,234.50", "12.5kg"]);
    const pager = view!.host.querySelector('[data-test-id="bank-cards-pagination"]')!;
    expect(card!.compareDocumentPosition(pager) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(view!.host.querySelector(".ant-table-summary")).toBeNull();
  });

  it("drops the host summary on cards and shows no card without totals or when the table is empty", async () => {
    await render(undefined, { summary: () => <tr data-test-id="host-summary" /> }, true);
    expect(view!.host.querySelector('[data-test-id="host-summary"]')).toBeNull();
    expect(view!.host.querySelector('[data-test-id="bank-cards-totals"]')).toBeNull();

    await render({ amount: "0", qty_kg: "0" }, { items: [], total: 0 }, true);
    expect(view!.host.querySelector('[data-test-id="bank-cards-totals"]')).toBeNull();
  });
});
