// @vitest-environment happy-dom
/**
 * 用户风险:可展开表格每次都要宿主手写 `toggleOnRowClick: true`,或者仅传了 `children` 树却点行展不开;
 * 反过来,带行激活 / 行点击的表格不能被默认展开抢走点击,不可展开的叶子行不能出现误导性的手形指针。
 * 这里覆盖全部五个组件家族(DataTable / ClientTable / DataTableShell / DensityTable / TableCards)、
 * 纯 `children` 树、显式 opt-out / 覆盖、行动作让位以及嵌套表格与选字豁免。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DataTable } from "./data-table";
import { DataTableShell } from "./data-table-shell";
import { DensityTable } from "./density-table";
import { TableCards } from "./table-cards";
import type { TableExpandable } from "./table-expandable";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  children?: Row[];
}

const TREE_ROWS: Row[] = [
  { id: "a", name: "华东集团", children: [{ id: "a1", name: "华东一厂" }] },
  { id: "c", name: "独立客户" },
];

const COLUMNS: ColumnsType<Row> = [
  { title: "客户", dataIndex: "name", key: "name" },
  {
    title: "操作",
    key: "ops",
    render: (_v, row) => (
      <button type="button" data-test-id={`btn-${row.id}`}>
        详情
      </button>
    ),
  },
];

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
afterEach(async () => {
  await view?.unmount();
  view = null;
  window.getSelection()?.removeAllRanges();
});

const rowOf = (key: string) => view!.host.querySelector<HTMLElement>(`tr[data-row-key='${key}']`);
const cardOf = (key: string) => view!.host.querySelector<HTMLElement>(`[data-test-id='t-cards-card'][data-row-key='${key}']`);

type TableKind = "DataTable" | "ClientTable" | "DataTableShell" | "DensityTable";

async function mountDesktop(kind: TableKind, opts: { expandable?: TableExpandable<Row>; onRow?: (row: Row) => Record<string, unknown>; onRowActivate?: () => void; rowHref?: (row: Row) => string } = {}) {
  if (kind === "DataTable") {
    view = await mount(
      <DataTable<Row>
        testId="t"
        rowKey="id"
        mobile="table"
        columns={COLUMNS}
        page={{ items: TREE_ROWS, page: 1, pageSize: 20, total: 2 }}
        query={stubQuery()}
        expandable={opts.expandable}
        onRow={opts.onRow}
        onRowActivate={opts.onRowActivate}
        rowHref={opts.rowHref}
      />,
    );
    return;
  }
  if (kind === "ClientTable") {
    view = await mount(
      <ClientTable<Row>
        testId="t"
        rowKey="id"
        mobile="table"
        columns={COLUMNS}
        rows={TREE_ROWS}
        pagination={false}
        expandable={opts.expandable}
        onRow={opts.onRow}
        onRowActivate={opts.onRowActivate}
        rowHref={opts.rowHref}
      />,
    );
    return;
  }
  if (kind === "DataTableShell") {
    view = await mount(
      <DataTableShell<Row>
        testId="t"
        rowKey="id"
        columns={COLUMNS}
        dataSource={TREE_ROWS}
        expandable={opts.expandable}
        onRow={opts.onRow}
        onRowActivate={opts.onRowActivate}
        rowHref={opts.rowHref}
      />,
    );
    return;
  }
  view = await mount(
    <DensityTable<Row>
      testId="t"
      rowKey="id"
      columns={COLUMNS}
      dataSource={TREE_ROWS}
      pagination={false}
      expandable={opts.expandable}
      onRow={opts.onRow}
    />,
  );
}

describe("缺省整行点击展开:全部四个桌面表格家族", () => {
  it.each<TableKind>(["DataTable", "ClientTable", "DataTableShell", "DensityTable"])(
    "%s:纯 children 树(不传 expandable)点父行即展开 / 收起,叶子行无手形指针",
    async (kind) => {
      await mountDesktop(kind);
      expect(rowOf("a")!.className).toContain("cursor-pointer");
      expect(rowOf("c")!.className).not.toContain("cursor-pointer");
      expect(rowOf("a1")).toBeNull();
      await click(rowOf("a")!.querySelector("td")!);
      expect(rowOf("a1")).not.toBeNull();
      // 点行内按钮不误收起。
      await click(view!.host.querySelector<HTMLElement>("[data-test-id='btn-a']")!);
      expect(rowOf("a1")).not.toBeNull();
      // 再点父行收起。
      await click(rowOf("a")!.querySelector("td")!);
      expect(rowOf("a1")).toBeNull();
    },
  );

  it.each<TableKind>(["DataTable", "ClientTable", "DataTableShell", "DensityTable"])(
    "%s:toggleOnRowClick={false} 显式关闭",
    async (kind) => {
      const onExpand = vi.fn();
      await mountDesktop(kind, { expandable: { onExpand, toggleOnRowClick: false } });
      expect(rowOf("a")!.className).not.toContain("cursor-pointer");
      await click(rowOf("a")!.querySelector("td")!);
      expect(onExpand).not.toHaveBeenCalled();
      expect(rowOf("a1")).toBeNull();
    },
  );
});

describe("缺省整行点击展开:TableCards(手机卡片)", () => {
  it("纯 children 树(不传 expandable)点父卡即展开 / 收起;叶子卡无手形指针;toggleOnRowClick={false} 关闭", async () => {
    view = await mount(<TableCards<Row> testId="t" rowKey="id" columns={COLUMNS} rows={TREE_ROWS} />);
    expect(cardOf("a")!.className).toContain("cursor-pointer");
    expect(cardOf("c")!.className).not.toContain("cursor-pointer");
    expect(cardOf("a1")).toBeNull();
    await click(cardOf("a")!);
    expect(cardOf("a1")).not.toBeNull();
    expect(cardOf("a")!.querySelector("[data-part='expand-toggle']")!.getAttribute("aria-expanded")).toBe("true");
    await click(cardOf("a")!);
    expect(cardOf("a")!.querySelector("[data-part='expand-toggle']")!.getAttribute("aria-expanded")).toBe("false");
    expect(view.host.querySelector("[data-part='card-children']")).toBeNull();

    await view.unmount();
    view = await mount(
      <TableCards<Row> testId="t" rowKey="id" columns={COLUMNS} rows={TREE_ROWS} expandable={{ toggleOnRowClick: false }} />,
    );
    expect(cardOf("a")!.className).not.toContain("cursor-pointer");
    await click(cardOf("a")!);
    expect(cardOf("a1")).toBeNull();
  });

  it("有 onRowActivate / rowHref / 宿主 onRow.onClick 时卡片不抢点;显式 toggleOnRowClick={true} 仍优先", async () => {
    const activate = vi.fn();
    view = await mount(<TableCards<Row> testId="t" rowKey="id" columns={COLUMNS} rows={TREE_ROWS} onRowActivate={activate} />);
    await click(cardOf("a")!);
    expect(activate).toHaveBeenCalledTimes(1);
    expect(cardOf("a1")).toBeNull();

    await view.unmount();
    const hostClick = vi.fn();
    view = await mount(
      <TableCards<Row> testId="t" rowKey="id" columns={COLUMNS} rows={TREE_ROWS} onRow={() => ({ onClick: hostClick })} />,
    );
    expect(cardOf("a")!.className).not.toContain("cursor-pointer");
    await click(cardOf("a")!);
    expect(hostClick).toHaveBeenCalledTimes(1);
    expect(cardOf("a1")).toBeNull();

    await view.unmount();
    view = await mount(
      <TableCards<Row>
        testId="t"
        rowKey="id"
        columns={COLUMNS}
        rows={TREE_ROWS}
        onRow={() => ({ onClick: hostClick })}
        expandable={{ toggleOnRowClick: true }}
      />,
    );
    await click(cardOf("a")!);
    expect(cardOf("a1")).not.toBeNull();
  });
});

describe("行动作让位与嵌套表格豁免", () => {
  it("onRowActivate / rowHref / 宿主 onRow.onClick 存在时不默认切换;非点击 onRow(如 onMouseEnter)仍默认切换", async () => {
    const activate = vi.fn();
    await mountDesktop("ClientTable", { onRowActivate: activate });
    await click(rowOf("a")!.querySelector("td")!);
    expect(activate).toHaveBeenCalledTimes(1);
    expect(rowOf("a1")).toBeNull();

    await view!.unmount();
    await mountDesktop("DataTable", { rowHref: (row) => `/items/${row.id}` });
    expect(rowOf("a")!.getAttribute("data-activatable")).toBe("true");
    await click(rowOf("a")!.querySelector("td")!);
    expect(rowOf("a1")).toBeNull();

    await view!.unmount();
    const hostClick = vi.fn();
    await mountDesktop("DensityTable", { onRow: () => ({ onClick: hostClick }) });
    expect(rowOf("a")!.className).not.toContain("cursor-pointer");
    await click(rowOf("a")!.querySelector("td")!);
    expect(hostClick).toHaveBeenCalledTimes(1);
    expect(rowOf("a1")).toBeNull();

    await view!.unmount();
    const onMouseEnter = vi.fn();
    await mountDesktop("ClientTable", { onRow: () => ({ onMouseEnter }) });
    expect(rowOf("a")!.className).toContain("cursor-pointer");
    await click(rowOf("a")!.querySelector("td")!);
    expect(rowOf("a1")).not.toBeNull();
  });

  it("点击单元格内嵌套表格不会误触外层行的展开切换", async () => {
    const nestedCols: ColumnsType<Row> = [
      {
        title: "内容",
        key: "nested",
        render: (_v, row) => (
          <div>
            <span data-test-id={`outer-${row.id}`}>{row.name}</span>
            <table>
              <tbody>
                <tr data-row-key={`inner-${row.id}`}>
                  <td data-test-id={`inner-cell-${row.id}`}>嵌套单元格</td>
                </tr>
              </tbody>
            </table>
          </div>
        ),
      },
    ];
    view = await mount(
      <DensityTable<Row>
        testId="t"
        rowKey="id"
        columns={nestedCols}
        dataSource={TREE_ROWS}
        pagination={false}
      />,
    );
    await click(view.host.querySelector<HTMLElement>("[data-test-id='inner-cell-a']")!);
    expect(rowOf("a1")).toBeNull();
    await click(view.host.querySelector<HTMLElement>("[data-test-id='outer-a']")!);
    expect(rowOf("a1")).not.toBeNull();
  });
});
