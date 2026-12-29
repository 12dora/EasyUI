"use client";

/**
 * DensityTable —— 薄包一层 antd `Table`:行高跟随 `TableDensityProvider`,根节点带 `.eui-table`,
 * 所以 `table.css` 的选中 / 悬停 / 固定列底色、滚动渐隐都生效,宿主不必写 `!important`。
 *
 * 只做这三件事:密度 → `size`(缺省跟随 `TableDensityProvider`,`density` 可固定一档)、作用域类、可选的「当前行」高亮与行动画(`rowMotion`)。不带查询信封、
 * 分页换算 —— 那些需要时用 `DataTable` / `ClientTable`。数据、分页、滚动、行事件等常用属性
 * 直接给(`DensityTablePassThrough`);其余 antd `Table` 属性(`bordered`、`title`、`components`……)经 `antdProps` 传入。
 *
 * `scroll`:缺省 `{ x: "max-content" }`(同 DataTable / ClientTable):列不被压窄,容器放不下就横向滚动(两侧滚动渐隐);
 * 宿主给了 `scroll` 就原样用(要固定表体高度时连 `x` 一起写)。
 * 右固定列防遮挡(同 DataTable / ClientTable,同一套 `useWidthBudget` + `tableScrollOf`):有右固定列(含 `actionsColumn` 钉右的操作列,取实测宽)
 * 且列宽合计超出容器时,`scroll.x` 换成含固定列在内的总宽、根节点加 `.eui-table-overflow-x`,滚到最右时末列数据完全让开固定列;放得下就不滚动。
 * 只有左固定列的表不变(`max-content` 横向滚动)。列宽预算的提示 / 上报由 `widthBudget` 属性或 `TableWidthBudgetProvider` 控制。
 *
 * `virtual`:虚拟滚动,与 `ClientTable` / `DataTableShell` 同一套(含自动虚拟的条件与挡住它的属性),见该属性说明。
 *
 * 列选项 `merge`(相邻同值合并,见 `table-merge`):排序 / 筛选 / 页码可以留给 antd(非受控),这一层经 `onChange`
 * 记下它们来还原屏幕顺序(`table-merge-view`);虚拟滚动、可展开 / 树形下不合并。
 *
 * 列宽拖柄与列状态(顺序 / 隐藏 / 列宽):挂了 `TableColumnDefaultsProvider`(`resizable` / `store` / `scope`),或给了
 * `resizableColumns` / `columnStorageKey` / `columnState` 才接上(同 `ClientTable`,不含列设置按钮);都没有时与以前一样,列原样交给 antd。
 *
 * `currentRowKey`:下钻 / 正在查看的那一行(`.eui-row-current`,`--action-soft` 底色),
 * 该行同时带 `aria-current="true"`;与勾选选中(`rowSelection`)是两回事,两者可同时在一行上,选中优先。
 */

import { Table, type TableProps } from "antd";
import type { ColumnsType } from "antd/es/table";
import type { ExpandableConfig } from "antd/es/table/interface";
import { useMemo, useRef, useState, type Key, type ReactNode } from "react";

import { tableRootClassName, useCellPadStyle, withCellPadClass, type TableAntdProps, type TableCellPaddingProps } from "./data-table-shell";
import { useStableHandler } from "./data-table-wiring";
import { useRowLocate } from "./row-locate";
import { useTableRowMotion, type RowMotionProp } from "./row-motion-prop";
import { withRowToggle } from "./row-toggle";
import { useWidthBudget } from "./use-width-budget";
import type { TableColumns } from "./table-column-types";
import { hasResizableColumn } from "./column-resize";
import { columnWidthBudget, densityOrContext, overflowAttrOf, tableLayoutProps, useColumnDividers, useRowDivider, virtualTableProps, type TableDividerProps } from "./table-antd-layout";
import { withExpandToggleTestId, type ExpandToggleTestId } from "./data-table-expand";
import { loadingOn } from "./data-table-refresh";
import { useSplitExpandable, type TableExpandable } from "./table-expandable";
import { filterViewKey, isViewAction, TableExpandMotion, useTableExpandedKeys } from "./table-expand-motion";
import { tableSizeOf, useTableDensity, type TableDensity } from "./table-density";
import { mergeBlocked, motionWithMerge } from "./table-merge";
import { useTrackedMerge } from "./table-merge-view";
import { TABLE_SCROLL } from "./table-scroll-default";
import { tableScrollOf } from "./table-scroll";
import { autoVirtualBlocked, resolveVirtual, useTableVirtual, virtualRootClassName, type TableVirtual, type TableVirtualLayout } from "./table-virtual";
import { selectionWidthOf, type WidthBudget, type WidthColumn } from "./width-budget";
import { useActionsColumnFit, useColumnLayout, type ColumnFitInput, type ColumnLayout, type TableColumnLayoutProps } from "./table-column-layout";
import { useTableColumnDefaults, type TableColumnDefaults } from "./table-column-defaults";

