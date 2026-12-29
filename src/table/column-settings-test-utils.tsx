/**
 * `column-settings*.behavior.test.tsx` 共用的桩:两行 ClientTable、列状态、打开列设置、指针 / 键盘拖宽。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, vi } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable, type ClientTableBaseProps } from "./client-table";
import type { ColumnState } from "./column-state";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface Row {
  id: string;
  name: string;
  owner: string;
  amount: number;
}

export const ROWS: Row[] = [
  { id: "a", name: "Registry", owner: "王小明", amount: 1200 },
  { id: "b", name: "Portal", owner: "张三", amount: 35 },
];

export const COLUMNS: MobileColumn<Row>[] = [
  { title: "名称", dataIndex: "name", key: "name", width: 160, resizable: true },
  { title: "负责人", dataIndex: "owner", key: "owner", width: 120 },
  { title: "金额", dataIndex: "amount", key: "amount", kind: "money", width: 128, resizable: true },
  { title: "操作", key: "actions", kind: "actions", fixed: "right", width: 88, render: () => "…" },
];

export const ALL_WIDTHS: ColumnState = { order: [], hidden: [], widths: { name: 100, owner: 100, amount: 128, actions: 88 } };

export let view: MountedView | null = null;

/** 每个用例清 localStorage,卸掉 `render` 挂上的表。测试文件顶层调用一次。 */
export function installColumnSettingsHooks(): void {
  beforeEach(() => localStorage.clear());
  afterEach(async () => {
    await view?.unmount();
    view = null;
  });
}

/** 列设置按钮是按需分包:先把模块备好,挂载后再等占位被真按钮换掉(同一轮 act 内落地)。 */
export async function render(node: ReactNode, compact = false): Promise<HTMLElement> {
  await import("./column-settings-handoff");
  view = await mount(<CompactLayoutProvider compact={compact}>{node}</CompactLayoutProvider>);
  await settle(0);
  return view.host;
}

export function table(extra: Partial<ClientTableBaseProps<Row>> = {}): ReactNode {
  return <ClientTable<Row> testId="t" rowKey="id" columns={COLUMNS} rows={ROWS} pagination={false} locale="zh-CN" {...extra} />;
}

export function headers(host: ParentNode): string[] {
  return Array.from(host.querySelectorAll("thead th")).map((th) => th.textContent?.trim() ?? "").filter(Boolean);
}

export async function openSettings(host: HTMLElement): Promise<HTMLElement> {
  await click(byTestId(host, "t-column-settings"));
  return byTestId(document.body, "t-column-settings-panel");
}

export async function pointer(element: Element, type: string, clientX: number): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new PointerEvent(type, { button: 0, clientX, pointerId: 1, bubbles: true }));
  });
}

/** 等一帧(拖动中的宽度每帧最多写一次)。 */
export async function frame(): Promise<void> {
  await act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

/** 表头单元格画得比存下的宽(rc-table `min-width: 100%` 把余量摊给每列时的样子);其它元素 0。 */
export function stubHeaderWidth(width: number) {
  return vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const w = this.tagName === "TH" ? width : 0;
    return { width: w, height: 0, top: 0, left: 0, right: w, bottom: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
}

export function firstCol(host: ParentNode): HTMLElement {
  return host.querySelector("table colgroup")?.children[0] as HTMLElement;
}

export async function key(element: Element, name: string, shiftKey = false): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: name, shiftKey, bubbles: true }));
  });
}

export function stubQuery(): TableQuery {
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
