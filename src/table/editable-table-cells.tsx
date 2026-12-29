"use client";

/**
 * `EditableTable` 的单元格与行动作。列的 `render` 只放这里的组件,编辑状态经 context 读:
 * 打开 / 收起一行不必重建列(rc-table 记忆化的行照样随 context 更新)。
 *
 * 编辑器整张表只挂一份(`editable-table-slots`):单元格里只放落位,桌面看得见(行模式未编辑的行隐藏着);
 * 手机卡片里没有落位(编辑器停在隐藏的停放区或编辑面板里)。隐藏的编辑器规则照常注册,整表提交照样校验所有行。
 * 格内标签只给读屏:编辑器宿主经 `FieldLabelPlacementProvider` 给 Field `"hidden"` 版式。
 */

import { Form } from "antd";
import { createContext, useContext, useMemo, type ReactNode } from "react";

import { useSheetContext } from "./editable-table-summary";

import { Button } from "../primitives/button";
import { isNumericValueKind } from "../value-kind";
import { cellAnchor, valueAt, type FieldPath } from "./editable-table-model";
import { EditorSlot, type EditorSlots } from "./editable-table-slots";
import type { EditableState } from "./editable-table-state";
import type { EditableColumn, EditableRow, EditableTableMode } from "./editable-table-types";
import type { EditableTableLabels } from "./editable-table-labels";
import { EMPTY_PLACEHOLDER } from "./table-cards-columns";

export interface EditableContextValue {
  testId: string;
  labels: EditableTableLabels;
  listPath: FieldPath;
  mode: EditableTableMode;
  cards: boolean;
  state: EditableState;
  /** 行动作按钮 id 的前缀(错误汇总的落点:看不见编辑器的行落到「编辑」,没有可聚焦控件的行落到「删除」)。 */
  idPrefix: string;
  slots: EditorSlots;
  /** 编辑器已挂上(`useEditorsReady`):服务端渲染 / 水合首帧为 false,单元格先显示值。 */
  editorsReady: boolean;
  /** 当前有错误的行 key(「编辑」按钮带错误标记)。 */
  errorKeys: ReadonlySet<number>;
  /** 删除:开了 `removeConfirm` 时先确认。 */
  requestRemove: (row: EditableRow) => void;
  /** 行上「在下方插入」的按钮文字(`insertBelow`);`null` = 没有这个动作。 */
  insertLabel: string | null;
  /** 最多几行(插入受阻的原因用)。 */
  max: number | undefined;
}

const EditableContext = createContext<EditableContextValue | null>(null);

export const EditableContextProvider = EditableContext.Provider;

export function useEditableContext(): EditableContextValue {
  const context = useContext(EditableContext);
  if (!context) throw new Error("EditableTable cells must render inside EditableTable");
  return context;
}

export interface EditableTableActions<T extends object> {
  /** 在第 `index` 行(从 0 起,编辑器 / `render` 拿到的下标)后面插入一行;`values` 缺省 `newRow()`。到 `max` 时不插。 */
  insertBelow: (index: number, values?: Partial<T>) => void;
  /**
   * 把第 `from` 行移到第 `to` 行的位置(从 0 起;经 Form.List `move`):行 key 不变,所以编辑器、焦点、字段错误与粘贴拒收标记都跟着行走。
   * 下标越界或目录模式时不动。
   */
  move: (from: number, to: number) => void;
}

/**
 * 在编辑器 / 列 `render` 里(表格内)拿表格动作:如分组旁的「+」在这一组末行下方插入。
 *
 *   const { insertBelow } = useEditableTableActions<Line>();
 *   <Button onClick={() => insertBelow(index, { section })}>+</Button>
 */
export function useEditableTableActions<T extends object>(): EditableTableActions<T> {
  const { insertAfter, moveIndex } = useEditableContext().state;
  return useMemo(() => ({ insertBelow: (index: number, values?: Partial<T>) => insertAfter(index, values), move: moveIndex }), [insertAfter, moveIndex]);
}

/** 编辑器在表格单元格里看得见:桌面逐格模式,或行模式的编辑行。 */
export function editorVisible(context: EditableContextValue, rowKey: number): boolean {
  if (context.cards) return false;
  return context.mode === "cell" || context.state.openRow?.key === rowKey;
}

/** 编辑器在手机编辑面板里(打开的行)。 */
export function editorInSheet(context: Pick<EditableContextValue, "cards" | "state">, rowKey: number): boolean {
  return context.cards && context.state.openRow?.key === rowKey;
}

export function editButtonId(context: Pick<EditableContextValue, "idPrefix">, rowKey: number): string {
  return `${context.idPrefix}-edit-${rowKey}`;
}

export function removeButtonId(context: Pick<EditableContextValue, "idPrefix">, rowKey: number): string {
  return `${context.idPrefix}-remove-${rowKey}`;
}

function displayText(value: unknown): ReactNode {
  if (typeof value === "string") return value.trim() ? value : EMPTY_PLACEHOLDER;
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  return EMPTY_PLACEHOLDER;
}