export const TABLE_CURRENT_ROW_CLASS = "eui-row-current";

/** 直接给在 `DensityTable` 上、原样转给 antd 的属性;其余走 `antdProps`。 */
export type DensityTablePassThrough =
  | "columns"
  | "dataSource"
  | "rowKey"
  | "loading"
  | "pagination"
  | "onChange"
  | "locale"
  | "rowSelection"
  | "rowClassName"
  | "onRow"
  | "scroll"
  | "sticky"
  | "summary";

/** `DensityTable` 上的列状态属性(同 `ClientTable`,不含列设置按钮与 `fixedLayout`)。 */
export type DensityTableColumnProps = Pick<TableColumnLayoutProps, "columnState" | "onColumnStateChange" | "columnStorageKey" | "resizableColumns">;

export interface DensityTableProps<T extends object>
  extends Pick<TableProps<T>, Exclude<DensityTablePassThrough, "columns">>, TableCellPaddingProps, TableDividerProps<T>, DensityTableColumnProps {
  /**
   * 列定义:antd `ColumnsType<T>` 或 EasyUI `TableColumns<T>`(可写 `divider` 等 EasyUI 列选项,列组同样);
   * 不给 = 列用 `<Table.Column>` JSX 子元素写。
   */
  columns?: TableColumns<T>;
  /**
   * antd 的可展开 / 树形配置(antd 自己的展开列与箭头);`toggleOnRowClick` 由这一层接,不转给 antd;
   * 展开 / 收起动效由表格内置驱动。
   */
  expandable?: ExpandableConfig<T> & Pick<TableExpandable<T>, "toggleOnRowClick">;
  /**
   * EasyUI 展开箭头按行的 `data-test-id`,原样交给 `TableExpandIcon`(叶子行占位同样带上)。
   * antd 自带箭头 / 宿主自定义 `expandIcon` 不受影响。与 `ClientTable` / `DataTable` 同名同形。
   */
  expandToggleTestId?: ExpandToggleTestId<T>;
  /**
   * 行高档位,与 `ClientTable` / `DataTable` 同一口径:缺省跟随 `TableDensityProvider`;显式给值就压过上下文。
   * 弹层 / 滑窗里的表、嵌套子表按 UI-RULES §14 固定 `"compact"`(antd `size="small"`)。
   */
  density?: TableDensity;
  /** 高亮这一行(下钻 / 当前查看),不是勾选选中。 */
  currentRowKey?: Key;
  /** 行动画(进入 / 退出 / 重排 / 状态闪烁),四张表格同一形状(`RowMotionOptions`);缺省关闭。 */
  rowMotion?: RowMotionProp<T>;
  /** 行定位:给了就把这一行滚进视野并闪一下底色(从详情逐条浏览回到列表时用),见 `row-locate`。行不在 DOM 里(翻页没翻到、虚拟表体滚出)不动。 */
  highlightRowKey?: Key;
  /**
   * 右固定列防遮挡的列宽预算(同 ClientTable `widthBudget`):`false` 关掉开发期超出提示与 `onOverflow` 上报;
   * 防遮挡本身(切数字 `scroll.x`)不受影响。缺省跟随 `TableWidthBudgetProvider`。
   */
  widthBudget?: WidthBudget | false;
  /** 默认 true;false → 关掉容器两侧的滚动渐隐(同 DataTable)。 */
  scrollShadow?: boolean;
  /** antd `Table` 的其余属性(逃生口,见 `TableAntdProps`)。 */
  antdProps?: TableAntdProps<T>;
  /**
   * 虚拟滚动,与 `ClientTable` / `DataTableShell` 同一套:`{ height }` = 表体固定高度(px),`true` = 填满父容器
   * (父容器要有确定高度);`scroll.x` = 列宽之和、`scroll.y` = 表体高度(宿主 `scroll` 的 x / y 被替换)。
   * 不给时自动:`pagination={false}` 且行数 > `AUTO_VIRTUAL_ROWS`(200),又没用 `rowMotion` / `expandable` /
   * `antdProps.components` / `summary` / 可拖宽列(`resizable`)/ 合并列(`merge`)、`rowKey` 是字段名(或缺省),就按 `true` 打开;`false` 明确不要。
   * 强制打开时 `summary` 要直接返回 `<Table.Summary fixed="bottom">`,函数 `rowKey` 只按记录取 key;行动画自动关掉。
   */
  virtual?: TableVirtual;
  testId?: string;
}

