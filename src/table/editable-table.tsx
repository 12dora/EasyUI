"use client";

/**
 * `EditableTable` —— 表单里的明细表:行值在宿主 antd `Form` 的 `Form.List` 里,表格本身是 `ClientTable`。
 *
 *   <Form form={form} name="order" onFinish={save}>
 *     <EditableTable<Line> name="lines" columns={columns} newRow={() => ({ qty: 1 })} max={50} testId="lines" />
 *   </Form>
 *
 * - 取值、规则、联动、整表校验、服务端报错回填(`useServerErrors`,路径 `lines[2].qty`)全归 antd Form;
 *   每格的编辑器是列上的 `editor`(`FormField` + `Field*` 适配件),表格不另存一份值。
 * - 不分页、不虚拟滚动:所有行的编辑器都挂着(看不见的行隐藏着),提交时 antd 校验每一行。
 * - 编辑方式 `mode`:`"cell"`(缺省)每格一直可编辑;`"row"` 一次编辑一行,保存 / 取消。
 * - 增删移:表格下方「添加一行」(`newRow()` 作初始值,到 `max` 受阻);行尾「删除」(`removeConfirm` 先确认);
 *   `sortable` 拖柄 / 键盘 / 紧凑版式上移下移(同 `ClientTable sortable`),经 Form.List `move` 写回。
 * - 目录模式 `catalog`:行集合由宿主固定(「工作类型 × 选用模型」之类的策略矩阵),没有添加 / 删除 / 排序,`newRow` / `max` /
 *   `minRows` / `removeConfirm` / `sortable` 同用是类型错误;值仍在 Form.List 里随表单保存,手机上每行照样用编辑面板。
 *   逐格模式的桌面表格里没有动作列(没有可做的动作);行模式、手机卡片仍有「编辑」。
 * - 手机(卡片形态):卡片显示各列的值,「编辑」打开这一行的编辑面板(SlideOver),不在卡片里放编辑器。
 * - 每格的编辑器整张表只挂一份,换位置只搬 DOM(`editable-table-slots`):表格 ↔ 卡片 ↔ 面板切换不丢值、不丢错误,
 *   Form `preserve={false}` 也安全。手机隐藏列(`mobile: "hidden"`)的编辑器照样挂着、照样校验。
 * - 错误:字段错误显示在格内;表格上方 `FormErrorSummary` 列出提交时的各行错误与看不见编辑器的行上的错误。
 * - 行身份 = Form.List 的 `key`(移行 / 删行不变),不另设 `rowKey`:按行值里的字段做身份,编辑那个字段会让行重挂。
 * - 编辑器身份 = 行 key + 列 `key`:宿主换一份同 key 的列对象,输入框不重挂(值、焦点都在);`editor` 闭包没变的列不重调;
 *   列仍请记忆化,依赖只放文案与列结构(如是否有币种列),行数据 / 选中的客户 / 查询结果由编辑器自己读(`Form.useWatch`、context)。
 * - 列宽:按值类型 `kind` 定宽;`fit` 按格内实际内容定宽(下拉取已选值与选项里最宽的),`grow` 按权重分余量(`editable-table-fit`)。
 * - 编辑器只画文字 / 行内动作(不是控件)的列给 `cell: "display"`:与只读值、同行输入框同在 32px 行。
 * - 规模:每格一个 antd 字段实体;约 200 行 × 5 列以内输入流畅,更多行请分组或改用列表页编辑。
 */

