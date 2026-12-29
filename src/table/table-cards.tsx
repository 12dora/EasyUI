"use client";

/**
 * `TableCards` —— 列表表格在手机上的第二种形态。
 *
 * 手机屏放不下一张横向表格:`TABLE_SCROLL` 让列保持宽度、横向滚动,于是标题列被裁掉、
 * 右侧固定的动作列压着内容,一屏只剩四行。卡片模式把**同一份列定义**换个排法:
 * 第一列(或 `mobile: "title"` 的列)当标题,其余列变成两列定义表,动作列落到卡片底部,
 * 表头上的检索 / 筛选 / 排序搬进上方工具条。宿主什么都不用改,列定义原样复用。
 *
 * 状态契约和表头完全一致:筛选走 `onFilters`(一次改动带上全部受控筛选列),排序
 * 走 `onSortChange`;`ClientTable` / `DataTable` 把它们接到自己原有的那条路上,所以手机上的
 * 一次操作与桌面表头的一次操作在 URL、请求、回退键上不可区分。
 *
 * 行过滤与行排序在客户端模式下由这里做(表格模式下是 antd 干的):列上有 `onFilter` /
 * `sorter` 函数就照用,`sorter: true` 的服务端列则原样保留后端给的顺序。
 */

import type { ColumnsType, TableProps } from "antd/es/table";
import { useCallback, useMemo, useRef, type HTMLAttributes, type Key, type ReactNode } from "react";

import { useHideEmptyFields } from "../table-defaults";
import { useUiLocale } from "../ui-locale";
import type { DataTableLabels } from "./data-table";
import type { ExpandToggleLabel, ExpandToggleTestId } from "./data-table-expand";
import { RefreshBar, loadState, refreshBodyClass } from "./data-table-refresh";
import { mergeRowProps, useRowActivation, type RowActivation, type RowActivationOptions, type RowElementProps } from "./row-activation";
import { applyRowToggle, type RowToggleConfig } from "./row-toggle";
import type { TableExpandable } from "./table-expandable";
import { mergeRowMotionProps, type RowMotionProps } from "./row-motion";
import { useRowLocate } from "./row-locate";
import { useTableRowMotion, type RowMotionProp } from "./row-motion-prop";
import { CardsBody, CardsPager } from "./table-cards-body";
import { CardsTotals } from "./table-cards-totals";
import { totalsRows, type TotalsRow } from "./table-totals";
import type { TableSort, TableTotals } from "./table-query";
import { DEFAULT_ACTIONS_KEY, filterRows, rowKeyOf, sortComparatorOf, sortRowsWith, splitColumns, type CardRowKey } from "./table-cards-columns";
import { SelectAllRow, selectionOf } from "./table-cards-selection";
import { TableCardsToolbar } from "./table-cards-toolbar";
import { SORT_COLUMN_KEY } from "./table-sortable";
import { AUTO_VIRTUAL_ROWS } from "./table-virtual";
import { tableCardsLabelsOf, type TableTotalLabels } from "./table-labels";
import { useTableLabels } from "./use-table-labels";
import { useSortState, type TableSortStateProps } from "./table-sort-state";
import { filterViewKey, TableExpandMotion, useTableExpandedKeys } from "./table-expand-motion";
import { cardClassOf, useCardTree, type CardClassName } from "./table-cards-tree";
import type { UiLocale } from "../label-locale";

export { DEFAULT_TABLE_CARDS_LABELS, type TableCardsLabels } from "./table-cards-toolbar";

/**
 * 卡片分页。
 *
 * 给了 `total` 就是服务端分页:`rows` 已经是当前页,卡片不再本地切片。不给 `total` 时
 * `rows` 是全量,卡片按 `current` / `pageSize` 自己切(`ClientTable` 的本地分页)。
 */
export interface TableCardsPagination {
  current: number;
  pageSize: number;
  total?: number;
  onChange: (page: number, pageSize: number) => void;
}