interface DensityVirtual {
  layout: TableVirtualLayout;
  /** 宿主的 `scroll`(没给时 `TABLE_SCROLL`);虚拟模式下由 `densityLayoutOf` 补上列宽之和与表体高度。 */
  scroll: TableProps<object>["scroll"];
}

/**
 * `virtual` → 实际生效的虚拟模式(含自动)与对应的 `scroll`。宿主没给 `scroll` 时用 `TABLE_SCROLL`(`x: "max-content"`,
 * 与 DataTable / ClientTable 同一缺省):放在卡片、半幅栏、滑窗里的宽表横向滚动(两侧滚动渐隐),不再撑出容器或把列挤成一两个字一行。
 */
function useDensityVirtual<T extends object>(props: DensityTableProps<T>): DensityVirtual {
  const { virtual, pagination, dataSource } = props;
  const columns: ColumnsType<T> | undefined = props.columns;
  const scroll = props.scroll ?? TABLE_SCROLL;
  // 可拖宽的列(与别的表格共用的列定义)不自动虚拟:虚拟表按比例拉宽列,与拖宽对不上;显式 `virtual` 照旧校验。
  const unsupported = autoVirtualBlocked({ ...props, jsxColumns: columns === undefined }) || (columns !== undefined && hasResizableColumn(columns));
  const mode = resolveVirtual({ virtual, paged: pagination !== false, rowCount: dataSource?.length ?? 0, unsupported });
  // 虚拟模式的 `scroll`(列宽之和 + 表体高度)按交给 antd 的最终列算,见 `densityLayoutOf`。
  return { layout: useTableVirtual(mode, undefined), scroll };
}

/**
 * 表格外始终是同一个框:跨过自动虚拟的行数阈值时只换框的量高接线与类名,antd 表格不重挂,
 * 未受控的勾选 / 排序 / 筛选不丢。只有填满模式才挂量高度的 ref 与 `data-part="virtual-frame"`。
 */
function DensityFrame({ layout, children }: { layout: TableVirtualLayout; children: ReactNode }) {
  return (
    <div ref={layout.fill ? layout.frameRef : undefined} className={layout.frameClassName || undefined} data-part={layout.fill ? "virtual-frame" : undefined}>
      {children}
    </div>
  );
}

const NO_COLUMNS: never[] = [];

interface DensityColumns<T> {
  /** 接上了列状态(否则 `columns` 就是宿主的列,其余不用)。 */
  on: boolean;
  columns: ColumnsType<T> | undefined;
  layout: ColumnLayout<T>;
}

/**
 * 列状态接线(`useColumnLayout`,不带列设置按钮与按内容定宽):只有挂了 Provider 或给了列状态属性、且列用 `columns` 写时才用它的结果,
 * 否则列原样交给 antd(与以前一样,表头最小宽度也不补)。
 */