import { Form, type FormListFieldData, type FormListOperation } from "antd";
import { useCallback, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";

import { Icon } from "../icons/icon";
import { ConfirmAction } from "../primitives/confirm-action";
import { FormGridScope } from "../primitives/form-grid-frame";
import { listPrefixOf, toNamePath } from "../form-name-path";
import { Button } from "../primitives/button";
import { useDefaultLabels } from "../use-default-labels";
import { fixedWidthOfKind, minWidthOfKind, type ValueKind } from "../value-kind";
import { withCellClip } from "./cell-controls";
import { ClientTable } from "./client-table";
import { EMPTY_COLUMN_STATE } from "./column-state";
import { headerMinWidthOf } from "./node-text";
import { EditableCell, EditableContextProvider, EditableRowActions, type EditableContextValue } from "./editable-table-cells";
import { useGrid } from "./editable-table-grid";
import { SheetContextProvider, SummaryCell, isSummaryRow, outsideSummaries, summaryLabelCell, summaryRowProps, type TableRow } from "./editable-table-summary";
import { EditableErrorSummary } from "./editable-table-errors";
import { fitsContent, type ColumnSizes } from "./editable-table-fit";
import { EDITABLE_TABLE_LABEL_CATALOG, type EditableTableLabels } from "./editable-table-labels";
import { rowsOf, type FieldPath } from "./editable-table-model";
import { EditableSheet } from "./editable-table-sheet";
import { actionsWidthOf, useEditableSizing } from "./editable-table-sizing";
import { EditorHost, EditorSlots, useEditorsReady } from "./editable-table-slots";
import { useEditableState, type EditableState, type EditableStateOptions } from "./editable-table-state";
import type { EditableColumn, EditableRow, EditableTableMode, EditableTableProps } from "./editable-table-types";
import { useCardsMode } from "./table-cards-mode";
import type { ColumnKind, MobileColumn } from "./table-columns";
import type { TableSortable } from "./table-sortable";

/** 外层无名 Form.Item 只为拿字段上下文(Form.List 内带列表绝对路径),值变化不必重渲染。 */
const NEVER_UPDATE = () => false;

/** 内部动作列的 key:带命名空间,不与宿主的列 key 撞。 */
const ACTIONS_KEY = "editable:actions";

const CONTROL_SELECTOR = "input, textarea, select, button, [tabindex]:not([tabindex='-1'])";

/**
 * 表头的必填标记:星号在标题前,颜色 / 间隔同 `FieldLabel`(格内标签只给读屏,看得见的标签是表头)。
 * 包一层 `<span>` 而不是片段:rc-table 的测宽行会 `cloneElement(title, { ref: null })`,片段收到 `ref` 会报错。
 */
function headerTitle(title: ReactNode, required: boolean | undefined): ReactNode {
  if (!required) return title;
  return (
    <span data-part="header-title">
      <span aria-hidden="true" className="me-1 text-[rgb(var(--signal-ink))]" data-part="required-mark">
        *
      </span>
      {title}
    </span>
  );
}

/** 单元格 / 表头的列形态:选择器、单号、短下拉在表格里都是文字列。 */
function columnKindOf(kind: ValueKind | undefined): ColumnKind | undefined {
  return kind === "code" || kind === "select" || kind === "picker" ? "text" : kind;
}

/** 列自己的宽(显式 `width` > 值类型定宽)与弹性下限,未计表头需求。 */
function baseSizeOf<T extends object>(column: EditableColumn<T>): ColumnSizes {
  const width = column.width ?? fixedWidthOfKind(column.kind);
  return { width, minWidth: width === undefined ? minWidthOfKind(column.kind) : undefined };
}

/**
 * 每列的宽:显式 `width` > 值类型 `kind` 的定宽;弹性类型(选择器 / 文字)没有 `width`,只有下限,且不小于表头标题 + 必填星号所需宽度。
 * 定宽布局下没有 `width` 的列均分余量,所以每个弹性列都按各弹性列下限的最大值预留,谁也不会被挤到自己的下限以下。
 */
function columnSizesOf<T extends object>(columns: ReadonlyArray<EditableColumn<T>>): ColumnSizes[] {
  const sizes = columns.map((column) => {
    const headerMin = headerMinWidthOf(column);
    const base = baseSizeOf(column);
    const width = base.width !== undefined ? Math.max(base.width, headerMin) : undefined;
    const minWidth = base.minWidth !== undefined ? Math.max(base.minWidth, headerMin) : width === undefined && headerMin > 0 ? headerMin : undefined;
    return { width, minWidth };
  });
  const reserve = Math.max(0, ...sizes.map((size) => size.minWidth ?? 0));
  return sizes.map((size) => (size.minWidth === undefined ? size : { ...size, minWidth: reserve }));
}

/**
 * 每列都有宽(列自己的 `width` / 值类型定宽,或值类型下限,或 `fit` 按内容定宽)时用定宽布局;有列都没有时保持按内容撑宽。
 * 按表头抬宽之前的尺寸判断:表头需求只抬宽,不把「按内容撑宽」的列变成定宽。
 */
function isFixedLayout<T extends object>(columns: ReadonlyArray<EditableColumn<T>>): boolean {
  return columns.every((column) => {
    const size = baseSizeOf(column);
    return fitsContent(column) || size.width !== undefined || size.minWidth !== undefined;
  });
}

interface TableColumnsInput {
  actionsTitle: string;
  /** 行上「在下方插入」的文字(动作列要放得下它)。 */
  insertLabel: string | null;
  mode: EditableTableMode;
  withActions: boolean;
  /** 按权重算好的各列宽(`useEditableSizing`);`null` = 按值类型定宽(`columnSizesOf`)。 */
  sizes: ColumnSizes[] | null;
}

function tableColumns<T extends object>(columns: ReadonlyArray<EditableColumn<T>>, input: TableColumnsInput): MobileColumn<TableRow>[] {
  const { actionsTitle, mode, withActions } = input;
  const sizes = input.sizes ?? columnSizesOf(columns);
  // 编辑格 / 行动作格带裁剪标记:`table.css` 不裁剪编辑器与动作条(见 `cell-controls.ts`)。
  const cells: MobileColumn<TableRow>[] = columns.map((column, index) =>
    withCellClip<TableRow>(
      {
        key: column.key,
        title: headerTitle(column.title, column.required),
        headerText: column.headerText === undefined ? undefined : `${column.required ? "*" : ""}${column.headerText}`,
        ...sizes[index],
        align: column.align,
        fixed: column.fixed,
        mobile: column.mobile,
        kind: columnKindOf(column.kind),
        onCell: index === 0 ? summaryLabelCell : undefined,
        render: (_value: unknown, row: TableRow) =>
          isSummaryRow(row) ? <SummaryCell row={row} columnKey={column.key} first={index === 0} /> : <EditableCell column={column} row={row} />,
      },
      "editable",
    ),
  );
  const actions: MobileColumn<TableRow> = withCellClip<TableRow>(
    {
      key: ACTIONS_KEY,
      kind: "actions",
      // 行动作列与 `actionsColumn` 同一规矩:表头与单元格居中。
      align: "center",
      title: actionsTitle,
      width: actionsWidthOf(mode, actionsTitle, input.insertLabel),
      render: (_value: unknown, row: TableRow) => (isSummaryRow(row) ? null : <EditableRowActions row={row} />),
    },
    "actions",
  );
  return withActions ? [...cells, actions] : cells;
}

type BodyProps<T extends object> = EditableTableProps<T> & {
  fields: FormListFieldData[];
  ops: FormListOperation;
  listPath: FieldPath;
};

function addBlockedReason({ labels, state, mode }: EditableContextValue, max: number | undefined): string | undefined {
  if (!state.canAdd && max !== undefined) return labels.maxReached(max);
  if (mode === "row" && state.openRow) return labels.finishEditing;
  return undefined;
}

/**
 * Form.List 每次渲染都给新的 `fields` 数组:按 key / 下标签名换行记录,行没变时 ClientTable 拿到同一个数组。
 * 渲染期按 props 调整 state(React 的「由 props 派生 state」写法)。
 */
function useRows(fields: readonly FormListFieldData[]): EditableRow[] {
  const signature = fields.map((field) => `${field.key}:${field.name}`).join(",");
  const [cached, setCached] = useState(() => ({ signature, rows: rowsOf(fields) }));
  if (cached.signature === signature) return cached.rows;
  const next = { signature, rows: rowsOf(fields) };
  setCached(next);
  return next.rows;
}

/** 缺省是表格下方的虚线按钮;表格式(`quiet`)是紧贴表格末尾、整行宽的一条安静的行。 */
function AddButton({ context, max, quiet }: { context: EditableContextValue; max: number | undefined; quiet: boolean }) {
  const { labels, state, testId } = context;
  const reason = addBlockedReason(context, max);
  const look = quiet ? { variant: "ghost" as const, className: "-mt-2 w-full justify-start rounded-none border-x border-b border-hairline" } : { variant: "outline" as const, className: "self-start border-dashed" };
  return (
    <Button variant={look.variant} size="sm" className={look.className} data-part="editable-add" blockedReason={reason} onClick={state.add} testId={`${testId}-add`}>
      <Icon glyph="plus" />
      {labels.add}
    </Button>
  );
}

/** 删除确认(`removeConfirm`)。 */
function useRemoval(remove: (row: EditableRow) => void, confirm: boolean | undefined, canRemove: boolean) {
  const [pending, setPending] = useState<EditableRow | null>(null);
  // 确认框开着时宿主改了列表 / 抬高了 `minRows`,不再允许删除:收起确认(渲染期按 props 调整 state)。
  if (pending && !canRemove) setPending(null);
  const request = useCallback((row: EditableRow) => (confirm ? setPending(row) : remove(row)), [confirm, remove]);
  return { pending, request, close: () => setPending(null) };
}

interface RemoveConfirmProps {
  removal: ReturnType<typeof useRemoval>;
  context: EditableContextValue;
  locale: EditableTableProps<object>["locale"];
}

function RemoveConfirm({ removal, context, locale, rows }: RemoveConfirmProps & { rows: readonly EditableRow[] }) {
  const { labels, state, testId } = context;
  const row = removal.pending;
  // 行号按当前行算:确认框开着时宿主可能改了列表(删除也按行身份找当前下标)。
  const current = row ? rows.find((candidate) => candidate.key === row.key) : undefined;
  return (
    <ConfirmAction
      open={row !== null}
      onClose={removal.close}
      title={current ? labels.removeTitle(current.index + 1) : ""}
      labels={{ confirm: labels.remove }}
      locale={locale}
      onConfirm={() => {
        if (row) state.remove(row);
      }}
      testId={`${testId}-remove-confirm`}
    />
  );
}

/** 打开编辑(行模式)/ 逐格模式添加后,焦点移到这一行第一个编辑器。 */
function useRowFocus(rootRef: RefObject<HTMLElement | null>, state: EditableState) {
  const { focusKey, focused } = state;
  useLayoutEffect(() => {
    if (focusKey === null) return;
    const cells = rootRef.current?.querySelectorAll<HTMLElement>(`[data-editable-cell^="${focusKey}:"]`) ?? [];
    const target = Array.from(cells, (cell) => cell.querySelector<HTMLElement>(CONTROL_SELECTOR)).find(Boolean);
    target?.focus();
    focused();
  });
}

/**
 * 动作经 ref 转到最新一次渲染的实现、身份不变,状态字段变了才换对象:context 没变时单元格 / 行动作不重渲染
 * (宿主在 `onValuesChange` 里 `setFieldValue` 算金额时,不必每次击键重渲染整张表)。
 */
function useStableState(state: EditableState): EditableState {
  const latest = useRef(state);
  latest.current = state;
  const actions = useMemo(
    () => ({
      focused: () => latest.current.focused(),
      open: (row: EditableRow) => latest.current.open(row),
      save: () => latest.current.save(),
      cancel: () => latest.current.cancel(),
      add: () => latest.current.add(),
      insertAfter: (index: number, values?: object) => latest.current.insertAfter(index, values),
      remove: (row: EditableRow) => latest.current.remove(row),
      move: (fromKey: string, toKey: string) => latest.current.move(fromKey, toKey),
      moveIndex: (from: number, to: number) => latest.current.moveIndex(from, to),
    }),
    [],
  );
  const { openRow, canAdd, canRemove, saving, focusKey } = state;
  return useMemo(() => ({ ...actions, openRow, canAdd, canRemove, saving, focusKey }), [actions, openRow, canAdd, canRemove, saving, focusKey]);
}

/** `actionsRef`:把插入 / 移行交给表格外的宿主(工具条、分组整理面板),与 `useEditableTableActions()` 同一组动作。 */
function useExposedActions(ref: EditableTableProps<object>["actionsRef"], state: EditableState): void {
  const { insertAfter, moveIndex } = state;
  useImperativeHandle(ref, () => ({ insertBelow: (index: number, values?: object) => insertAfter(index, values), move: moveIndex }), [insertAfter, moveIndex]);
}

/** 有错误的行 key(错误汇总报上来);集合没变时保持同一个对象。 */
function useErrorKeys() {
  const [errorKeys, setErrorKeys] = useState<ReadonlySet<number>>(() => new Set());
  const report = useCallback((keys: ReadonlySet<number>) => {
    setErrorKeys((current) => (current.size === keys.size && [...keys].every((key) => current.has(key)) ? current : keys));
  }, []);
  return { errorKeys, report };
}

/** 表格列与布局;目录模式的桌面逐格表格里没有可做的动作(不能增删),不留空的动作列(`withActions`)。 */
function useTableLayout<T extends object>(source: ReadonlyArray<EditableColumn<T>>, { actionsTitle, insertLabel, mode, withActions, sizes }: TableColumnsInput) {
  const columns = useMemo(() => tableColumns(source, { actionsTitle, insertLabel, mode, withActions, sizes }), [source, actionsTitle, insertLabel, mode, withActions, sizes]);
  const fixedLayout = useMemo(() => isFixedLayout(source), [source]);
  const columnOrder = useMemo(() => source.map((column) => column.key), [source]);
  return { columns, fixedLayout, columnOrder };
}

function sortableOf(enabled: boolean | undefined, state: EditableState, mode: EditableTableMode, finishEditing: string): TableSortable | undefined {
  if (!enabled) return undefined;
  return { onReorder: state.move, disabled: mode === "row" && state.openRow !== null, disabledReason: finishEditing, constrain: outsideSummaries };
}

interface ListOnlyOptions {
  sortable: boolean | undefined;
  removeConfirm: boolean | undefined;
  /** 行上「在下方插入」的文字;`null` = 没有。 */
  insertLabel: string | null;
  /** 粘贴时最多填到几行(含已有行);0 = 不加行。 */
  limit: number;
}

function insertLabelOf(insertBelow: boolean | string | undefined, labels: EditableTableLabels): string | null {
  if (typeof insertBelow === "string") return insertBelow;
  return insertBelow ? labels.insertBelow : null;
}

/** 目录模式在运行期也忽略排序、删除确认与插入(类型已禁止同用,这里兜住 `as` 绕过的宿主)。 */
function listOnlyOptions<T extends object>(props: EditableTableProps<T>, labels: EditableTableLabels): ListOnlyOptions {
  if (props.catalog === true) return { sortable: undefined, removeConfirm: undefined, insertLabel: null, limit: 0 };
  return { sortable: props.sortable, removeConfirm: props.removeConfirm, insertLabel: insertLabelOf(props.insertBelow, labels), limit: props.max ?? Number.POSITIVE_INFINITY };
}

/** 新行的初始值与插入锚点的分组键(交给编辑状态;按 object 记录型传,状态不读行类型)。 */
function rowFactory<T extends object>(props: EditableTableProps<T>): Pick<EditableStateOptions, "newRow" | "groupOf"> {
  return { newRow: props.newRow as EditableStateOptions["newRow"], groupOf: props.summary?.groupBy as EditableStateOptions["groupOf"] };
}

/** 动作列:明细模式总有(删除);目录模式只在行模式 / 手机卡片(要打开编辑)时有。 */
function hasActionsColumn(catalog: boolean, mode: EditableTableMode, cards: boolean): boolean {
  return !catalog || mode === "row" || cards;
}

function EditableTableBody<T extends object>(props: BodyProps<T>) {
  const { testId, mode = "cell", listPath } = props;
  const catalog = props.catalog === true;
  const labels = useDefaultLabels(EDITABLE_TABLE_LABEL_CATALOG, props.labels, props.locale);
  const form = Form.useFormInstance();
  const rows = useRows(props.fields);
  const cards = useCardsMode(props.mobile);
  const state = useStableState(useEditableState({ form, listPath, rows, ops: props.ops, mode, cards, catalog, max: props.max, minRows: props.minRows ?? 0, ...rowFactory(props) }));
  useExposedActions(props.actionsRef as EditableTableProps<object>["actionsRef"], state);
  const listOnly = listOnlyOptions(props, labels);
  const removal = useRemoval(state.remove, listOnly.removeConfirm, state.canRemove);
  const idPrefix = useId().replace(/[^\w-]/g, "");
  const rootRef = useRef<HTMLDivElement>(null);
  const [slots] = useState(() => new EditorSlots());
  const { errorKeys, report } = useErrorKeys();
  const editorsReady = useEditorsReady();
  useRowFocus(rootRef, state);
  const requestRemove = removal.request;
  const { insertLabel } = listOnly;
  const max = props.max;
  const context = useMemo<EditableContextValue>(
    () => ({ testId, labels, listPath, mode, cards, state, idPrefix, slots, editorsReady, errorKeys, requestRemove, insertLabel, max }),
    [testId, labels, listPath, mode, cards, state, idPrefix, slots, editorsReady, errorKeys, requestRemove, insertLabel, max],
  );
  const withActions = hasActionsColumn(catalog, mode, cards);
  const sizing = useEditableSizing({ rootRef, columns: props.columns, rows, cards, actions: { shown: withActions, mode, title: labels.actions, insertLabel }, sortable: listOnly.sortable === true });
  const { columns, fixedLayout, columnOrder } = useTableLayout(props.columns, { actionsTitle: labels.actions, insertLabel, mode, withActions, sizes: sizing.sizes });
  const grid = useGrid({ rootRef, form, ops: props.ops, listPath, rows, columns: props.columns, variant: props.variant, summary: props.summary, cards, limit: listOnly.limit, newRow: props.newRow, labels, density: props.density });
  const sortable = sortableOf(listOnly.sortable, state, mode, labels.finishEditing);
  const sheet = grid.sheetContext.variant === "sheet";
  return (
    <EditableContextProvider value={context}>
      <SheetContextProvider value={grid.sheetContext}>
        <div ref={rootRef} className="eui-editable-table flex min-w-0 flex-col gap-2" {...rootAttributes(mode, catalog, grid.sheetContext.variant)} style={grid.style} data-test-id={testId} {...grid.handlers}>
          <EditableErrorSummary rootRef={rootRef} rows={rows} columnOrder={columnOrder} motion={props.motion} summary={props.errorSummary !== false} onErrorRows={report} />
          <ClientTable<TableRow>
            testId={`${testId}-table`}
            rowKey="key"
            columns={columns}
            fixedLayout={fixedLayout}
            // 明细表的列宽由编辑器算定:不接 `TableColumnDefaultsProvider`(没有拖柄、不读写列状态存储)。
            resizableColumns={false}
            columnState={EMPTY_COLUMN_STATE}
            rows={grid.tableRows}
            onRow={summaryRowProps}
            pagination={false}
            mobile={props.mobile}
            density={grid.density}
            sticky={grid.sticky}
            empty={props.empty}
            labels={props.tableLabels}
            locale={props.locale}
            sortable={sortable}
          />
          {catalog ? null : <AddButton context={context} max={props.max} quiet={sheet && !cards} />}
          {cards ? <EditableSheet columns={props.columns} motion={props.motion} /> : null}
          {listOnly.removeConfirm ? <RemoveConfirm removal={removal} context={context} locale={props.locale} rows={rows} /> : null}
          <EditorHost slots={slots} rows={rows} columns={props.columns} cards={cards} mounted={editorsReady} reports={sizing.reports} fitKeys={sizing.fitKeys} controlVariant={grid.controlVariant} />
          {grid.janitor}
        </div>
      </SheetContextProvider>
    </EditableContextProvider>
  );
}

/** 根节点上的版式标记:编辑方式、目录模式、外观(`table.css` 按它们认)。 */
function rootAttributes(mode: EditableTableMode, catalog: boolean, variant: string): Record<string, string | undefined> {
  return { "data-editable-mode": mode, "data-editable-catalog": catalog ? "true" : undefined, "data-editable-variant": variant };
}

export function EditableTable<T extends object>(props: EditableTableProps<T>) {
  const path = toNamePath(props.name);
  // 表格放在 FormSection / FormGrid 里时,格内 FormField 不是栅格格子:重置栅格作用域,不带标签带。
  return (
    <FormGridScope value={false}>
      <Form.List name={path.length === 1 ? path[0] : path}>
        {(fields, ops) => (
          <Form.Item noStyle shouldUpdate={NEVER_UPDATE}>
            {(context) => <EditableTableBody {...props} fields={fields} ops={ops} listPath={listPrefixOf(context)} />}
          </Form.Item>
        )}
      </Form.List>
    </FormGridScope>
  );
}
