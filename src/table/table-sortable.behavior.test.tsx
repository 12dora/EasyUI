// @vitest-environment happy-dom
/**
 * 用户风险:可排序表(知识点树、流程步骤)拖不动、拖错组、键盘用户无法排序、读屏不知道拿起 / 放下了没有;
 * 或者开了排序后整行跳转、宿主自定义行组件、测宽行静默化被破坏。
 */
import type { HTMLAttributes } from "react";
import { describe, expect, it } from "vitest";

import { byTestId, click } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { EasyRouterProvider } from "../router";
import { DataTable } from "./data-table";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";
import { SORT_COLUMN_KEY } from "./table-sortable";
import { reorderKeys } from "./table-sortable-model";
import {
  COLUMNS,
  ROWS,
  fire,
  handleOf,
  installSortableHooks,
  key,
  layoutRows,
  liveText,
  navigate,
  pointer,
  render,
  reorder,
  rowOf,
  table,
  view,
  type Row,
} from "./table-sortable-test-utils";

installSortableHooks();

describe("sortable — pointer", () => {
  it("越过 4px 才拿起,落点跟随指针,抬起时回调 onReorder", async () => {
    const host = await render(table());
    layoutRows(host);
    const handle = handleOf(host, "a");
    await fire(handle, pointer("pointerdown", 20));
    await fire(handle, pointer("pointermove", 22));
    expect(rowOf(host, "a").getAttribute("data-sort-state")).toBeNull();
    await fire(handle, pointer("pointermove", 100));
    expect(rowOf(host, "a").getAttribute("data-sort-state")).toBe("dragging");
    expect(rowOf(host, "c").getAttribute("data-sort-state")).toBe("after");
    await fire(handle, pointer("pointerup", 100));
    expect(reorder).toHaveBeenCalledWith("a", "c", "after");
    expect(rowOf(host, "c").getAttribute("data-sort-state")).toBeNull();
    expect(liveText(host)).toBe("已放到第 3 位");
  });

  it("单击拖柄(没越过激活距离)不排序;pointercancel 取消", async () => {
    const host = await render(table());
    layoutRows(host);
    const handle = handleOf(host, "b");
    await fire(handle, pointer("pointerdown", 60));
    await fire(handle, pointer("pointerup", 61));
    await fire(handle, pointer("pointerdown", 60));
    await fire(handle, pointer("pointermove", 10));
    await fire(handle, pointer("pointercancel", 10));
    expect(reorder).not.toHaveBeenCalled();
    expect(liveText(host)).toBe("已取消排序");
  });
});

describe("sortable — keyboard", () => {
  it("空格拿起 → ↑ 移动 → 回车放下,每一步都有播报", async () => {
    const host = await render(table());
    const handle = handleOf(host, "b");
    expect(handle.getAttribute("aria-roledescription")).toBe("排序手柄");
    expect(handle.getAttribute("aria-label")).toBe("拖动排序");
    await key(handle, " ");
    expect(handle.getAttribute("aria-pressed")).toBe("true");
    expect(liveText(host)).toBe("已拿起，当前第 2 位。方向键移动，空格放下，Esc 取消。");
    await key(handle, "ArrowUp");
    expect(liveText(host)).toBe("已移到第 1 位");
    expect(rowOf(host, "a").getAttribute("data-sort-state")).toBe("before");
    await key(handle, "Enter");
    expect(reorder).toHaveBeenCalledWith("b", "a", "before");
    expect(handle.getAttribute("aria-pressed")).toBe("false");
    expect(liveText(host)).toBe("已放到第 1 位");
  });

  it("Esc 取消:不回调,落点标记清掉", async () => {
    const host = await render(table());
    const handle = handleOf(host, "a");
    await key(handle, "Enter");
    await key(handle, "ArrowDown");
    expect(rowOf(host, "b").getAttribute("data-sort-state")).toBe("after");
    await key(handle, "Escape");
    expect(reorder).not.toHaveBeenCalled();
    expect(rowOf(host, "b").getAttribute("data-sort-state")).toBeNull();
    expect(liveText(host)).toBe("已取消排序");
  });

  it("文案跟随 locale / labels 覆盖", async () => {
    const host = await render(table({ locale: "en", labels: { dragMoved: "Now #{n} of {total}" } }));
    const handle = handleOf(host, "a");
    expect(handle.getAttribute("aria-label")).toBe("Drag to reorder");
    await key(handle, " ");
    await key(handle, "ArrowDown");
    expect(liveText(host)).toBe("Now #2 of 3");
  });
});