function useDensityColumns<T extends object>(props: DensityTableProps<T>, columns: ColumnsType<T> | undefined, virtual: boolean, fit: ColumnFitInput): DensityColumns<T> {
  const defaults = useTableColumnDefaults();
  const on = columns !== undefined && wantsColumnState(defaults, props);
  const { columnState, onColumnStateChange, resizableColumns } = props;
  const keyed = on ? { columns: columns as ColumnsType<T>, testId: props.testId, columnStorageKey: props.columnStorageKey } : { columns: NO_COLUMNS, testId: undefined };
  const layout = useColumnLayout<T>({ ...keyed, columnState, onColumnStateChange, resizableColumns, virtual });
  // 整表不可拖、又没有受控 / 存下的列状态:列原样交给 antd(与 0.95 一样,不补表头最小宽度),几何要对齐的表不受 Provider 影响。
  const passThrough = resizableColumns === false && columnState === undefined && layout.empty;
  const used = on && !passThrough;
  // 操作列(`actionsColumn`)只在最终交给 antd 的列上实测一次(接了列状态是落好列宽的列,否则是宿主的列);
  // 列宽 = max(现有数字宽 / 存下的列宽, 实测),没有操作列时原样返回。
  const fitted = useActionsColumnFit(used ? layout.columns : columns, fit);
  return { on: used, columns: fitted, layout };
}

/** 挂了 Provider(任一项),或表格给了列状态属性。 */
function wantsColumnState(defaults: TableColumnDefaults, props: DensityTableColumnProps): boolean {
  if (defaults.resizable === true || defaults.store !== undefined || defaults.scope !== undefined) return true;
  return props.resizableColumns !== undefined || props.columnStorageKey !== undefined || props.columnState !== undefined;
}

type RowClassName<T> = TableProps<T>["rowClassName"];

function keyOfRow<T extends object>(rowKey: TableProps<T>["rowKey"], record: T, index: number): Key | undefined {
  if (typeof rowKey === "function") return rowKey(record, index);
  return (record as Record<string, unknown>)[String(rowKey ?? "key")] as Key | undefined;
}

/** 宿主 rowClassName(字符串 / 函数)+ 当前行类。 */
function composeRowClassName<T extends object>(
  host: RowClassName<T>,
  rowKey: TableProps<T>["rowKey"],
  currentRowKey: Key | undefined,
): RowClassName<T> {
  if (currentRowKey === undefined) return host;
  const current = String(currentRowKey);
  return (record, index, indent) => {
    const hostClass = typeof host === "function" ? host(record, index, indent) : host;
    const isCurrent = String(keyOfRow(rowKey, record, index)) === current;
    return [hostClass, isCurrent ? TABLE_CURRENT_ROW_CLASS : undefined].filter(Boolean).join(" ");
  };
}

/** 宿主 onRow + 当前行的 `aria-current`(读屏器能知道哪一行是「当前」)。 */
function composeOnRow<T extends object>(
  host: TableProps<T>["onRow"],
  rowKey: TableProps<T>["rowKey"],
  currentRowKey: Key | undefined,
): TableProps<T>["onRow"] {
  if (currentRowKey === undefined) return host;
  const current = String(currentRowKey);
  return (record, index) => {
    const props = host?.(record, index) ?? {};
    if (String(keyOfRow(rowKey, record, index ?? 0)) !== current) return props;
    return { ...props, "aria-current": "true" } as ReturnType<NonNullable<TableProps<T>["onRow"]>>;
  };
}

interface DensityLayoutInput<T extends object> {
  scroll: TableProps<T>["scroll"];
  antdProps: TableAntdProps<T> | undefined;
  /** 虚拟表体高度(`undefined` = 不是虚拟表)。 */
  height: number | undefined;
  selection: number;
  columns: ColumnsType<T> | undefined;
  /** 有固定列且列宽合计超出容器(`useWidthBudget`):`scroll.x` 提升为含固定列在内的总宽,右固定列不再盖住末列。 */
  overflow: boolean;
}