export interface TableCardsProps<T extends object> extends RowActivationOptions<T>, TableSortStateProps {
  /** 表格根的 test id;卡片根是 `<testId>-cards`,空状态仍是 `<testId>-empty`。 */
  testId: string;
  columns: ColumnsType<T>;
  rows: readonly T[];
  rowKey: TableProps<T>["rowKey"];
  /** 缺省取 `TABLE_LABEL_CATALOG`(按 `locale`),逐键覆盖。 */
  labels?: Partial<DataTableLabels>;
  /** 加载中:没有卡片时出骨架;已有卡片时算刷新(调暗 + 顶边进度条)。 */
  loading?: boolean;
  /**
   * 显式刷新(通常是 `useAsyncData` 的 `refreshing`):卡片留在原地调暗 + 进度条,即使当前一张卡片都没有
   * 也不出骨架(空页重取不像首次加载)。不给时按 `loading` 与卡片数推断。
   */
  refreshing?: boolean;
  /** 空节点;默认与表格共用的 `EmptyState`。 */
  empty?: ReactNode;
  /**
   * 动作列的 key,默认 `"actions"`。`kind: "actions"` 的列,以及没声明 `kind` 的
   * `fixed: "right"` 列同样算动作列;声明了别的 `kind` 的右固定列(如状态列)留在定义表里。
   */
  actionsKey?: string;
  rowSelection?: TableProps<T>["rowSelection"];
  /** 检索 / 筛选改动:与 antd 表头 `onChange` 同一口径(按 param 给出全部受控筛选列)。 */
  onFilters?: (filters: Record<string, string[]>) => void;
  // 排序:`sort`(受控)/ `defaultSort`(非受控起点)/ `onSortChange`,见 `TableSortStateProps`。
  // `ClientTable` / `DataTable` 把自己那一份状态受控地传下来,手机转桌面时排序不会丢。
  /**
   * 排序下拉是否保留"未排序"这一项,默认 `true`。
   *
   * `DataTable` 传 `false`:URL 没有"显式未排序"这个槽位,清掉排序下次刷新又会被默认排序
   * 顶回来(与表头"第三次点击 = 翻向"同一条规矩)。
   */
  sortClearable?: boolean;
  pagination?: false | TableCardsPagination;
  /**
   * 合计(`Page.totals` 的形态:键 = 列的 `key` / `dataIndex`):列表后面、分页器前面出一张「合计」卡,
   * 逐列 `列名  合计值`。宿主自己的 `summary` 只在桌面表格里生效,卡片从不显示它。
   */
  totals?: TableTotals;
  /**
   * 本页合计:服务端 `Page.pageTotals`,或按当前页的行算(本地分页)。分页且全部行数多于本页时,
   * 合计卡分两张「本页合计」「全部合计」(`totalsRows`)。
   */
  pageTotals?: TableTotals | ((pageRows: readonly T[]) => TableTotals | undefined);
  /** antd 的可展开 / 树形配置(与表格同一份):展开行的子行以缩进卡片排在父卡片下面;`toggleOnRowClick` 时点整张卡切换。 */
  expandable?: TableExpandable<T>;
  /**
   * 卡片里隐藏空字段;不传跟随 `TableDefaultsProvider` 的 `hideEmptyFields`,再缺省 `true`:`null` / `undefined` / `""` / `false`、纯空白和占位符 `—`
   * (以及只包着它们的元素)都不占一行。`false` = 旧行为,只隐藏前四种。
   * 单列要保留空行用列上的 `emptyValue: "show"`;标题列从不隐藏。
   */
  hideEmptyFields?: boolean;
  /** 与 antd Table 同一份 `rowClassName`(`indent` = 卡片层级),加在每张卡片根上。 */
  rowClassName?: TableProps<T>["rowClassName"];
  /** 卡片专用类名,排在 `rowClassName` 之后;子卡片另有 `data-depth` / `data-child` 可选。 */
  cardClassName?: CardClassName<T>;
  /** 展开开关按行的读屏名字(`expanded` = 当前已展开);给了就压过 `labels.expandRow` / `collapseRow`。 */
  expandToggleLabel?: ExpandToggleLabel<T>;
  /** 展开开关按行的 `data-test-id`(与 `ClientTable` / `DataTable` 表格箭头同一个函数)。 */
  expandToggleTestId?: ExpandToggleTestId<T>;
  /**
   * 卡片缺省文案的语言(`zh-CN` / `en`);不给时跟随 `UiLocaleProvider`,再缺省中文。
   * `labels.cards` 给出的键照旧压过缺省。
   */
  locale?: UiLocale;
  /**
   * 与 antd Table 同一份 `onRow`(`index` = 卡片在本页同级里的序号):返回的事件 / 属性加在卡片根上,
   * 类名拼在卡片类名之后。整行跳转优先用 `rowHref` / `onRowActivate`(键盘、新标签页都已处理)。
   */
  onRow?: TableProps<T>["onRow"];
  /**
   * 卡片动画(进入 / 退出 / 重排 / 状态闪烁),与 `DataTable` 同一套(缺省关闭)。
   * 退场与重排只作用于当前页的顶层卡片(子卡片在父卡片里,随它一起退场);子卡片的展开收起由树形展开负责。
   */
  rowMotion?: RowMotionProp<T>;
  /** 行定位:给了就把这张卡片滚进视野并闪一下底色(与 `DataTable` 同名属性同一套)。 */
  highlightRowKey?: Key;
  /**
   * 单元格(含操作列)的渲染函数读了列身份之外的状态(ref、可变 store、只建一次的列里读到的权限 / 提交中……)时,
   * 把这份状态交到这里:一变所有卡片重画。卡片是 `memo` 的,只按行、列、选择比较,否则动作按钮会停在旧的可用态上。
   * 换了渲染函数的宿主(新的列数组)不需要它。`DataTable` / `ClientTable` 把自己的 `cellsVersion` 与 `actions.items` / `actions.note` 一并传入。
   */
  cellsVersion?: unknown;
}

