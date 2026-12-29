/**
 * `EditableTable` 的纯函数:路径、取值、按行筛错误。不依赖 React。
 */
import type { FormListFieldData } from "antd";

import type { FormNamePath } from "../form-name-path";
import type { EditableRow } from "./editable-table-types";

export type FieldPath = FormNamePath;

export interface FieldErrorState {
  name: FieldPath;
  errors: string[];
  warnings: string[];
}

/** 汇总里的一条行错误。 */
export interface RowErrorEntry {
  /** 路径拼接(按下标,移行后会变);查控件 id 用。 */
  id: string;
  /** 行身份键:行 key + 行内子路径(移行 / 删上面的行不变);提交快照按它记。 */
  key: string;
  /** 行内子路径(行下标之后的段)。 */
  sub: (string | number)[];
  /** 字段绝对路径。 */
  name: FieldPath;
  rowKey: number;
  index: number;
  /** 行内第一段字段名(列 key);更深的路径只取第一段。 */
  column: string;
  message: string;
}

export function rowsOf(fields: readonly FormListFieldData[]): EditableRow[] {
  return fields.map((field, index) => ({ key: field.key, name: field.name, index }));
}

/** 按路径从表单值里取值(`getFieldsValue` 的结果或 shouldUpdate 的 prev / cur)。 */
export function valueAt(store: unknown, path: readonly (string | number)[]): unknown {
  let current = store;
  for (const segment of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string | number, unknown>)[segment];
  }
  return current;
}

function startsWith(path: readonly (string | number)[], prefix: readonly (string | number)[]): boolean {
  return prefix.length <= path.length && prefix.every((segment, index) => String(path[index]) === String(segment));
}

/** 某一前缀下有错误(或警告)的字段;用于搬动编辑器前后保留错误、取消时清错。 */
export function errorsUnder(all: readonly FieldErrorState[], prefix: readonly (string | number)[]): FieldErrorState[] {
  return all.filter((state) => startsWith(state.name, prefix) && (state.errors.length > 0 || state.warnings.length > 0));
}

/** 本列表各行的错误,按行号、再按列的顺序;同一路径只取一条。 */
export function rowErrorsOf(
  all: readonly FieldErrorState[],
  listPath: readonly (string | number)[],
  rows: readonly EditableRow[],
  columnOrder: readonly string[],
): RowErrorEntry[] {
  const byName = new Map(rows.map((row) => [row.name, row]));
  const entries = new Map<string, RowErrorEntry>();
  for (const state of all) {
    if (state.errors.length === 0 || !startsWith(state.name, listPath)) continue;
    const row = byName.get(Number(state.name[listPath.length]));
    const id = state.name.join(".");
    if (!row || entries.has(id)) continue;
    const sub = state.name.slice(listPath.length + 1);
    const column = String(sub[0] ?? "");
    const key = rowFieldKey(row.key, sub);
    entries.set(id, { id, key, sub, name: state.name, rowKey: row.key, index: row.index, column, message: state.errors[0] });
  }
  const rank = (column: string) => (columnOrder.indexOf(column) + columnOrder.length + 1) % (columnOrder.length + 1);
  return [...entries.values()].sort((a, b) => a.index - b.index || rank(a.column) - rank(b.column));
}

/** 单元格容器上的定位属性值(查控件 id 用),也是这一格编辑器的身份(行 key + 列 key)。 */
export function cellAnchor(rowKey: number, column: string): string {
  return `${rowKey}:${column}`;
}

/** 行身份 + 行内子路径:移行、删别的行时不变。 */
export function rowFieldKey(rowKey: number, sub: readonly (string | number)[]): string {
  return `${rowKey}:${sub.join(".")}`;
}

/** 拖拽排序回调的 key(`String(rowKey)`)→ 当前下标。 */
export function indexOfKey(rows: readonly EditableRow[], key: string): number {
  return rows.findIndex((row) => String(row.key) === key);
}