/** 接上列状态时:拖柄表头单元格、用户列宽下的定宽布局与 `scroll.x`(虚拟表的 `scroll` 照旧由 `useDensityVirtual` 给)。 */
function densityLayoutOf<T extends object>(set: DensityColumns<T>, input: DensityLayoutInput<T>) {
  const host = input.antdProps?.components;
  const columns = input.columns as readonly WidthColumn[] | undefined;
  const components = set.on ? set.layout.components(host) : host;
  // 虚拟表:列宽之和按最终列算(存下的列宽在虚拟表上不用,见 `useColumnLayout`),不切定宽布局。
  if (input.height !== undefined) {
    return { sized: false, tableLayout: undefined, components, scroll: tableScrollOf({ scroll: input.scroll, columns, selection: input.selection, sized: false, virtualHeight: input.height }).scroll };
  }
  // 没接列状态:只有固定列溢出时才动 `scroll`(与 DataTable / ClientTable 同一处 `tableScrollOf`),其余照旧交给宿主 / 缺省。
  if (!set.on) {
    const { scroll, tableLayout } = tableScrollOf({ scroll: input.scroll, columns, selection: input.selection, sized: false, overflow: input.overflow });
    return { sized: false, tableLayout, components, scroll };
  }
  const { scroll, tableLayout } = set.layout.scrollOf(input.scroll, columns, input.selection, undefined, input.overflow);
  return { sized: set.layout.sized, tableLayout, components, scroll };
}