export function TableCards<T extends object>({
  testId,
  columns,
  rows,
  rowKey,
  labels: labelsProp,
  loading = false,
  refreshing: refreshingProp,
  empty,
  actionsKey = DEFAULT_ACTIONS_KEY,
  rowSelection,
  onFilters,
  sort,
  defaultSort,
  onSortChange,
  sortClearable = true,
  pagination = false,
  totals,
  pageTotals,
  expandable,
  hideEmptyFields: hideEmptyFieldsProp,
  rowClassName,
  cardClassName,
  expandToggleLabel,
  expandToggleTestId,
  locale,
  onRow,
  rowHref,
  onRowActivate,
  rowMotion,
  highlightRowKey,
  cellsVersion,
}: TableCardsProps<T>) {
  const cardsId = `${testId}-cards`;
  const rootRef = useRef<HTMLDivElement>(null);
  const cardColumns = useMemo(() => splitColumns(columns, actionsKey), [columns, actionsKey]);
  const uiLocale = useUiLocale();
  const loc = locale || uiLocale;
  const labels = useTableLabels(labelsProp, locale);
  const cardLabels = useMemo(() => tableCardsLabelsOf(labels.cards, loc), [labels.cards, loc]);
  const [active, changeSort] = useSortState({ sort, defaultSort, onSortChange });
  const visible = useVisibleRows(rows, columns, active);
  const paged = usePagedRows(visible, pagination);
  const motion = useTableRowMotion<T>(paged, { rowKey, prop: rowMotion, containerRef: rootRef, childrenColumnName: false });
  const exp = useTableExpandedKeys(expandable, rows, rowKey, { initialRows: paged });
  useRowLocate(rootRef, highlightRowKey, motion.rows);
  const keys = useMemo(() => cardKeys(rows, motion.rows, rowKey), [rows, motion.rows, rowKey]);
  const selection = useMemo(() => selectionOf(rowSelection, rows, keys), [rowSelection, rows, keys]);
  const tree = useCardTree({ expandable: exp.expandable, rows, labels, toggleLabel: expandToggleLabel, toggleTestId: expandToggleTestId });
  const activation = useRowActivation<T>({ rowHref, onRowActivate });
  const toggle = useCardRowToggle(expandable, activation !== null);
  const hideEmptyFields = useHideEmptyFields(hideEmptyFieldsProp);
  const classOf = useCallback(
    (record: T, index: number, depth: number) => cardClassOf({ record, index, depth, rowClassName, cardClassName }),
    [rowClassName, cardClassName],
  );
  const rowPropsOf = useCardRowProps<T>({ onRow, motionProps: motion.rowProps, toggle, activation });
  const windowable = !columns.some((column) => column.key === SORT_COLUMN_KEY);
  // 已有卡片时的加载是刷新:卡片留在原地调暗 + 顶边进度条;工具条与分页不调暗,照常可用。
  const { refreshing, spinner } = loadState({ loading, refreshing: refreshingProp }, paged.length);
  const expandMotion = cardsExpandMotionProps({ containerRef: rootRef, expandedKeys: exp.expandedKeys, rows: motion.rows, rowKey, expandable, pagination, active, visibleCount: visible.length, filterKey: filterViewKey(columns), windowable, loading: Boolean(loading || refreshing) });
  return (
    <div ref={rootRef} data-test-id={cardsId} aria-busy={expandMotion.loading} className="relative">
      {refreshing ? <RefreshBar testId={cardsId} /> : null}
      <TableCardsToolbar
        testId={cardsId}
        columns={columns}
        labels={labels}
        cardLabels={cardLabels}
        onFilters={onFilters}
        sort={active}
        clearable={sortClearable}
        onSortChange={changeSort}
      />
      <div className={refreshBodyClass(refreshing)} data-part="cards-body">
        <SelectAllRow label={cardLabels.selectAll} testId={cardsId} rows={paged} keys={keys} selection={selection} />
        <TableExpandMotion {...expandMotion}>
          <CardsBody
            testId={testId}
            cardsId={cardsId}
            rows={motion.rows}
            keys={keys}
            columns={cardColumns}
            selection={selection}
            selectLabel={cardLabels.select}
            emptyLabel={labels.empty}
            empty={empty}
            loading={spinner}
            tree={tree}
            rowKey={rowKey}
            hideEmpty={hideEmptyFields}
            paged={Boolean(pagination)}
            classOf={classOf}
            rowPropsOf={rowPropsOf}
            cellsVersion={cellsVersion}
            // 行拖拽排序(注入了拖柄列)时全挂:上移 / 下移与拖放的落点按 DOM 里的同级卡片算。
            windowable={windowable}
          />
        </TableExpandMotion>
      </div>
      <CardsTotals testId={cardsId} columns={columns} rows={cardsTotalsRows({ totals: visibleTotals(totals, visible.length, pagination), pageTotals, paged, visible: visible.length, pagination, labels })} />
      <CardsPager testId={cardsId} pagination={pagination} visible={visible.length} />
    </div>
  );
}

