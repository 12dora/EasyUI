/**
 * `search-suggest*.behavior.test.tsx` 共用的桩:客户(含集团与分厂,带上级 / 标题行 / 计数)、可计数的远程加载、
 * 表头漏斗的 antd props 与输入法 / 键盘事件。
 */
import type { ColumnType } from "antd/es/table";
import type { FilterDropdownProps } from "antd/es/table/interface";
import { act, type ReactNode } from "react";
import { vi, type Mock } from "vitest";

import type { EntityLoad } from "../antd/use-entity-search";
import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { SearchSuggest } from "./search-suggest";
import { searchColumn } from "./table-columns";
import { parseTableQuery, tableListParams, tableQueryOf, type TableQueryConfig, type TableQueryPatch } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface Row {
  id: string;
  name: string;
}

export interface Customer {
  id: string;
  name: string;
  pinyin?: string;
  group?: string;
  parent?: string;
  header?: boolean;
  count?: number;
}

export const DEBOUNCE = 20;
export const COLUMN: ColumnType<Row> = { title: "客户", dataIndex: "name" };
const CONFIG: TableQueryConfig = { keys: ["q", "customer_id"] };

/** 集团 g1(标题行,两个分厂 b1 / b2)、独立客户 c2;c9 只能经 resolveLabels 取回(模拟刷新后 URL 里的 id)。 */
export const G1: Customer = { id: "g1", name: "示例集团", pinyin: "shilijituan", group: "示例集团", header: true, count: 1250 };
export const B1: Customer = { id: "b1", name: "示例集团一分厂", pinyin: "shilijituanyifenchang", group: "示例集团", parent: "g1", count: 1000 };
export const B2: Customer = { id: "b2", name: "示例集团二分厂", pinyin: "shilijituanerfenchang", group: "示例集团", parent: "g1", count: 250 };
export const CUSTOMER_2: Customer = { id: "c2", name: "示例精工", pinyin: "shilijinggong", count: 7 };
export const CUSTOMER_9: Customer = { id: "c9", name: "远方贸易" };
const SEARCHABLE = [G1, B1, B2, CUSTOMER_2];

type ResolveCustomers = (ids: readonly string[], signal: AbortSignal) => Promise<readonly Customer[]>;

export interface Fixture {
  load: Mock<EntityLoad<Customer>>;
  resolveLabels: Mock<ResolveCustomers>;
  patches: TableQueryPatch[];
  suggestOf(raw: string, extra?: Partial<SearchSuggest<Customer>>): SearchSuggest<Customer>;
  columnOf(raw: string, extra?: Partial<SearchSuggest<Customer>>): ColumnType<Row>;
  /** 只带建议、不带关键词参数的列(列表的 `q` 在别处)。 */
  suggestOnlyColumnOf(raw: string, extra?: Partial<SearchSuggest<Customer>>): ColumnType<Row>;
}

/** 多选 + 层级 + 计数(宿主按服务端的 parent_id / header / count 给)。 */
export const MULTI: Partial<SearchSuggest<Customer>> = {
  multiple: true,
  parentOf: (c) => c.parent ?? null,
  isHeader: (c) => c.header === true,
  getCount: (c) => c.count,
};

/** 远程按名称 / 拼音前缀匹配;空串返回全部(顶层列表)。 */
export function fixture(): Fixture {
  const patches: TableQueryPatch[] = [];
  const load = vi.fn<EntityLoad<Customer>>(async (query) => SEARCHABLE.filter((c) => c.name.includes(query.trim()) || Boolean(c.pinyin?.startsWith(query.trim()))));
  const resolveLabels = vi.fn<ResolveCustomers>(async (ids) => [...SEARCHABLE, CUSTOMER_9].filter((c) => ids.includes(c.id)));
  const suggestOf = (raw: string, extra: Partial<SearchSuggest<Customer>> = {}): SearchSuggest<Customer> => {
    const state = parseTableQuery(raw, CONFIG);
    const table = tableQueryOf(state, tableListParams(state), (patch) => void patches.push(patch), CONFIG);
    return {
      param: "customer_id",
      table,
      load,
      getLabel: (c) => c.name,
      getSubject: (c) => ({ name: c.name, namePinyin: c.pinyin }),
      groupOf: (c) => c.group ?? null,
      resolveLabels,
      debounceMs: DEBOUNCE,
      ...extra,
    };
  };
  const columnOf = (raw: string, extra?: Partial<SearchSuggest<Customer>>) => {
    const suggest = suggestOf(raw, extra);
    return searchColumn<Row, Customer>(COLUMN, { param: "q", query: suggest.table.query, suggest, placeholder: "客户、型号或单号", testId: "name" });
  };
  const suggestOnlyColumnOf = (raw: string, extra?: Partial<SearchSuggest<Customer>>) => {
    const suggest = suggestOf(raw, extra);
    return searchColumn<Row, Customer>(COLUMN, { query: suggest.table.query, suggest, placeholder: "客户", testId: "name" });
  };
  return { load, resolveLabels, patches, suggestOf, columnOf, suggestOnlyColumnOf };
}

export function dropdownProps(selectedKeys: string[] = []): FilterDropdownProps {
  return {
    prefixCls: "ant-table-filter-dropdown",
    setSelectedKeys: vi.fn(),
    selectedKeys,
    confirm: vi.fn(),
    clearFilters: vi.fn(),
    filters: [],
    visible: true,
    close: vi.fn(),
  } as unknown as FilterDropdownProps;
}

let view: MountedView | null = null;

export async function unmountView(): Promise<void> {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
}

/** 同一个漏斗实例(antd 开合、查询变化时不卸载):重渲染沿用同一棵树,和真实表头一致。 */
export async function openDropdown(column: ColumnType<Row>, props: FilterDropdownProps): Promise<MountedView> {
  const node = (column.filterDropdown as (props: FilterDropdownProps) => ReactNode)(props);
  return show(<>{node}</>);
}

/** 建议框是按需分包:先把模块备好(分包加载在同一个 act 内落地),再等占位被真正的框换掉。 */
export async function show(node: ReactNode): Promise<MountedView> {
  await import("./search-suggest-box");
  if (view) await view.rerender(node);
  else view = await mount(node);
  await settle(0);
  return view;
}

/** 只冻结 setTimeout:防抖到点与否由 `advanceDebounce` 精确控制,不受整机负载影响(React 的调度不走 setTimeout)。 */
export function freezeTimers(): void {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
}

/** 把冻结的定时器推进 `ms`,并让由此触发的请求与渲染在同一个 act 内落地。 */
export async function advanceTimers(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** 等防抖走完、远程请求落地。 */
export async function waitLoad(): Promise<void> {
  await settle(DEBOUNCE * 3);
}

export async function key(element: Element, name: string): Promise<KeyboardEvent> {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
  await act(async () => void element.dispatchEvent(event));
  return event;
}

export async function compose(element: Element, type: "compositionstart" | "compositionend"): Promise<void> {
  await act(async () => void element.dispatchEvent(new Event(type, { bubbles: true })));
}

/** 建议列表里各项的文字(按显示顺序)。 */
export function suggestionTexts(host: ParentNode, listTestId = "name-suggestions"): string[] {
  return Array.from(host.querySelectorAll(`[data-test-id='${listTestId}'] [role='option']`)).map((node) => node.textContent ?? "");
}