describe("sortable — constrain", () => {
  it("constrain 拒绝的行不是落点:键盘停在组内最后一位", async () => {
    const constrain = (from: string, to: string) => ROWS.find((r) => r.id === from)?.group === ROWS.find((r) => r.id === to)?.group;
    const host = await render(table({ sortable: { onReorder: reorder, constrain } }));
    const handle = handleOf(host, "a");
    await key(handle, " ");
    await key(handle, "ArrowDown");
    await key(handle, "ArrowDown");
    expect(rowOf(host, "c").getAttribute("data-sort-state")).toBeNull();
    await key(handle, " ");
    expect(reorder).toHaveBeenCalledWith("a", "b", "after");
    expect(liveText(host)).toBe("已放到第 2 位");
  });

  it("树形 + constrain:只在兄弟间移动;展开箭头仍在名称列,不落进拖柄列", async () => {
    const tree: Row[] = [
      { id: "p1", name: "父一", children: [{ id: "c1", name: "子一" }, { id: "c2", name: "子二" }] },
      { id: "p2", name: "父二" },
    ];
    const parentOf = new Map([["c1", "p1"], ["c2", "p1"]]);
    const constrain = (from: string, to: string) => parentOf.get(from) === parentOf.get(to);
    const host = await render(table({ sortable: { onReorder: reorder, constrain }, expandable: { defaultExpandAllRows: true } }, tree));
    const cells = rowOf(host, "p1").querySelectorAll("td");
    expect(cells[0]?.querySelector("[data-part='sort-handle']")).not.toBeNull();
    expect(cells[0]?.querySelector("[data-part='expand-toggle']")).toBeNull();
    expect(cells[1]?.querySelector("[data-part='expand-toggle']")).not.toBeNull();
    const handle = handleOf(host, "p1");
    await key(handle, " ");
    await key(handle, "ArrowDown");
    expect(rowOf(host, "c1").getAttribute("data-sort-state")).toBeNull();
    expect(rowOf(host, "p2").getAttribute("data-sort-state")).toBe("after");
    await key(handle, "Enter");
    expect(reorder).toHaveBeenCalledWith("p1", "p2", "after");
  });
});

describe("sortable — table plumbing", () => {
  it("测宽行没有拖柄,也不算落点", async () => {
    const host = await render(table());
    const measure = host.querySelector("tbody > tr[aria-hidden='true']");
    expect(measure).not.toBeNull();
    expect(measure?.querySelector("[data-part='sort-handle']")).toBeNull();
    const handle = handleOf(host, "a");
    await key(handle, " ");
    await key(handle, "ArrowUp");
    expect(liveText(host)).toBe("已移到第 1 位");
  });

  it("宿主 components.body.row 保留在内层,拖拽状态照样落到行上", async () => {
    function HostRow(props: HTMLAttributes<HTMLTableRowElement>) {
      return <tr {...props} data-host="yes" />;
    }
    const host = await render(table({ antdProps: { components: { body: { row: HostRow } } } }));
    expect(rowOf(host, "a").getAttribute("data-host")).toBe("yes");
    await key(handleOf(host, "a"), " ");
    expect(rowOf(host, "a").getAttribute("data-sort-state")).toBe("dragging");
    expect(host.querySelector(`th[data-part='sort-column'], td[data-part='sort-column']`)).not.toBeNull();
  });

  it("行上回车照常跳转;拖柄上回车只拿起,不跳转", async () => {
    const host = await render(table({ rowHref: (row) => `/rows/${row.id}` }));
    await key(rowOf(host, "a"), "Enter");
    expect(navigate).toHaveBeenCalledWith("/rows/a");
    navigate.mockClear();
    await key(handleOf(host, "b"), "Enter");
    expect(navigate).not.toHaveBeenCalled();
    expect(handleOf(host, "b").getAttribute("aria-pressed")).toBe("true");
  });

  it("拖柄列是最前一列,key = SORT_COLUMN_KEY 的 40px 列", async () => {
    const host = await render(table());
    const first = rowOf(host, "a").querySelector("td");
    expect(first?.getAttribute("data-part")).toBe("sort-column");
    expect(SORT_COLUMN_KEY).toBe("__eui_sort__");
  });
});