function cardsExpandMotionProps<T extends object>(input: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  expandedKeys: readonly Key[];
  rows: readonly T[];
  rowKey: TableProps<T>["rowKey"];
  expandable: TableExpandable<T> | undefined;
  pagination: false | TableCardsPagination;
  active: TableSort | null;
  visibleCount: number;
  filterKey: string;
  windowable: boolean;
  loading: boolean;
}) {
  return {
    containerRef: input.containerRef,
    mode: "cards" as const,
    expandedKeys: input.expandedKeys,
    rows: input.rows,
    rowKey: input.rowKey as TableProps<object>["rowKey"],
    childrenColumnName: input.expandable?.childrenColumnName,
    hasDetail: Boolean(input.expandable?.expandedRowRender),
    viewKey: cardsViewKey(input.pagination, input.active, input.visibleCount, input.filterKey),
    disabled: input.windowable && input.rows.length > AUTO_VIRTUAL_ROWS,
    loading: input.loading,
  };
}

function cardsViewKey(pagination: false | TableCardsPagination, active: TableSort | null, visibleCount: number, filterKey: string): string {
  const pager = pagination ? `${pagination.current}:${pagination.pageSize}` : "all";
  const sort = active ? `${active.key}:${active.order}` : "";
  return `${pager}|${sort}|${visibleCount}|${filterKey}`;
}

/**
 * 筛选 + 排序后的行。筛选结果按内容缓存(`filterRows`:同一份 `rows`、生效筛选列的 key / 值 / `onFilter` 引用不变就复用,
 * 与合计、本地分页共用);排序只随筛选结果、排序列的比较函数(按引用)与方向变 —— 换了比较函数(如随语言变的
 * 排序口径)就重排,宿主每次渲染给新的 `columns` 而判定 / 比较函数不变时不重算。
 */
function useVisibleRows<T extends object>(rows: readonly T[], columns: ColumnsType<T>, sort: TableSort | null): readonly T[] {
  const filtered = filterRows(rows, columns);
  const compare = sort ? sortComparatorOf(columns, sort.key) : null;
  const order = sort?.order;
  return useMemo(() => (compare && order ? sortRowsWith(filtered, compare, order) : filtered), [filtered, compare, order]);
}

/**
 * 本地分页的那一刀,只随页码 / 页大小变;服务端分页(带 `total`)时 `rows` 已经是当前页。
 * 页码先按当前(筛选后)的行数夹到末页:筛选让行变少时不切出一页空白。
 */