/**
 * 非编辑态的显示:只在本行的值变化时重渲染。桌面表格里每行文字单行省略(`*:` 让「编码在上、名称在下」这类块级子元素
 * 各自一行、各自省略,不被压成一行);截断时悬浮全文由表体单元格按 DOM 实测给(`cell-overflow-title`)。
 */
function CellValue<T extends object>({ column, row }: { column: EditableColumn<T>; row: EditableRow }) {
  const { listPath, cards } = useEditableContext();
  const rowPath = [...listPath, row.name];
  return (
    <Form.Item noStyle shouldUpdate={(prev, next) => valueAt(prev, rowPath) !== valueAt(next, rowPath)}>
      {(form) => {
        const values = (form.getFieldValue(rowPath) ?? {}) as T;
        const value = (values as Record<string, unknown>)[column.key];
        const rendered = column.render ? column.render(value, values, row.index) : displayText(value);
        if (cards) return rendered;
        return (
          <span className="block min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap *:overflow-hidden *:text-ellipsis" data-part="cell-text">
            {rendered}
          </span>
        );
      }}
    </Form.Item>
  );
}

/** 只读值行是 flex,单元格的 `text-align` 管不到它:按列的 `align` 排(金额右对齐)。 */
const CELL_JUSTIFY: Record<NonNullable<EditableColumn<object>["align"]>, string> = {
  left: "justify-start text-left",
  center: "justify-center text-center",
  right: "justify-end text-right",
};

/**
 * 逐格编辑(`mode="cell"`)的表格形态里,同一行一直有输入框:只读值与行动作都占一个控件高(32px,`CONTROL.height`)并垂直居中,
 * 表体格顶对齐时与同行输入框文字同一条线。行模式的只读行、手机卡片不垫高(保持原行高)。
 */
function hasControlLine(context: Pick<EditableContextValue, "cards" | "mode">): boolean {
  return !context.cards && context.mode === "cell";
}

function CellDisplay<T extends object>({ line, column, row }: { line: boolean; column: EditableColumn<T>; row: EditableRow }) {
  if (!line) return <CellValue column={column} row={row} />;
  return (
    <div className={displayLineClass(column)} data-part="editable-cell-value">
      <CellValue column={column} row={row} />
    </div>
  );
}

/** 显示格(`cell: "display"`)的值行盒,与 `CellDisplay` 同一条 32px 线。 */
function displayLineClass<T extends object>(column: EditableColumn<T>): string {
  return `flex min-h-8 min-w-0 overflow-hidden items-center ${CELL_JUSTIFY[column.align ?? "left"]}`;
}

/**
 * 表格单元格里编辑器落位的版式。显示格(`cell: "display"`)看得见时占一个控件高并垂直居中:落位只在有控件的行里看得见
 * (逐格模式、行模式的编辑行),所以不看 `hasControlLine`。控件格保持顶对齐:`FormField` 下方出提示 / 说明时控件不跟着居中(校验错误在格内浮出,不占高)。
 * 藏着的落位不加 `flex`(`display` 会压过 `hidden` 属性);编辑器还没挂上时(服务端渲染 / 水合首帧)落位是空的、旁边的
 * `CellDisplay` 已占 32px,也不加,行高不翻倍再跳回。
 */
function slotClass<T extends object>(column: EditableColumn<T>, shown: boolean): string {
  return shown && column.cell === "display" ? displayLineClass(column) : "min-w-0";
}

interface CellProps<T extends object> {
  column: EditableColumn<T>;
  row: EditableRow;
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === "string" && value.trim() === "");
}