describe("sortable — robustness", () => {
  it("拖到一半拖柄卸载(切到紧凑版式):拖拽作废,行上不留拖动状态", async () => {
    const host = await render(table({ mobile: "table" }));
    layoutRows(host);
    const handle = handleOf(host, "a");
    await fire(handle, pointer("pointerdown", 20));
    await fire(handle, pointer("pointermove", 100));
    expect(rowOf(host, "a").getAttribute("data-sort-state")).toBe("dragging");
    await view?.rerender(
      <EasyRouterProvider router={{ navigate }}>
        <CompactLayoutProvider compact>{table({ mobile: "table" })}</CompactLayoutProvider>
      </EasyRouterProvider>,
    );
    expect(rowOf(host, "a").getAttribute("data-sort-state")).toBeNull();
    expect(liveText(host)).toBe("已取消排序");
    expect(reorder).not.toHaveBeenCalled();
  });

  it("lostpointercapture 取消进行中的拖拽", async () => {
    const host = await render(table());
    layoutRows(host);
    const handle = handleOf(host, "a");
    await fire(handle, pointer("pointerdown", 20));
    await fire(handle, pointer("pointermove", 100));
    await fire(handle, pointer("lostpointercapture", 100));
    expect(rowOf(host, "a").getAttribute("data-sort-state")).toBeNull();
    expect(reorder).not.toHaveBeenCalled();
  });

  it("没给 expandable 的隐式树形数据:展开箭头也不落进拖柄列", async () => {
    const tree: Row[] = [{ id: "p1", name: "父一", children: [{ id: "c1", name: "子一" }] }, { id: "p2", name: "父二" }];
    const host = await render(table({}, tree));
    const cells = rowOf(host, "p1").querySelectorAll("td");
    expect(cells[0]?.querySelector("[data-part='sort-handle']")).not.toBeNull();
    expect(cells[0]?.querySelector(".ant-table-row-expand-icon, [data-part='expand-toggle']")).toBeNull();
    expect(cells[1]?.querySelector(".ant-table-row-expand-icon, [data-part='expand-toggle']")).not.toBeNull();
  });

  it("退场中的行(inert / aria-hidden)不算落点", async () => {
    const host = await render(table());
    rowOf(host, "b").setAttribute("inert", "");
    const handle = handleOf(host, "a");
    await key(handle, " ");
    await key(handle, "ArrowDown");
    expect(rowOf(host, "c").getAttribute("data-sort-state")).toBe("after");
    await key(handle, "Enter");
    expect(reorder).toHaveBeenCalledWith("a", "c", "after");
  });

  it("键盘放下后行被重新插入、焦点掉到 body:表格提交后还给拖柄", async () => {
    const host = await render(table());
    const handle = handleOf(host, "a");
    handle.focus();
    await key(handle, " ");
    await key(handle, "ArrowDown");
    await key(handle, "Enter");
    expect(reorder).toHaveBeenCalledWith("a", "b", "after");
    handle.blur();
    expect(document.activeElement).not.toBe(handle);
    await view?.rerender(
      <EasyRouterProvider router={{ navigate }}>
        <CompactLayoutProvider compact={false}>{table({}, [ROWS[1] as Row, ROWS[0] as Row, ROWS[2] as Row])}</CompactLayoutProvider>
      </EasyRouterProvider>,
    );
    expect(document.activeElement).toBe(handleOf(host, "a"));
  });

  it("下移按钮把行移到末位后:焦点还给同一行仍可用的上移按钮", async () => {
    const host = await render(table(), true);
    const down = byTestId(host, "t-sort-down-b");
    down.focus();
    await click(down);
    expect(reorder).toHaveBeenCalledWith("b", "c", "after");
    down.blur();
    await view?.rerender(
      <EasyRouterProvider router={{ navigate }}>
        <CompactLayoutProvider compact>{table({}, [ROWS[0] as Row, ROWS[2] as Row, ROWS[1] as Row])}</CompactLayoutProvider>
      </EasyRouterProvider>,
    );
    expect(document.activeElement).toBe(byTestId(host, "t-sort-up-b"));
  });
});