function usePagedRows<T>(rows: readonly T[], pagination: false | TableCardsPagination): readonly T[] {
  const local = pagination && pagination.total === undefined;
  const size = local ? pagination.pageSize : 0;
  const lastPage = size > 0 ? Math.max(1, Math.ceil(rows.length / size)) : 1;
  const current = local ? Math.min(pagination.current, lastPage) : 1;
  const start = local ? Math.max(0, (current - 1) * size) : 0;
  return useMemo(() => (size > 0 ? rows.slice(start, start + size) : rows), [rows, start, size]);
}

type CardToggleResolver<T> = (record: T, hostProps: HTMLAttributes<HTMLElement> | undefined) => RowElementProps | undefined;

/** 整张卡点击切换展开:按实际影响可展开性与按钮资格的配置字段稳定记忆化,资格变化时立即刷新卡片属性缓存。 */
function useCardRowToggle<T>(expandable: TableExpandable<T> | undefined, hasRowActivation: boolean): CardToggleResolver<T> {
  const option = expandable?.toggleOnRowClick;
  const showExpandColumn = expandable?.showExpandColumn;
  const expandIcon = expandable?.expandIcon;
  const rowExpandable = expandable?.rowExpandable;
  const hasExpandedRowRender = Boolean(expandable?.expandedRowRender);
  const childrenColumnName = expandable?.childrenColumnName;
  return useMemo(() => {
    const config: RowToggleConfig<T> = {
      option,
      showExpandColumn,
      expandIcon,
      rowExpandable,
      hasExpandedRowRender,
      childrenColumnName,
      hasRowActivation,
    };
    return (record, hostProps) => applyRowToggle(hostProps, record, config);
  }, [option, showExpandColumn, expandIcon, rowExpandable, hasExpandedRowRender, childrenColumnName, hasRowActivation]);
}

interface CardRowPropsInput<T> {
  onRow: TableProps<T>["onRow"];
  motionProps: (record: T) => RowMotionProps;
  toggle: CardToggleResolver<T>;
  activation: RowActivation<T> | null;
}

/** 每张卡的行属性(宿主 `onRow` + 整卡切换 + 行动画 + 行激活),按 (行, 序号) 缓存:输入不变时同一张卡拿到同一个对象。 */
function useCardRowProps<T extends object>({ onRow, motionProps, toggle, activation }: CardRowPropsInput<T>) {
  return useMemo(() => {
    const cache = new WeakMap<T, { index: number; props: RowElementProps }>();
    return (record: T, index: number): RowElementProps => {
      const hit = cache.get(record);
      if (hit && hit.index === index) return hit.props;
      const toggled = toggle(record, onRow?.(record, index));
      const props = mergeRowProps(mergeRowMotionProps(toggled, motionProps(record)), activation?.propsFor(record));
      cache.set(record, { index, props });
      return props;
    };
  }, [onRow, motionProps, toggle, activation]);
}

interface CardsTotalsArgs<T> {
  totals: TableTotals | undefined;
  pageTotals: TableTotals | ((pageRows: readonly T[]) => TableTotals | undefined) | undefined;
  paged: readonly T[];
  visible: number;
  pagination: false | TableCardsPagination;
  labels: TableTotalLabels;
}

/** 合计卡几张:不分页一张;分页时全部行数 = 服务端 `total`(有)或本地筛选后的行数。 */
function cardsTotalsRows<T>({ totals, pageTotals, paged, visible, pagination, labels }: CardsTotalsArgs<T>): TotalsRow[] {
  if (!pagination) return totalsRows({ totals, pageTotals: undefined, count: undefined, shown: paged.length, labels });
  const shown = typeof pageTotals === "function" ? pageTotals(paged) : pageTotals;
  return totalsRows({ totals, pageTotals: shown, count: pagination.total ?? visible, shown: paged.length, labels });
}

function visibleTotals(totals: TableTotals | undefined, visible: number, pagination: false | TableCardsPagination): TableTotals | undefined {
  if (visible === 0) return undefined;
  if (pagination && pagination.total !== undefined && pagination.total <= 0) return undefined;
  return totals;
}

/** 行 → 卡片 key:全部行按原序号取;仍在退场、已不在 `rows` 里的行按它在显示列表里的序号补上。 */
function cardKeys<T extends object>(rows: readonly T[], shown: readonly T[], rowKey: TableProps<T>["rowKey"]): Map<T, CardRowKey> {
  const keys = new Map<T, CardRowKey>(rows.map((row, index) => [row, rowKeyOf(rowKey, row, index)]));
  shown.forEach((row, index) => {
    if (!keys.has(row)) keys.set(row, rowKeyOf(rowKey, row, index));
  });
  return keys;
}