function rowRecord(store: unknown, path: FieldPath): Record<string, unknown> {
  const value = valueAt(store, path);
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/** `repeat: false` 的格与上一行(同一分组)值相同且不为空:平时留空(`data-repeat="same"`,`table.css` 只调透明度,不重挂)。 */
function sameAsAbove(store: unknown, listPath: FieldPath, row: EditableRow, key: string, groupBy: ((row: object) => string) | undefined): boolean {
  if (row.name === 0) return false;
  const current = rowRecord(store, [...listPath, row.name]);
  const above = rowRecord(store, [...listPath, row.name - 1]);
  if (isBlank(current[key])) return false;
  if (groupBy && groupBy(above) !== groupBy(current)) return false;
  return JSON.stringify(current[key]) === JSON.stringify(above[key]);
}

/** 值变化时只在「是否同上」翻转时重渲染这一格;结果在渲染期从表单 store 读(首帧即正确)。 */
function RepeatCell<T extends object>({ column, row }: CellProps<T>) {
  const form = Form.useFormInstance();
  const { listPath } = useEditableContext();
  const groupBy = useSheetContext().summary?.groupBy;
  const same = (store: unknown) => sameAsAbove(store, listPath, row, column.key, groupBy);
  Form.useWatch((values: unknown) => same(values), { form, preserve: true });
  return <CellFrame column={column} row={row} repeat={same(form.getFieldsValue(true)) ? "same" : undefined} />;
}

export function EditableCell<T extends object>({ column, row }: CellProps<T>) {
  return column.repeat === false ? <RepeatCell column={column} row={row} /> : <CellFrame column={column} row={row} />;
}

/** 编辑器文字的对齐:列 `align` 优先,数字类默认右对齐(表格式外观按 `data-align` 让输入框文字与表头、合计对齐)。 */
function editorAlignOf<T extends object>(column: EditableColumn<T>): "left" | "center" | "right" | undefined {
  if (column.align) return column.align;
  return isNumericValueKind(column.kind) ? "right" : undefined;
}

function CellFrame<T extends object>({ column, row, repeat }: CellProps<T> & { repeat?: "same" }) {
  const context = useEditableContext();
  const visible = editorVisible(context, row.key);
  const anchor = cellAnchor(row.key, column.key);
  return (
    <div className="min-w-0" data-part="editable-cell" data-editable-cell={anchor} data-repeat={repeat} data-align={editorAlignOf(column)} data-test-id={`${context.testId}-row-${row.index}-cell-${column.key}`}>
      {column.editor && !context.cards ? <EditorSlot slots={context.slots} id={anchor} hidden={!visible} className={slotClass(column, visible && context.editorsReady)} display={column.cell === "display"} /> : null}
      {visible && column.editor && context.editorsReady ? null : <CellDisplay line={hasControlLine(context)} column={column} row={row} />}
    </div>
  );
}

interface RowButtonProps {
  label: string;
  row: EditableRow;
  part: "edit" | "save" | "cancel" | "remove" | "insert";
  onClick: () => void;
  blockedReason?: string;
  id?: string;
  /** 行动作一律文字链接(强调由位置决定);删除为 `ghost-danger`。 */
  variant?: "link" | "ghost-danger";
  busy?: boolean;
  /** 这一行有错误(编辑器看不见时提示「编辑」)。 */
  invalid?: boolean;
}

function RowButton({ label, row, part, onClick, blockedReason, id, variant = "link", busy, invalid }: RowButtonProps) {
  const { testId, labels } = useEditableContext();
  const name = labels.rowAction(label, row.index + 1);
  return (
    <Button
      id={id}
      variant={variant}
      size="xs"
      aria-label={invalid ? labels.rowInvalid(name) : name}
      blockedReason={blockedReason}
      busy={busy}
      onClick={onClick}
      testId={`${testId}-row-${row.index}-${part}`}
    >
      {invalid ? <span aria-hidden="true" className="size-1.5 rounded-full bg-[rgb(var(--signal))]" data-part="row-invalid" /> : null}
      {label}
    </Button>
  );
}

/** 行动作条:在居中的操作列里水平居中;逐格编辑时占一个控件高(32px)并垂直居中,与顶对齐的同行输入框对齐(见 `hasControlLine`)。 */
function rowActionsClass(context: Pick<EditableContextValue, "cards" | "mode">): string {
  return hasControlLine(context) ? "flex min-h-8 items-center justify-center-safe gap-1" : "flex items-center justify-center-safe gap-1";
}

/** 「在下方插入」:有行在编辑(行模式)或到了 `max` 时受阻并说明原因。 */
function InsertButton({ row, label }: { row: EditableRow; label: string }) {
  const { labels, state, max } = useEditableContext();
  const full = !state.canAdd && max !== undefined ? labels.maxReached(max) : undefined;
  const blocked = state.openRow ? labels.finishEditing : full;
  return <RowButton label={label} row={row} part="insert" onClick={() => state.insertAfter(row.index)} blockedReason={blocked} />;
}

/** 行动作:行模式的编辑行是「保存 / 取消」;需要打开编辑的形态(行模式、手机卡片)有「编辑」;可插入时有「在下方插入」;都有「删除」。 */
export function EditableRowActions({ row }: { row: EditableRow }) {
  const context = useEditableContext();
  const { labels, state } = context;
  const editing = !context.cards && context.mode === "row" && state.openRow?.key === row.key;
  if (editing) {
    return (
      <div className={rowActionsClass(context)} data-part="row-actions">
        <RowButton label={labels.save} row={row} part="save" busy={state.saving} onClick={() => void state.save()} />
        <RowButton label={labels.cancel} row={row} part="cancel" onClick={state.cancel} />
      </div>
    );
  }
  const opens = context.cards || context.mode === "row";
  const blocked = state.openRow ? labels.finishEditing : undefined;
  return (
    <div className={rowActionsClass(context)} data-part="row-actions">
      {opens ? (
        <RowButton
          id={editButtonId(context, row.key)}
          label={labels.edit}
          row={row}
          part="edit"
          invalid={context.errorKeys.has(row.key)}
          onClick={() => state.open(row)}
          blockedReason={blocked}
        />
      ) : null}
      {context.insertLabel ? <InsertButton row={row} label={context.insertLabel} /> : null}
      {state.canRemove ? (
        <RowButton id={removeButtonId(context, row.key)} label={labels.remove} row={row} part="remove" variant="ghost-danger" onClick={() => context.requestRemove(row)} />
      ) : null}
    </div>
  );
}
