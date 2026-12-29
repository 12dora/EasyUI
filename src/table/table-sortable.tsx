"use client";

/**
 * 行拖拽排序(`ClientTable` / `DataTable` 的 `sortable`)—— 不引第三方拖拽库;拖柄、键盘、读屏播报、
 * 上移下移与 `SortableList` 同一套(`src/sortable/`),这里只做表格接线。
 *
 * - **拖柄列**:最前面注入一条 40px 拖柄列(`SORT_COLUMN_KEY`);拖柄是按钮,行激活(`rowHref`)天然跳过它。
 *   指针用 Pointer Events + `setPointerCapture`(鼠标、触屏、触控笔同一套),越过 4px 才算开始拖;
 *   触屏只能从拖柄开始(拖柄 `touch-action: none`,行上其余位置照常滚动页面)。
 * - **键盘**:拖柄上空格 / 回车拿起,↑↓ 在可落点之间移动,空格 / 回车放下,Esc 取消;
 *   `aria-pressed` 标出拿起状态,每一步经读屏播报(`TABLE_LABEL_CATALOG` 的 `drag*` 文案)。
 * - **紧凑版式**(`useCompactLayout()`):拖柄换成上移 / 下移两个按钮;卡片形态里它们在卡片底部动作行。
 * - **分组**:落点只在拖柄所在行的同级(表格 `tbody` 的直接子行 / 卡片同一列表)里、按屏幕顺序算,
 *   `constrain(fromKey, toKey)` 再筛一遍(树形表的「只在兄弟间排序」就靠它);`DataTable` 只排当前页。
 * - **表体**:包一层 `components.body.row`(宿主的 `body.row` 保留在内层,测宽行静默化的
 *   `body.wrapper` 不受影响);组件对象按宿主 `components` 身份记忆化,拖动不重建表体。
 * - 拖动中被拖的行变淡、落点行画一条插入线;不做位移动画 —— 放下后宿主更新 `rows`,
 *   开了 `rowMotion` 的表照常播位移。
 */

import type { ColumnsType, TableProps } from "antd/es/table";
import type { ExpandableConfig } from "antd/es/table/interface";
import { useMemo, useRef, type ComponentType, type ElementType, type HTMLAttributes, type ReactNode } from "react";

import { useCompactLayout } from "../primitives/use-compact-layout";
import { useSortRowState } from "../sortable/sortable-controller";
import { SortHandle } from "../sortable/sortable-handle";
import type { SortPosition } from "../sortable/sortable-model";
import { SortMoveButtons } from "../sortable/sortable-move-buttons";
import { SortableScope } from "../sortable/sortable-scope";
import { rowKeyOf } from "./table-cards-columns";
import type { MobileColumn } from "./table-columns";
import type { TableSortLabels } from "./table-sortable-model";

/** 行拖拽排序的配置(`ClientTable` / `DataTable` 的 `sortable`)。 */
export interface TableSortable {
  /**
   * 放下(或点上移 / 下移)时调用:`fromKey` 挪到 `toKey` 原来的位置上(key 一律是 `String(rowKey)`)。
   * `position` = 落在 `toKey` 之前(上移)还是之后(下移)。新顺序可用 `reorderKeys(ids, fromKey, toKey)` 算;
   * 表格不自己改顺序,宿主更新 `rows`(或保存后重载)才生效。
   */
  onReorder: (fromKey: string, toKey: string, position: SortPosition) => void;
  /**
   * 停用拖拽(无权限、筛选 / 表头排序中、保存中):拖柄置灰,行与表格保持挂载。拖到一半变成停用 = 取消。
   * 请切这个开关而不是去掉整个 `sortable`:后者会换掉表体组件,整张表重挂。
   */
  disabled?: boolean;
  /**
   * 停用的原因,`disabled` 时落到拖柄(紧凑版式下是上移 / 下移按钮)的 `title` 与 `aria-describedby`;
   * 停用的拖柄用 `aria-disabled` 而不是原生 `disabled`,键盘 / 读屏 / 触屏仍能聚焦、听到原因。
   * 表头 / 卡片排序造成的自动停用不用给,缺省取 `labels.dragDisabledSorted`(宿主可在 `labels` 里改)。
   */
  disabledReason?: string;
  /** `fromKey` 能否落到 `toKey`(缺省:同级行都可以)。树形表传「是不是兄弟」。 */
  constrain?: (fromKey: string, toKey: string) => boolean;
}

