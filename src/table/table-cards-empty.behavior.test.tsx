// @vitest-environment happy-dom
/**
 * User risk: 手机卡片上一条「备注:—」「日期:无」的定义项是纯噪声,一张卡挤满占位符时
 * 真正有值的字段反而看不见;反过来,钉在右边的状态列被当成动作列甩到卡片底部,
 * 「已启用」就成了一个看起来能点的按钮。这里守住:占位符隐藏、按列 / 按表可覆盖、
 * 标题列永不丢,以及动作列的判定口径(`kind` 优先,旧写法 `fixed: "right"` 仍算动作)。
 */
import type { ColumnsType, TableProps } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DataTable, type DataTableLabels } from "./data-table";
import { TableCards } from "./table-cards";
import { cellText, isActionsColumn, isEmptyCell } from "./table-cards-columns";
import { withEllipsis, type MobileColumn } from "./table-columns";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: DataTableLabels = {
  search: "检索",
  reset: "重置",
  filter: "筛选",
  sortAsc: "升序",
  sortDesc: "降序",
  empty: "暂无数据",
  pageSize: "条/页",
};

interface Row {
  id: string;
  name: string;
  owner: string;
  note: string;
  amount: string;
}

const ROW: Row = { id: "a", name: "华东区续约", owner: "张三", note: "   ", amount: "—" };

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function baseColumns(): MobileColumn<Row>[] {
  return [
    { title: "名称", dataIndex: "name", key: "name" },
    { title: "负责人", dataIndex: "owner", key: "owner" },
    { title: "备注", dataIndex: "note", key: "note" },
    { title: "金额", dataIndex: "amount", key: "amount" },
    { title: "到期", key: "due", render: () => <span className="text-ink-faint">—</span> },
  ];
}

interface CardsExtra {
  hideEmptyFields?: boolean;
  row?: Row;
  rowSelection?: TableProps<Row>["rowSelection"];
}

async function renderCards(columns: ColumnsType<Row>, extra: CardsExtra = {}) {
  view = await mount(
    <TableCards<Row>
      testId="list"
      rowKey="id"
      labels={LABELS}
      columns={columns}
      rows={[extra.row ?? ROW]}
      hideEmptyFields={extra.hideEmptyFields}
      rowSelection={extra.rowSelection}
    />,
  );
  const card = view.host.querySelector<HTMLElement>("[data-test-id='list-cards-card']");
  if (!card) throw new Error("card not rendered");
  return card;
}

function terms(card: HTMLElement): string[] {
  return Array.from(card.querySelectorAll("dt"), (node) => node.textContent ?? "");
}

function footer(card: HTMLElement): string {
  const row = Array.from(card.children).find((child) => child.classList.contains("justify-end"));
  return row?.textContent ?? "";
}

describe("isEmptyCell", () => {
  it("treats null / undefined / empty string / false as empty in both modes", () => {
    for (const value of [null, undefined, "", false]) {
      expect(isEmptyCell(value)).toBe(true);
      expect(isEmptyCell(value, false)).toBe(true);
    }
  });

  it("treats whitespace, the — placeholder and elements wrapping them as empty by default", () => {
    expect(isEmptyCell("   ")).toBe(true);
    expect(isEmptyCell("—")).toBe(true);
    expect(isEmptyCell(" — ")).toBe(true);
    expect(isEmptyCell(<span>—</span>)).toBe(true);
  });

  it("keeps whitespace and placeholders when placeholders=false (old behaviour)", () => {
    expect(isEmptyCell("   ", false)).toBe(false);
    expect(isEmptyCell("—", false)).toBe(false);
    expect(isEmptyCell(<span>—</span>, false)).toBe(false);
  });

  it("keeps real values: 0, text, nested elements", () => {
    expect(isEmptyCell(0)).toBe(false);
    expect(isEmptyCell("无效")).toBe(false);
    expect(isEmptyCell(<span>100</span>)).toBe(false);
    expect(
      isEmptyCell(
        <span>
          <b>—</b>
        </span>,
      ),
    ).toBe(false);
  });
});

describe("TableCards empty fields", () => {
  it("hides whitespace and — placeholder fields by default", async () => {
    const card = await renderCards(baseColumns());
    expect(terms(card)).toEqual(["负责人"]);
  });

  it("hideEmptyFields={false} restores the old behaviour (placeholders stay)", async () => {
    const card = await renderCards(baseColumns(), { hideEmptyFields: false });
    expect(terms(card)).toEqual(["负责人", "备注", "金额", "到期"]);
  });

  it("a column with emptyValue: 'show' keeps its row", async () => {
    const columns = baseColumns().map((column) =>
      column.key === "amount" ? { ...column, emptyValue: "show" as const } : column,
    );
    const card = await renderCards(columns);
    expect(terms(card)).toEqual(["负责人", "金额"]);
    expect(card.querySelector("dd")?.textContent).toBe("张三");
  });

  it("never drops the title column, even when its value is a placeholder", async () => {
    const card = await renderCards(baseColumns(), { row: { ...ROW, name: "—" } });
    expect(card.textContent).toContain("—");
    expect(terms(card)).toEqual(["负责人"]);
  });
});

