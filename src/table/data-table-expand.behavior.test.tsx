// @vitest-environment happy-dom
/**
 * User risk: 客户树这类列表靠 `DataTable` 透传 antd `expandable` 懒加载子行。透传断了,箭头点了
 * 没反应或者子行不出来;手机卡片不认 `expandable`,手机上就再也看不到成员。这里钉住:
 * 桌面透传(受控展开、默认 EasyUI 箭头、rowClassName / onRow)、宿主箭头优先,以及手机卡片
 * 把展开行的子行排成缩进卡片。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DataTable, type DataTableBaseProps, type DataTableLabels } from "./data-table";
import { parseTableQuery, tableListParams, type Page, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: DataTableLabels = {
  search: "检索",
  reset: "重置",
  filter: "筛选",
  sortAsc: "升序",
  sortDesc: "降序",
  empty: "暂无数据",
  pageSize: "条/页",
  expandRow: "展开",
  collapseRow: "收起",
};

interface Row {
  id: string;
  name: string;
  children?: Row[];
}

const PAGE: Page<Row> = {
  items: [
    { id: "a", name: "华东集团", children: [{ id: "a1", name: "华东一厂" }, { id: "a2", name: "华东二厂" }] },
    { id: "b", name: "南方集团", children: [] },
    { id: "c", name: "独立客户" },
  ],
  page: 1,
  pageSize: 20,
  total: 3,
};

const COLUMNS: ColumnsType<Row> = [{ title: "客户", dataIndex: "name", key: "name" }];

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

/** 视口桩:只有手机断点那条查询返回 true。 */
function installViewport(phone: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: phone && query.includes("not all and (min-width: 48rem)"),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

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

let view: MountedView | null = null;
let expanded: [boolean, string][] = [];
let clicked: string[] = [];

afterEach(async () => {
  await view?.unmount();
  view = null;
  expanded = [];
  clicked = [];
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

type Overrides = Partial<DataTableBaseProps<Row>>;

async function renderTable(phone: boolean, overrides: Overrides = {}) {
  installViewport(phone);
  view = await mount(
    <DataTable<Row>
      testId="list"
      rowKey="id"
      columns={COLUMNS}
      page={PAGE}
      query={stubQuery()}
      labels={LABELS}
      expandable={{
        expandedRowKeys: ["a"],
        onExpand: (open, record) => expanded.push([open, record.id]),
      }}
      {...overrides}
    />,
  );
}

function all(selector: string): HTMLElement[] {
  return Array.from(view!.host.querySelectorAll<HTMLElement>(selector));
}

function rowOf(key: string): HTMLElement {
  const row = view!.host.querySelector<HTMLElement>(`tr[data-row-key='${key}']`);
  if (!row) throw new Error(`Missing row ${key}`);
  return row;
}

describe("DataTable expandable — desktop", () => {
  it("forwards controlled expansion: expanded parents show their child rows", async () => {
    await renderTable(false);
    expect(all("tbody tr.ant-table-row").map((row) => row.getAttribute("data-row-key"))).toEqual(["a", "a1", "a2", "b", "c"]);
  });

  it("uses the EasyUI chevron by default: labelled, rotating, reduced-motion aware; leaves get a placeholder", async () => {
    await renderTable(false);
    const open = rowOf("a").querySelector<HTMLElement>("[data-part='expand-toggle']")!;
    expect(open.getAttribute("aria-expanded")).toBe("true");
    expect(open.getAttribute("aria-label")).toBe("收起");
    const chevron = open.querySelector("[data-part='expand-chevron']")!.getAttribute("class")!.split(/\s+/);
    expect(chevron).toEqual(expect.arrayContaining(["rotate-90", "motion-reduce:transition-none"]));
    const closed = rowOf("b").querySelector<HTMLElement>("[data-part='expand-toggle']")!;
    expect(closed.getAttribute("aria-label")).toBe("展开");
    expect(closed.querySelector("[data-part='expand-chevron']")!.getAttribute("class")).toContain("rotate-0");
    expect(rowOf("c").querySelector("[data-part='expand-toggle']")).toBeNull();
    await click(closed);
    expect(expanded).toEqual([[true, "b"]]);
  });

  it("a host expandIcon wins over the default chevron", async () => {
    await renderTable(false, {
      expandable: { expandedRowKeys: [], expandIcon: () => <span data-test-id="host-icon" /> },
    });
    expect(all("[data-test-id='host-icon']").length).toBeGreaterThan(0);
    expect(all("[data-part='expand-toggle']")).toHaveLength(0);
  });

  it("forwards rowClassName and onRow to the table rows", async () => {
    await renderTable(false, {
      rowClassName: (record) => (record.children ? "is-group" : ""),
      onRow: (record) => ({ onClick: () => clicked.push(record.id) }),
    });
    expect(rowOf("a").className).toContain("is-group");
    expect(rowOf("c").className).not.toContain("is-group");
    await click(rowOf("c").querySelector("td")!);
    expect(clicked).toEqual(["c"]);
  });
});

describe("DataTable expandable — phone cards", () => {
  function cardKeys(): (string | null)[] {
    return all("[data-test-id='list-cards-card']").map((card) => card.getAttribute("data-row-key"));
  }

  it("renders expanded children as indented cards under their parent", async () => {
    await renderTable(true);
    expect(cardKeys()).toEqual(["a", "a1", "a2", "b", "c"]);
    const branch = view!.host.querySelector<HTMLElement>("[data-part='card-children'][data-parent-key='a']")!;
    expect(branch.style.paddingLeft).toBe("16px");
    expect(Array.from(branch.querySelectorAll("[data-test-id='list-cards-card']"), (card) => card.getAttribute("data-row-key"))).toEqual(["a1", "a2"]);
  });

  it("the card chevron reports through onExpand; leaves have none", async () => {
    await renderTable(true);
    const cardOf = (key: string) => view!.host.querySelector<HTMLElement>(`[data-test-id='list-cards-card'][data-row-key='${key}']`)!;
    expect(cardOf("a").querySelector("[data-part='expand-toggle']")!.getAttribute("aria-expanded")).toBe("true");
    expect(cardOf("c").querySelector("[data-part='expand-toggle']")).toBeNull();
    await click(cardOf("b").querySelector("[data-part='expand-toggle']")!);
    expect(expanded).toEqual([[true, "b"]]);
  });

  it("uncontrolled: the cards keep their own expanded keys; rowExpandable and indentSize are honoured", async () => {
    await renderTable(true, { expandable: { rowExpandable: (record) => record.id !== "b", indentSize: 24 } });
    expect(cardKeys()).toEqual(["a", "b", "c"]);
    expect(all("[data-part='expand-toggle']")).toHaveLength(2);
    await click(all("[data-part='expand-toggle']")[0]!);
    expect(cardKeys()).toEqual(["a", "a1", "a2", "b", "c"]);
    expect(view!.host.querySelector<HTMLElement>("[data-part='card-children']")!.style.paddingLeft).toBe("24px");
  });

  it("falls back to expandedRowRender when the row has no child array", async () => {
    await renderTable(true, {
      expandable: {
        expandedRowKeys: ["c"],
        rowExpandable: () => true,
        expandedRowRender: (record) => <p data-test-id="detail">{record.name} 明细</p>,
      },
    });
    expect(view!.host.querySelector("[data-part='card-children'][data-parent-key='c'] [data-test-id='detail']")?.textContent).toBe("独立客户 明细");
  });
});