/** 拖柄列的 `key`(宿主列别用;汇总行要占住这一列时可拿它当 `Summary.Cell` 的 key)。 */
export const SORT_COLUMN_KEY = "__eui_sort__";
/** 拖柄列宽(px);紧凑版式下放上移 / 下移两个按钮,宽 80。 */
export const SORT_COLUMN_WIDTH = 40;
const SORT_MOVE_COLUMN_WIDTH = 80;

type TableComponents<T> = TableProps<T>["components"];

interface RowProps {
  className?: string;
  "data-row-key"?: string | number;
  [prop: string]: unknown;
}

/** 拖拽中的行外观:被拖的行变淡;落点行在上 / 下沿画插入线(画在单元格上,`<tr>` 的阴影在部分浏览器不可靠)。 */
const ROW_STATE_CLASS = {
  dragging: "[&>td]:opacity-50",
  before: "[&>td]:shadow-[inset_0_2px_0_0_rgb(var(--amber))]",
  after: "[&>td]:shadow-[inset_0_-2px_0_0_rgb(var(--amber))]",
} as const;

function sortableRow(Inner: ElementType): ComponentType<RowProps> {
  function SortableRow(props: RowProps) {
    const rowKey = props["data-row-key"];
    const state = useSortRowState(rowKey === undefined ? undefined : String(rowKey));
    if (!state) return <Inner {...props} />;
    const className = [props.className, ROW_STATE_CLASS[state]].filter(Boolean).join(" ");
    return <Inner {...props} className={className} data-sort-state={state} />;
  }
  return SortableRow;
}

const DEFAULT_ROW = sortableRow("tr");
const OWN_ROWS = new WeakSet<object>([DEFAULT_ROW]);
const HOST_ROWS = new WeakMap<object, ComponentType<RowProps>>();
const TAG_ROWS = new Map<string, ComponentType<RowProps>>([["tr", DEFAULT_ROW]]);

/** 宿主 `body.row` → 包好的行组件,按身份 / 标签名缓存(身份一变 rc-table 就整片重挂行)。 */
function wrapHostRow(host: ElementType): ComponentType<RowProps> {
  const cached = typeof host === "string" ? TAG_ROWS.get(host) : HOST_ROWS.get(host);
  if (cached) return cached;
  const wrapped = sortableRow(host);
  if (typeof host === "string") TAG_ROWS.set(host, wrapped);
  else HOST_ROWS.set(host, wrapped);
  OWN_ROWS.add(wrapped);
  return wrapped;
}

/** 给 `components` 补上可排序的 `body.row`(宿主的行组件在内层);`body` 是函数(虚拟滚动体)时原样返回。 */
export function sortableComponents<T>(components: TableComponents<T>): TableComponents<T> {
  const body = components?.body;
  if (typeof body === "function") return components;
  const host = (body?.row as ElementType | undefined) ?? "tr";
  if (typeof host !== "string" && OWN_ROWS.has(host)) return components;
  return { ...components, body: { ...body, row: wrapHostRow(host) } };
}

/**
 * 箭头本来落在第 0 个数据列;前面插了拖柄列,下标顺延一位(换算口径同 antd:没给时有勾选列是 1,
 * 给了且有勾选列 antd 会先减 1)。没给 `expandable` 也照样顺延:行里带 `children` 时 antd 自己进树形模式,
 * 箭头同样会落进拖柄列。
 */
export function shiftExpandIcon<T>(expandable: ExpandableConfig<T> | undefined, selection: boolean): ExpandableConfig<T> {
  const configured = expandable?.expandIconColumnIndex;
  const index = configured === undefined ? (selection ? 3 : 1) : configured + 1;
  return { ...expandable, expandIconColumnIndex: index };
}

/**
 * 停用状态与原因。列排序生效(表头 / 卡片 / 服务端排序)时屏幕顺序不是数据顺序:拖拽自动停用。
 * 原因:宿主自己停用且给了 `disabledReason` 用宿主的;否则列排序中用 `dragDisabledSorted`;都不是则无。
 */
export function sortableDisabled(
  sortable: TableSortable | undefined,
  sorted: boolean,
  labels: Pick<TableSortLabels, "dragDisabledSorted">,
): { disabled: boolean; reason?: string } {
  if (!sortable) return { disabled: true };
  const own = Boolean(sortable.disabled);
  if (!own && !sorted) return { disabled: false };
  const reason = (own ? sortable.disabledReason : undefined) || (sorted ? labels.dragDisabledSorted : undefined);
  return { disabled: true, reason };
}