describe("card actions classification", () => {
  it("isActionsColumn: actionsKey, kind 'actions', or fixed right without kind", () => {
    const base: MobileColumn<Row> = { title: "x" };
    expect(isActionsColumn({ ...base, key: "actions" }, "actions")).toBe(true);
    expect(isActionsColumn({ ...base, key: "ops", kind: "actions" }, "actions")).toBe(true);
    expect(isActionsColumn({ ...base, key: "ops", fixed: "right" }, "actions")).toBe(true);
    expect(isActionsColumn({ ...base, key: "state", fixed: "right", kind: "status" }, "actions")).toBe(false);
    expect(isActionsColumn({ ...base, key: "state", fixed: "left" }, "actions")).toBe(false);
  });

  it("a pinned-right status column with kind 'status' stays a field", async () => {
    const columns: MobileColumn<Row>[] = [
      { title: "名称", dataIndex: "name", key: "name" },
      { title: "状态", key: "state", fixed: "right", kind: "status", render: () => <span>已启用</span> },
      { title: "操作", key: "actions", fixed: "right", render: () => <span>编辑</span> },
    ];
    const card = await renderCards(columns);
    expect(terms(card)).toEqual(["状态"]);
    expect(footer(card)).toBe("编辑");
  });

  it("a pinned-right column without kind is still a card action (backward compatible)", async () => {
    const columns: MobileColumn<Row>[] = [
      { title: "名称", dataIndex: "name", key: "name" },
      { title: "状态", key: "state", fixed: "right", render: () => <span>已启用</span> },
      { title: "更多", key: "more", kind: "actions", render: () => <span>更多</span> },
    ];
    const card = await renderCards(columns);
    expect(terms(card)).toEqual([]);
    expect(footer(card)).toBe("已启用更多");
  });
});

describe("withEllipsis on cards", () => {
  it("an empty withEllipsis cell is not wrapped, so the card hides it in both modes", async () => {
    const columns: MobileColumn<Row>[] = [
      { title: "名称", dataIndex: "name", key: "name" },
      withEllipsis<Row>({ title: "摘要", key: "summary", render: () => null }, 240),
      withEllipsis<Row>({ title: "说明", key: "detail", render: () => "" }, 240),
      withEllipsis<Row>({ title: "负责人", dataIndex: "owner", key: "owner" }, 120),
    ];
    expect(terms(await renderCards(columns))).toEqual(["负责人"]);
    await view?.unmount();
    expect(terms(await renderCards(columns, { hideEmptyFields: false }))).toEqual(["负责人"]);
  });

  it("the row checkbox names the row by a withEllipsis title column", async () => {
    const columns: MobileColumn<Row>[] = [
      withEllipsis<Row>({ title: "负责人", dataIndex: "owner", key: "owner" }, 120),
      { title: "名称", dataIndex: "name", key: "name" },
    ];
    await renderCards(columns, { rowSelection: { selectedRowKeys: [], onChange: () => undefined } });
    const node = byTestId(view!.host, "list-cards-select-a");
    const input = node instanceof HTMLInputElement ? node : node.querySelector("input");
    expect(input?.getAttribute("aria-label")).toBe("选择 张三");
  });

  it("cellText reads text wrapped in single elements, not richer nodes", () => {
    expect(cellText("张三")).toBe("张三");
    expect(cellText(7)).toBe("7");
    expect(cellText(<span>张三</span>)).toBe("张三");
    expect(
      cellText(
        <span>
          <b>张三</b>
        </span>,
      ),
    ).toBe("张三");
    expect(cellText(<span> </span>)).toBeNull();
    expect(
      cellText(
        <span>
          <b>张</b>三
        </span>,
      ),
    ).toBeNull();
    expect(cellText(null)).toBeNull();
  });
});

/** 手机视口桩:`useIsPhone` 读到的断点查询恒为命中;用完放回环境自带的 matchMedia。 */
const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

function installPhone(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: query.includes("not all and (min-width: 48rem)"),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

function restoreMatchMedia(): void {
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
}

function stubQuery(): TableQuery {
  const state = parseTableQuery("", { keys: ["q"] });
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

function phoneCard(): HTMLElement {
  const card = view!.host.querySelector<HTMLElement>("[data-test-id='list-cards-card']");
  if (!card) throw new Error("card not rendered");
  return card;
}

describe("hideEmptyFields pass-through (phone cards)", () => {
  afterEach(restoreMatchMedia);

  it("ClientTable hides placeholders by default and passes hideEmptyFields={false} through", async () => {
    installPhone();
    view = await mount(<ClientTable<Row> testId="list" rowKey="id" columns={baseColumns()} rows={[ROW]} labels={LABELS} />);
    expect(terms(phoneCard())).toEqual(["负责人"]);
    await view.rerender(
      <ClientTable<Row>
        testId="list"
        rowKey="id"
        columns={baseColumns()}
        rows={[ROW]}
        labels={LABELS}
        hideEmptyFields={false}
      />,
    );
    expect(terms(phoneCard())).toEqual(["负责人", "备注", "金额", "到期"]);
  });

  it("DataTable passes hideEmptyFields={false} through to its cards", async () => {
    installPhone();
    view = await mount(
      <DataTable<Row>
        testId="list"
        rowKey="id"
        columns={baseColumns()}
        page={{ items: [ROW], page: 1, pageSize: 20, total: 1 }}
        query={stubQuery()}
        labels={LABELS}
        hideEmptyFields={false}
      />,
    );
    expect(terms(phoneCard())).toEqual(["负责人", "备注", "金额", "到期"]);
  });
});
