// @vitest-environment happy-dom
/**
 * User risk: 全应用列缺省(`TableColumnDefaultsProvider`)。挂了 Provider 后每张表都能拖列宽、列状态跟着账号走(宿主存储);
 * 没挂时与以前完全一样;几何要对齐的表能整表关掉;受控 `columnState` 仍压过存储;写入只在提交时一次。
 */
import { act, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { byTestId, click } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { withResizableDefault } from "./column-resize";
import { ROWS, COLUMNS, frame, headers, installColumnSettingsHooks, key, openSettings, pointer, render, stubHeaderWidth, table, view, type Row } from "./column-settings-test-utils";
import { EMPTY_COLUMN_STATE, columnStateStorageKey, withColumnWidth, withForeignEntries, withoutColumnWidth, type ColumnState } from "./column-state";
import { DensityTable } from "./density-table";
import { TableColumnDefaultsProvider, columnStoreKeyOf, type ColumnStateStore, type TableColumnDefaults } from "./table-column-defaults";
import type { MobileColumn } from "./table-columns";

installColumnSettingsHooks();

/** 内存存储:宿主缓存的样子(读同步、写同步更新缓存、可通知)。 */
function memoryStore(initial: Record<string, ColumnState> = {}, notifyOnWrite = false) {
  const data = new Map(Object.entries(initial));
  const listeners = new Set<() => void>();
  const store = {
    read: vi.fn((key: string) => data.get(key)),
    write: vi.fn((key: string, state: ColumnState) => {
      if (state.order.length === 0 && state.hidden.length === 0 && Object.keys(state.widths).length === 0) data.delete(key);
      else data.set(key, state);
      if (notifyOnWrite) listeners.forEach((listener) => listener());
    }),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } satisfies ColumnStateStore;
  /** 宿主缓存在别处被改(如预加载完成):改缓存并通知。 */
  const preload = async (key: string, state: ColumnState) => {
    await act(async () => {
      data.set(key, state);
      listeners.forEach((listener) => listener());
    });
  };
  return { store, data, preload, listeners };
}

function wrap(defaults: TableColumnDefaults, node: ReactNode): ReactNode {
  return <TableColumnDefaultsProvider {...defaults}>{node}</TableColumnDefaultsProvider>;
}

const PLAIN: MobileColumn<Row>[] = COLUMNS.map((column) => ({ ...column, resizable: undefined }));

function handleIds(host: ParentNode): string[] {
  return Array.from(host.querySelectorAll("[data-part='col-resize']")).map((handle) => handle.getAttribute("data-test-id") ?? "");
}

describe("TableColumnDefaultsProvider:拖柄", () => {
  it("没挂 Provider:只有列写了 resizable 的有拖柄(行为不变)", async () => {
    const host = await render(table({ columns: PLAIN }));
    expect(handleIds(host)).toEqual([]);
  });

  it("resizable:每个数据列都有拖柄;操作列、列写 resizable: false 的没有", async () => {
    const columns = PLAIN.map((column) => (column.key === "owner" ? { ...column, resizable: false } : column));
    const host = await render(wrap({ resizable: true }, table({ columns })));
    expect(handleIds(host)).toEqual(["t-col-resize-name", "t-col-resize-amount"]);
  });

  it("表格 resizableColumns={false} 整表没有拖柄(含列自己写了 resizable 的)", async () => {
    const host = await render(wrap({ resizable: true }, table({ resizableColumns: false })));
    expect(handleIds(host)).toEqual([]);
  });

  it("虚拟表不按缺省加拖柄,也不抛错", async () => {
    const host = await render(wrap({ resizable: true }, table({ columns: PLAIN, virtual: { height: 200 } })));
    expect(handleIds(host)).toEqual([]);
  });

  it("DensityTable:挂了 Provider 才有拖柄;没挂时列原样交给 antd", async () => {
    const density = <DensityTable<Row> testId="d" rowKey="id" columns={PLAIN} dataSource={ROWS} pagination={false} />;
    const plain = await render(density);
    expect(handleIds(plain)).toEqual([]);
    await view?.unmount();
    const host = await render(wrap({ resizable: true }, density));
    expect(handleIds(host)).toEqual(["d-col-resize-name", "d-col-resize-owner", "d-col-resize-amount"]);
    await key(byTestId(host, "d-col-resize-name"), "ArrowRight");
    expect(host.querySelector("table")?.style.tableLayout).toBe("fixed");
  });

  it("DensityTable resizableColumns={false} 且没有存下的状态:列原样交给 antd(不补表头最小宽度)", async () => {
    const narrow: MobileColumn<Row>[] = [{ title: "很长很长的负责人列标题", dataIndex: "owner", key: "owner", width: 40 }, { title: "名称", dataIndex: "name", key: "name" }];
    const density = (extra: object) => <DensityTable<Row> testId="d" rowKey="id" columns={narrow} dataSource={ROWS} pagination={false} {...extra} />;
    const plain = await render(density({}));
    const expected = plain.querySelector("table colgroup")?.innerHTML;
    await view?.unmount();
    const { store } = memoryStore();
    const host = await render(wrap({ resizable: true, store, scope: "app" }, density({ resizableColumns: false })));
    expect(host.querySelector("table colgroup")?.innerHTML).toBe(expected);
    expect(handleIds(host)).toEqual([]);
  });

  it("withResizableDefault:没有要改的列时原样返回;false 去掉全部", () => {
    const actionsOnly: MobileColumn<Row>[] = [COLUMNS[3] as MobileColumn<Row>];
    expect(withResizableDefault(actionsOnly, true)).toBe(actionsOnly);
    expect(withResizableDefault(PLAIN, false)).toBe(PLAIN);
    const off = withResizableDefault(COLUMNS, false) as MobileColumn<Row>[];
    expect(off.map((column) => column.resizable)).toEqual([false, undefined, false, undefined]);
  });
});

describe("TableColumnDefaultsProvider:存储", () => {
  it("自动键 `${scope}|${testId}`:挂载读一次;按键改宽写一次;不碰 localStorage", async () => {
    const { store } = memoryStore({ "app|t": { order: [], hidden: ["owner"], widths: {} } });
    const host = await render(wrap({ resizable: true, store, scope: "app" }, table({ columns: PLAIN })));
    expect(headers(host)).toEqual(["名称", "金额", "操作"]);
    expect(store.read).toHaveBeenCalledWith("app|t");
    expect(store.write).not.toHaveBeenCalled();
    await key(byTestId(host, "t-col-resize-name"), "ArrowRight");
    expect(store.write).toHaveBeenCalledTimes(1);
    expect(store.write).toHaveBeenLastCalledWith("app|t", expect.objectContaining({ hidden: ["owner"], widths: expect.objectContaining({ name: 176 }) }));
    expect(localStorage.length).toBe(0);
  });

  it("columnStorageKey 原样交给存储;「恢复默认」写空状态(= 删除)", async () => {
    const { store, data } = memoryStore({ orders: { order: [], hidden: ["owner"], widths: { name: 200 } } });
    const host = await render(wrap({ store, scope: "app" }, table({ columnSettings: true, columnStorageKey: "orders" })));
    expect(headers(host)).toEqual(["名称", "金额", "操作"]);
    const panel = await openSettings(host);
    const reset = byTestId(panel, "t-column-settings-reset");
    expect(reset.textContent).toBe("恢复默认");
    await click(reset);
    expect(headers(host)).toEqual(["名称", "负责人", "金额", "操作"]);
    expect(store.write).toHaveBeenCalledTimes(1);
    expect(store.write).toHaveBeenLastCalledWith("orders", EMPTY_COLUMN_STATE);
    expect(data.has("orders")).toBe(false);
  });

  it("没有 scope 的 Provider:只有 resizable,列状态照旧存 localStorage(columnStorageKey)", async () => {
    const host = await render(wrap({ resizable: true }, table({ columns: PLAIN, columnStorageKey: "u1:list" })));
    await key(byTestId(host, "t-col-resize-owner"), "ArrowRight");
    expect(JSON.parse(localStorage.getItem(columnStateStorageKey("u1:list")) ?? "null")?.widths).toEqual(expect.objectContaining({ owner: expect.any(Number) }));
  });

  it("没有 testId 也没有 columnStorageKey:不读不写(只在会话内)", async () => {
    const { store } = memoryStore();
    const host = await render(wrap({ resizable: true, store, scope: "app" }, table({ columns: PLAIN, testId: undefined })));
    const handle = host.querySelector("[data-part='col-resize']") as HTMLElement;
    await key(handle, "ArrowRight");
    expect(store.read).not.toHaveBeenCalled();
    expect(store.write).not.toHaveBeenCalled();
    expect(host.querySelector("table")?.style.tableLayout).toBe("fixed");
  });

  it("受控 columnState 压过存储:不读不写,改动只交回 onColumnStateChange", async () => {
    const { store } = memoryStore({ "app|t": { order: [], hidden: ["owner"], widths: {} } });
    const onColumnStateChange = vi.fn();
    const host = await render(wrap({ resizable: true, store, scope: "app" }, table({ columns: PLAIN, columnState: EMPTY_COLUMN_STATE, onColumnStateChange })));
    expect(headers(host)).toEqual(["名称", "负责人", "金额", "操作"]);
    await key(byTestId(host, "t-col-resize-name"), "ArrowRight");
    expect(onColumnStateChange).toHaveBeenCalledTimes(1);
    expect(store.read).not.toHaveBeenCalled();
    expect(store.write).not.toHaveBeenCalled();
  });

  it("subscribe:预加载完成后挂着的表格重读;别的键不动", async () => {
    const { store, preload } = memoryStore();
    const host = await render(wrap({ resizable: true, store, scope: "app" }, table({ columns: PLAIN })));
    expect(headers(host)).toEqual(["名称", "负责人", "金额", "操作"]);
    await preload("app|t", { order: [], hidden: ["owner"], widths: {} });
    expect(headers(host)).toEqual(["名称", "金额", "操作"]);
    await preload("app|other", { order: [], hidden: ["amount"], widths: {} });
    expect(headers(host)).toEqual(["名称", "金额", "操作"]);
  });

  it("同时挂着的两张表共用一个键:A 改第 1 列、B 改第 2 列、A 再改第 3 列,三处都在", async () => {
    const { store } = memoryStore();
    const host = await render(
      wrap(
        { resizable: true, store },
        <>
          {table({ columns: PLAIN, testId: "a", columnStorageKey: "shared" })}
          {table({ columns: PLAIN, testId: "b", columnStorageKey: "shared" })}
        </>,
      ),
    );
    await key(byTestId(host, "a-col-resize-name"), "ArrowRight");
    await key(byTestId(host, "b-col-resize-owner"), "ArrowRight");
    await key(byTestId(host, "a-col-resize-amount"), "ArrowRight");
    const written = store.write.mock.lastCall?.[1] as ColumnState;
    expect(written.widths).toEqual(expect.objectContaining({ name: 176, owner: expect.any(Number), amount: expect.any(Number) }));
  });

  it("存储写入即通知:另一张表跟着显示", async () => {
    const { store } = memoryStore({}, true);
    const host = await render(
      wrap(
        { resizable: true, store },
        <>
          {table({ columns: PLAIN, testId: "a", columnStorageKey: "shared" })}
          {table({ columns: PLAIN, testId: "b", columnStorageKey: "shared" })}
        </>,
      ),
    );
    await key(byTestId(host, "a-col-resize-name"), "ArrowRight");
    expect(byTestId(host, "b-col-resize-name").getAttribute("aria-valuenow")).toBe("176");
    await key(byTestId(host, "b-col-resize-owner"), "ArrowRight");
    await key(byTestId(host, "a-col-resize-amount"), "ArrowRight");
    expect(Object.keys((store.write.mock.lastCall?.[1] as ColumnState).widths)).toEqual(expect.arrayContaining(["name", "owner", "amount"]));
  });

  it("卸载后取消订阅", async () => {
    const { store, listeners } = memoryStore();
    await render(wrap({ store, scope: "app" }, table({ columns: PLAIN })));
    expect(listeners.size).toBe(1);
    await view?.rerender(<CompactLayoutProvider compact={false}>{null}</CompactLayoutProvider>);
    expect(listeners.size).toBe(0);
  });
});

describe("双击拖柄恢复这一列的宽度", () => {
  it("去掉这一列的用户列宽,别的列宽保留;悬浮提示说明双击", async () => {
    const { store } = memoryStore({ "app|t": { order: [], hidden: [], widths: { name: 240, amount: 200 } } });
    const host = await render(wrap({ resizable: true, store, scope: "app" }, table({ columns: PLAIN })));
    const handle = byTestId(host, "t-col-resize-name");
    expect(handle.getAttribute("aria-valuenow")).toBe("240");
    expect(handle.getAttribute("title")).toBe("拖动调整列宽，双击恢复默认");
    await act(async () => {
      handle.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    expect(store.write).toHaveBeenCalledTimes(1);
    expect(store.write).toHaveBeenLastCalledWith("app|t", expect.objectContaining({ widths: { amount: 200 } }));
    expect(byTestId(host, "t-col-resize-name").getAttribute("aria-valuenow")).toBe("160");
  });

  it("没有用户列宽时双击不写", async () => {
    const onColumnStateChange = vi.fn();
    const host = await render(table({ onColumnStateChange }));
    await act(async () => {
      byTestId(host, "t-col-resize-name").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    expect(onColumnStateChange).not.toHaveBeenCalled();
  });

  it("拖过一次再双击:量到补进来的列宽一并清掉,回到自动布局", async () => {
    const { store } = memoryStore();
    const spy = stubHeaderWidth(150);
    const host = await render(wrap({ resizable: true, store, scope: "app" }, table({ columns: PLAIN })));
    await pointer(byTestId(host, "t-col-resize-name"), "pointerdown", 100);
    await pointer(byTestId(host, "t-col-resize-name"), "pointermove", 140);
    await frame();
    await pointer(byTestId(host, "t-col-resize-name"), "pointerup", 140);
    spy.mockRestore();
    const dragged = store.write.mock.lastCall?.[1] as ColumnState;
    expect(dragged.widths).toEqual({ name: 190, owner: 150, amount: 150, actions: 150 });
    expect(dragged.measured).toEqual(["owner", "amount", "actions"]);
    expect(host.querySelector("table")?.style.tableLayout).toBe("fixed");
    await act(async () => {
      byTestId(host, "t-col-resize-name").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    const reset = store.write.mock.lastCall?.[1] as ColumnState;
    expect(reset.widths).toEqual({});
    expect(reset.measured).toBeUndefined();
    expect(host.querySelector("table")?.style.tableLayout).not.toBe("fixed");
  });

  it("measured:用户改过的列移出;还剩用户列宽时双击只去掉这一列", () => {
    const first = withColumnWidth(EMPTY_COLUMN_STATE, "a", 200, { a: 100, b: 120, c: 130 });
    expect(first.measured).toEqual(["b", "c"]);
    const second = withColumnWidth(first, "b", 180);
    expect(second.measured).toEqual(["c"]);
    expect(withoutColumnWidth(second, "a")).toEqual({ order: [], hidden: [], widths: { b: 180, c: 130 }, measured: ["c"] });
    expect(withoutColumnWidth(withoutColumnWidth(second, "a"), "b")).toEqual(EMPTY_COLUMN_STATE);
  });

  it("withoutColumnWidth:没有这一列时原样返回", () => {
    const state: ColumnState = { order: [], hidden: [], widths: { a: 100 } };
    expect(withoutColumnWidth(state, "b")).toBe(state);
    expect(withoutColumnWidth(state, "a").widths).toEqual({});
  });
});

describe("共用一个键的多张表互不删除", () => {
  it("withForeignEntries:本表不认识的列的列宽 / 隐藏 / 顺序并回;重置只清本表的列", () => {
    const previous: ColumnState = { order: ["x", "name", "owner"], hidden: ["y"], widths: { x: 300, name: 120 }, measured: ["x"] };
    const next: ColumnState = { order: ["owner", "name", "amount"], hidden: [], widths: { name: 200 } };
    expect(withForeignEntries(next, previous, PLAIN)).toEqual({ order: ["x", "owner", "name", "amount"], hidden: ["y"], widths: { x: 300, name: 200 }, measured: ["x"] });
    expect(withForeignEntries(EMPTY_COLUMN_STATE, previous, PLAIN)).toEqual({ order: ["x"], hidden: ["y"], widths: { x: 300 }, measured: ["x"] });
    expect(withForeignEntries(next, { ...previous, order: [], hidden: [], widths: {} }, PLAIN)).toBe(next);
  });

  it("表格写回时保留另一张表的条目", async () => {
    const { store } = memoryStore({ shared: { order: ["other", "name"], hidden: ["other2"], widths: { other: 300 } } });
    const host = await render(wrap({ resizable: true, store }, table({ columns: PLAIN, columnStorageKey: "shared" })));
    await key(byTestId(host, "t-col-resize-name"), "ArrowRight");
    const written = store.write.mock.lastCall?.[1] as ColumnState;
    expect(written.widths).toEqual(expect.objectContaining({ other: 300, name: 176 }));
    expect(written.hidden).toEqual(["other2"]);
    expect(written.order[0]).toBe("other");
  });
});

describe("虚拟表不用存下的列宽", () => {
  it("自动虚拟的 ClientTable:列自己写了 resizable 也没有拖柄", async () => {
    const many: Row[] = Array.from({ length: 250 }, (_, index) => ({ id: `r${index}`, name: `N${index}`, owner: "张三", amount: index }));
    const host = await render(table({ rows: many }));
    expect(handleIds(host)).toEqual([]);
  });

  it("DensityTable 虚拟:没有拖柄、不切定宽布局,存下的列宽不改", async () => {
    const { store } = memoryStore({ "app|d": { order: [], hidden: [], widths: { name: 400 } } });
    const host = await render(wrap({ resizable: true, store, scope: "app" }, <DensityTable<Row> testId="d" rowKey="id" columns={PLAIN} dataSource={ROWS} pagination={false} virtual={{ height: 200 }} />));
    expect(handleIds(host)).toEqual([]);
    expect(host.querySelector("[data-part='table-root']")?.className).not.toContain("eui-table-sized");
    expect(store.write).not.toHaveBeenCalled();
  });
});

describe("columnStoreKeyOf", () => {
  it("columnStorageKey 优先;否则 scope + testId;缺一不存", () => {
    expect(columnStoreKeyOf("orders", "t", "app")).toBe("orders");
    expect(columnStoreKeyOf(undefined, "t", "app")).toBe("app|t");
    expect(columnStoreKeyOf(undefined, undefined, "app")).toBeNull();
    expect(columnStoreKeyOf(undefined, "t", undefined)).toBeNull();
  });
});
