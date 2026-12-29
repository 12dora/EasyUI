/**
 * `table-sortable*.behavior.test.tsx` 共用的桩与操作:一张三行 `ClientTable`、拖柄 / 读屏查询、键盘与指针事件。
 */
import type { ColumnsType } from "antd/es/table";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { EasyRouterProvider } from "../router";
import { ClientTable, type ClientTableBaseProps } from "./client-table";
import type { TableSortable } from "./table-sortable";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface Row {
  id: string;
  name: string;
  group?: string;
  children?: Row[];
}

export const ROWS: Row[] = [
  { id: "a", name: "甲", group: "x" },
  { id: "b", name: "乙", group: "x" },
  { id: "c", name: "丙", group: "y" },
];

export const COLUMNS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name" }];

export let view: MountedView | null = null;
export let reorder = vi.fn();
export let navigate = vi.fn();

/** 每个用例前换新的 `reorder` / `navigate` 桩,用例后卸载 `render` 挂上的表。测试文件顶层调用一次。 */
export function installSortableHooks(): void {
  beforeEach(() => {
    reorder = vi.fn();
    navigate = vi.fn();
  });
  afterEach(async () => {
    await view?.unmount();
    view = null;
  });
}

export type Extra = Partial<Omit<ClientTableBaseProps<Row>, "sortable">> & { sortable?: Partial<TableSortable> };

export function table(extra: Extra = {}, rows: readonly Row[] = ROWS): ReactNode {
  const { sortable, ...rest } = extra;
  return (
    <ClientTable<Row>
      testId="t"
      rowKey="id"
      columns={COLUMNS}
      rows={rows}
      pagination={false}
      locale="zh-CN"
      sortable={{ onReorder: reorder, ...sortable }}
      {...rest}
    />
  );
}

export async function render(node: ReactNode, compact = false): Promise<HTMLElement> {
  view = await mount(
    <EasyRouterProvider router={{ navigate }}>
      <CompactLayoutProvider compact={compact}>{node}</CompactLayoutProvider>
    </EasyRouterProvider>,
  );
  return view.host;
}

export function rowOf(host: ParentNode, key: string): HTMLElement {
  const row = host.querySelector<HTMLElement>(`tr[data-row-key='${key}'], li[data-row-key='${key}']`);
  if (!row) throw new Error(`Missing row ${key}`);
  return row;
}

export const handleOf = (host: HTMLElement, key: string) => byTestId(host, `t-sort-handle-${key}`);
/** 读屏描述:`aria-describedby` 指向的节点文本。 */
export function reasonOf(element: HTMLElement): string | undefined {
  const id = element.getAttribute("aria-describedby");
  return id ? document.getElementById(id)?.textContent ?? undefined : undefined;
}
export const liveText = (host: HTMLElement) => byTestId(host, "t-sort-live").textContent?.trim();

export async function fire(element: Element, event: Event): Promise<void> {
  await act(async () => {
    element.dispatchEvent(event);
  });
}

export const key = (element: Element, value: string) => fire(element, new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));

export function pointer(type: string, clientY: number): Event {
  const Ctor = typeof PointerEvent === "function" ? PointerEvent : MouseEvent;
  return new Ctor(type, { bubbles: true, cancelable: true, button: 0, clientY, pointerId: 1 } as PointerEventInit);
}

/** happy-dom 不排版:每行给一个 40px 高的矩形(第 i 行 = [40i, 40i + 40])。 */
export function layoutRows(host: HTMLElement): void {
  host.querySelectorAll<HTMLElement>("tbody > tr[data-row-key]").forEach((row, index) => {
    const top = index * 40;
    Object.defineProperty(row, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ top, bottom: top + 40, left: 0, right: 100, width: 100, height: 40, x: 0, y: top, toJSON: () => ({}) }),
    });
  });
}