describe("sortable — compact", () => {
  it("卡片:上移 / 下移按钮,组内首尾禁用对应方向", async () => {
    const host = await render(table(), true);
    expect(host.querySelector("[data-part='sort-handle']")).toBeNull();
    expect(byTestId(host, "t-sort-up-a").hasAttribute("disabled")).toBe(true);
    expect(byTestId(host, "t-sort-down-c").hasAttribute("disabled")).toBe(true);
    await click(byTestId(host, "t-sort-down-a"));
    expect(reorder).toHaveBeenCalledWith("a", "b", "after");
    await click(byTestId(host, "t-sort-up-c"));
    expect(reorder).toHaveBeenLastCalledWith("c", "b", "before");
    expect(liveText(host)).toBe("已移到第 2 位");
  });

  it("紧凑版式下的表格(mobile=\"table\")同样换成上移 / 下移", async () => {
    const host = await render(table({ mobile: "table" }), true);
    expect(rowOf(host, "b").tagName).toBe("TR");
    await click(byTestId(host, "t-sort-up-b"));
    expect(reorder).toHaveBeenCalledWith("b", "a", "before");
  });
});

describe("sortable — DataTable", () => {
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

  it("query 上有排序时自动停用", async () => {
    const query = stubQuery();
    const sorted: TableQuery = { ...query, query: { ...query.query, sort: { key: "name", order: "asc" } } };
    const host = await render(
      <DataTable<Row> testId="t" rowKey="id" columns={COLUMNS} query={sorted} page={{ items: ROWS, page: 1, pageSize: 20, total: 3 }} sortable={{ onReorder: reorder }} />,
    );
    expect(handleOf(host, "a").getAttribute("aria-disabled")).toBe("true");
  });

  it("当前页内键盘排序", async () => {
    const host = await render(
      <DataTable<Row>
        testId="t"
        rowKey="id"
        columns={COLUMNS}
        query={stubQuery()}
        page={{ items: ROWS, page: 1, pageSize: 20, total: 3 }}
        sortable={{ onReorder: reorder }}
      />,
    );
    const handle = handleOf(host, "c");
    await key(handle, " ");
    await key(handle, "ArrowUp");
    await key(handle, "ArrowUp");
    await key(handle, " ");
    expect(reorder).toHaveBeenCalledWith("c", "a", "before");
  });
});

describe("reorderKeys", () => {
  it("与 arrayMove 同义", () => {
    expect(reorderKeys(["a", "b", "c"], "a", "c")).toEqual(["b", "c", "a"]);
    expect(reorderKeys(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
    expect(reorderKeys(["a", "b"], "a", "z")).toEqual(["a", "b"]);
  });
});