/** 拖柄格上的结构标记(onCell 的返回值原样落到单元格上)。 */
const PART_PROPS: HTMLAttributes<HTMLElement> & Record<"data-part", string> = { "data-part": "sort-column" };

/** 首列固定在起始侧时拖柄列跟着固定:antd 要求起始侧固定列排在最前。 */
function startFixed<T>(columns: ColumnsType<T>): MobileColumn<T>["fixed"] {
  const fixed = columns[0]?.fixed;
  return fixed === true || fixed === "left" || fixed === "start" ? fixed : undefined;
}

/** 拖柄列:表格里是拖柄(紧凑版式下是上移 / 下移);卡片里按动作列排进底部动作行。 */
function sortColumnOf<T extends object>(keyOf: (record: T, index: number) => string, compact: boolean, fixed: MobileColumn<T>["fixed"]): MobileColumn<T> {
  return {
    key: SORT_COLUMN_KEY,
    title: "",
    width: compact ? SORT_MOVE_COLUMN_WIDTH : SORT_COLUMN_WIDTH,
    fixed,
    kind: "actions",
    // 表头也打同一个 data-part:table.css 的表格边距按它认出「前导工具列」,首个数据列才拿 16px。
    onCell: () => PART_PROPS,
    onHeaderCell: () => PART_PROPS,
    render: (_value: unknown, record: T, index: number) =>
      compact ? <SortMoveButtons rowKey={keyOf(record, index)} /> : <SortHandle rowKey={keyOf(record, index)} />,
    cardRender: (_value: unknown, record: T, index: number) => <SortMoveButtons rowKey={keyOf(record, index)} />,
  };
}

export interface TableSortableArgs<T extends object> {
  sortable: TableSortable | undefined;
  /** 列排序生效中(`ClientTable` 的 `sort`、`DataTable` 的 `query.sort`):拖拽自动停用并说明原因。 */
  sorted: boolean;
  columns: ColumnsType<T>;
  expandable: ExpandableConfig<T> | undefined;
  /** 已经过 `useMeasureSafeComponents` 的 `components`。 */
  components: TableComponents<T>;
  rowKey: TableProps<T>["rowKey"];
  /** 表格的完整文案(`useTableLabels` 的结果),取其中的 `drag*` / `move*` 键。 */
  labels: TableSortLabels;
  testId: string;
  selection: boolean;
}

export interface TableSortableResult<T extends object> {
  columns: ColumnsType<T>;
  expandable: ExpandableConfig<T> | undefined;
  components: TableComponents<T>;
  /** 把表格(或卡片)包进排序上下文,并挂上读屏播报区;没开 `sortable` 时原样返回。 */
  wrap: (node: ReactNode) => ReactNode;
}

/** `ClientTable` / `DataTable` 的 `sortable` 接线:列、展开箭头位置、表体行组件、上下文。 */
export function useTableSortable<T extends object>(args: TableSortableArgs<T>): TableSortableResult<T> {
  const { sortable, columns, expandable, components, labels, testId, selection } = args;
  const enabled = Boolean(sortable);
  const compact = useCompactLayout();
  const rowKey = useRef(args.rowKey);
  rowKey.current = args.rowKey;
  const { disabled, reason: disabledReason } = sortableDisabled(sortable, args.sorted, labels);
  const sortColumns = useMemo(() => {
    if (!enabled) return columns;
    const keyOf = (record: T, index: number) => String(rowKeyOf(rowKey.current, record, index));
    return [sortColumnOf<T>(keyOf, compact, startFixed(columns)), ...columns];
  }, [enabled, columns, compact]);
  const sortExpandable = useMemo(() => (enabled ? shiftExpandIcon(expandable, selection) : expandable), [enabled, expandable, selection]);
  const sortComponents = useMemo(() => (enabled ? sortableComponents(components) : components), [enabled, components]);
  // 表格行不做位移让位(`motion="none"`):rc-table 的行 / 固定列阴影与 transform 不合;放下后开了 `rowMotion` 的表照常播重排。
  const wrap = (node: ReactNode): ReactNode =>
    sortable ? (
      <SortableScope
        onReorder={sortable.onReorder}
        constrain={sortable.constrain}
        disabled={disabled}
        disabledReason={disabledReason}
        labels={labels}
        testId={testId}
        motion="none"
      >
        {node}
      </SortableScope>
    ) : (
      node
    );
  return { columns: sortColumns, expandable: sortExpandable, components: sortComponents, wrap };
}