export function DensityTable<T extends object>(props: DensityTableProps<T>) {
  const {
    currentRowKey,
    rowMotion,
    highlightRowKey,
    scrollShadow,
    widthBudget,
    cellPaddingInline,
    testId,
    rowClassName,
    rowDivider,
    onRow,
    dataSource,
    antdProps,
    expandable: expandableProp,
    virtual: _virtual,
    density: densityProp,
    expandToggleTestId,
    columns: hostColumns,
    columnState: _columnState,
    onColumnStateChange: _onColumnStateChange,
    columnStorageKey: _columnStorageKey,
    resizableColumns: _resizableColumns,
    ...rest
  } = props;
  const context = useTableDensity();
  const density = densityOrContext(densityProp, context.density);
  const rootRef = useRef<HTMLDivElement>(null);
  const split = useSplitExpandable(expandableProp);
  const { toggleOnRowClick } = split;
  const exp = useTableExpandedKeys(split.expandable, dataSource, rest.rowKey, { antdProps, columns: hostColumns, pager: densityInitialPager(rest.pagination) });
  const [viewTick, setViewTick] = useState(0);
  const cellPadStyle = useCellPadStyle(cellPaddingInline);
  // 按行 testId 包在 EasyUI 箭头外面;配置与函数都没变时沿用同一个箭头(宿主传内联函数则每次重包,只多一次重渲染)。
  const expandable = useMemo(() => withExpandToggleTestId(exp.expandable, expandToggleTestId), [exp.expandable, expandToggleTestId]);
  const virtual = useDensityVirtual(props);
  const motion = useTableRowMotion<T>(dataSource, {
    rowKey: rest.rowKey,
    prop: rowMotion,
    containerRef: rootRef,
    // 虚拟表体滚出视口的行本来就会卸载,行动画不适用。
    // 有合并列时同样关掉:跨行的格子会整格淡出 / 闪动(见 `table-merge`)。
    active: motionWithMerge(virtual.layout.height === undefined, hostColumns),
    childrenColumnName: expandable?.childrenColumnName,
  });
  useRowLocate(rootRef, highlightRowKey, motion.rows);
  const dividedRowClass = useRowDivider(rowClassName, rowDivider);
  const rowClass = useMemo(() => composeRowClassName(dividedRowClass, rest.rowKey, currentRowKey), [dividedRowClass, rest.rowKey, currentRowKey]);
  // EasyUI 列类型 → antd 列类型(超集到子集,不用断言)。
  const antdColumns: ColumnsType<T> | undefined = hostColumns;
  // 只量操作列(DensityTable 不支持数据列 `fit` / `grow`)。
  const fit: ColumnFitInput = { rootRef, active: false, actionsActive: true, reserved: 0, triggers: [dataSource, density, cellPaddingInline] };
  const columnSet = useDensityColumns(props, useColumnDividers(antdColumns), Boolean(virtual.layout.height), fit);
  const columns = columnSet.columns;
  const { withRowMotion } = motion;
  const rowProps = useMemo(
    () => withRowToggle(withRowMotion(composeOnRow(onRow, rest.rowKey, currentRowKey)), toggleOnRowClick, expandable),
    [withRowMotion, onRow, rest.rowKey, currentRowKey, toggleOnRowClick, expandable],
  );
  const merge = useTrackedMerge<T>({
    columns,
    rows: motion.rows,
    pagination: rest.pagination,
    onChange: rest.onChange,
    off: mergeBlocked({ virtualHeight: virtual.layout.height, expandable: split.expandable }),
    childrenColumnName: expandable?.childrenColumnName,
  });
  const selection = selectionWidthOf(rest.rowSelection);
  // 有右固定列(操作列钉右)且列宽(含实测的操作列)合计超出容器:切数字 `scroll.x` + `.eui-table-overflow-x`,与 DataTable / ClientTable 同一套防遮挡;
  // 放得下就不动(`max-content`,不出滚动条)。只认右固定列:左固定首列的矩阵表照旧 `max-content` 横向滚动。虚拟表的 `scroll.x` 本来就是列宽之和,不用量。
  const overflowing = useWidthBudget(rootRef, { testId: testId ?? "density-table", columns: merge.columns, selection, active: virtual.layout.height === undefined, fixedSide: "right", budget: columnWidthBudget(columnSet.on && columnSet.layout.sized, widthBudget) });
  const laid = densityLayoutOf(columnSet, { scroll: virtual.scroll, antdProps, height: virtual.layout.height, selection, columns: merge.columns, overflow: overflowing });
  const handleChange: NonNullable<TableProps<T>["onChange"]> = (p, f, s, extra) => {
    if (isViewAction(extra.action)) setViewTick((n) => n + 1);
    merge.onChange?.(p, f, s, extra);
  };
  const onChange = useStableHandler(handleChange);
  const viewKey = `${viewTick}:${densityPaginationKey(rest.pagination)}:${filterViewKey(merge.columns)}`;
  return (
    <div ref={rootRef} className={withCellPadClass(virtualRootClassName(tableRootClassName(scrollShadow, laid.sized, overflowing), virtual.layout), cellPaddingInline)} style={cellPadStyle} data-test-id={testId} data-part="table-root" data-overflow-x={overflowAttrOf(overflowing)}>
      <DensityFrame layout={virtual.layout}>
        <TableExpandMotion
          containerRef={rootRef}
          mode="table"
          expandedKeys={exp.expandedKeys}
          rows={motion.rows}
          rowKey={rest.rowKey as TableProps<object>["rowKey"]}
          childrenColumnName={exp.childrenColumnName}
          hasDetail={exp.hasDetail}
          viewKey={viewKey}
          disabled={virtual.layout.height !== undefined}
          loading={loadingOn(rest.loading)}
          scrollY={Boolean(laid.scroll?.y)}
        >
          <Table<T>
            {...antdProps}
            {...rest}
            {...virtualTableProps(virtual.layout.height)}
            {...tableLayoutProps(laid.tableLayout)}
            components={laid.components}
            scroll={laid.scroll}
            columns={merge.columns}
            onChange={onChange}
            expandable={expandable}
            size={tableSizeOf(density)}
            dataSource={motion.rows as T[]}
            rowClassName={rowClass}
            onRow={rowProps}
          />
        </TableExpandMotion>
      </DensityFrame>
    </div>
  );
}

function densityPaginationKey(pagination: TableProps<object>["pagination"]): string {
  if (!pagination || typeof pagination !== "object") return String(pagination ?? "");
  return `${pagination.current ?? ""}:${pagination.pageSize ?? ""}`;
}

function densityInitialPager(pagination: TableProps<object>["pagination"]) {
  if (pagination === false) return null;
  const config = typeof pagination === "object" && pagination ? pagination : {};
  return { page: config.current ?? config.defaultCurrent ?? 1, pageSize: config.pageSize ?? config.defaultPageSize ?? 10, total: config.total };
}
