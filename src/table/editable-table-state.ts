"use client";

/**
 * `EditableTable` 的编辑状态:当前打开的行(行模式的编辑行 / 手机编辑面板的行)、快照、增删移、焦点请求。
 *
 * - 行模式:「编辑」记下这一行的值作快照并把焦点移到这一行第一个编辑器;「保存」只校验这一行
 *   (`validateFields([行路径], { recursive: true })`,校验中按钮 `busy`),通过才收起;
 *   「取消」写回快照并清掉这一行的错误,新加的行取消 = 删掉。
 * - 编辑器整张表只挂一份(`editable-table-slots`),打开 / 收起只搬落位,错误不必另行搬运。
 * - 添加 / 在某行下方插入:行模式 / 手机卡片下新行直接打开;逐格模式焦点进新行第一个编辑器;到 `max` 时不加;目录模式不能添加 / 删除 / 移动。
 * - 删除按行身份(`key`)在执行时找当前下标:确认框开着时宿主改了列表也不会删错行。
 */

import type { FormInstance, FormListOperation } from "antd";
import { useLayoutEffect, useRef, useState } from "react";

import { errorsUnder, indexOfKey, valueAt, type FieldErrorState, type FieldPath } from "./editable-table-model";
import type { EditableRow, EditableTableMode, NewRowAnchor } from "./editable-table-types";

interface OpenRow {
  key: number;
  /** 打开时的行值(取消时写回);新加的行为 `isNew`。 */
  snapshot: unknown;
  isNew: boolean;
}

export interface EditableStateOptions {
  form: FormInstance;
  listPath: FieldPath;
  rows: readonly EditableRow[];
  ops: FormListOperation;
  mode: EditableTableMode;
  cards: boolean;
  /** 目录模式:行集合固定,不能添加 / 删除 / 移动。 */
  catalog: boolean;
  max: number | undefined;
  minRows: number;
  newRow: ((anchor?: NewRowAnchor<object>) => object) | undefined;
  /** 分组键(`summary.groupBy`):插入时交给 `newRow` 的锚点。 */
  groupOf?: (row: object) => string;
}

export interface EditableState {
  /** 打开的行(行模式的编辑行 / 手机编辑面板的行)。 */
  openRow: EditableRow | null;
  canAdd: boolean;
  /** 行数多于 `minRows`:行上才有「删除」。 */
  canRemove: boolean;
  /** 「保存」/「完成」的校验进行中。 */
  saving: boolean;
  /** 待聚焦的行 key(打开编辑 / 逐格模式添加后);聚焦后 `focused()` 清掉。 */
  focusKey: number | null;
  focused: () => void;
  open: (row: EditableRow) => void;
  /** 校验打开的行,通过后收起。 */
  save: () => Promise<void>;
  /** 行模式写回快照(新行删掉);逐格模式只收起面板。 */
  cancel: () => void;
  add: () => void;
  /** 在第 `index` 行后面插入一行(`values` 缺省 `newRow()`),焦点进新行;到 `max` 不插。 */
  insertAfter: (index: number, values?: object) => void;
  remove: (row: EditableRow) => void;
  move: (fromKey: string, toKey: string) => void;
  /** 按下标移行(Form.List `move`:行 key、编辑器、焦点跟着行走);下标越界或目录模式不动。 */
  moveIndex: (from: number, to: number) => void;
}

/** 新加的行出现在 `rows` 里以后再处理(Form.List 的 add 不返回 key)。 */
function usePendingRow(rows: readonly EditableRow[], onFound: (row: EditableRow) => void) {
  const [pending, setPending] = useState<number | null>(null);
  if (pending !== null && rows[pending]) {
    setPending(null);
    onFound(rows[pending]);
  }
  return setPending;
}

function useSaving() {
  const [saving, setSaving] = useState(false);
  const run = async (validate: () => Promise<unknown>): Promise<boolean> => {
    setSaving(true);
    try {
      await validate();
      return true;
    } catch {
      // 校验没过:错误已显示在字段上,行保持打开。
      return false;
    } finally {
      setSaving(false);
    }
  };
  return { saving, run };
}

/** 「在下方插入」的锚点:那一行当前的值、下标与分组键。 */
function anchorOf(options: EditableStateOptions, index: number): NewRowAnchor<object> | undefined {
  const row = options.rows[index];
  if (!row) return undefined;
  const raw = valueAt(options.form.getFieldsValue(true), [...options.listPath, row.name]);
  const value = raw !== null && typeof raw === "object" ? raw : {};
  return { row: value, index, group: options.groupOf ? options.groupOf(value) : null };
}

/**
 * 移行时保住焦点:浏览器搬动含焦点元素的 DOM 时会让它失焦。移行前记下焦点元素,下一次提交后它若还在文档里却没了焦点,就还给它。
 */
function useKeepFocus(): () => void {
  const pending = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const element = pending.current;
    if (!element) return;
    pending.current = null;
    if (element.isConnected && document.activeElement !== element) element.focus({ preventScroll: true });
  });
  return () => {
    pending.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  };
}

function clearRowErrors(form: FormInstance, path: FieldPath) {
  const stale = errorsUnder(form.getFieldsError() as unknown as FieldErrorState[], path);
  if (stale.length > 0) form.setFields(stale.map((state) => ({ name: state.name, errors: [], warnings: [] })));
}

export function useEditableState(options: EditableStateOptions): EditableState {
  const { form, listPath, rows, ops, mode, cards, catalog, max, minRows } = options;
  const [openState, setOpenState] = useState<OpenRow | null>(null);
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const openRow = openState ? (rows.find((row) => row.key === openState.key) ?? null) : null;
  const pathOf = (row: EditableRow): FieldPath => [...listPath, row.name];
  const { saving, run } = useSaving();
  const keepFocus = useKeepFocus();
  const opensRows = mode === "row" || cards;

  // 打开的行被宿主删掉(重置表单等)就收起。
  if (openState && !openRow) setOpenState(null);

  const setPending = usePendingRow(rows, (row) => {
    if (opensRows) setOpenState({ key: row.key, snapshot: undefined, isNew: true });
    if (!cards) setFocusKey(row.key);
  });
  const canAdd = !catalog && (max === undefined || rows.length < max);
  const canRemove = !catalog && rows.length > minRows;

  return {
    openRow,
    canAdd,
    canRemove,
    saving,
    focusKey,
    focused: () => setFocusKey(null),
    open: (row) => {
      setOpenState({ key: row.key, snapshot: form.getFieldValue(pathOf(row)), isNew: false });
      if (!cards) setFocusKey(row.key);
    },
    save: async () => {
      if (!openRow || saving) return;
      const path = pathOf(openRow);
      if (await run(() => form.validateFields([path], { recursive: true }))) setOpenState(null);
    },
    cancel: () => {
      if (!openRow || !openState) return;
      if (mode === "row") {
        clearRowErrors(form, pathOf(openRow));
        if (openState.isNew) ops.remove(openRow.name);
        else form.setFieldValue(pathOf(openRow), openState.snapshot);
      }
      setOpenState(null);
    },
    add: () => {
      if (!canAdd) return;
      ops.add(options.newRow?.() ?? {});
      setPending(rows.length);
    },
    insertAfter: (index, values) => {
      if (!canAdd) return;
      const at = Math.min(Math.max(index + 1, 0), rows.length);
      ops.add(values ?? options.newRow?.(anchorOf(options, index)) ?? {}, at);
      setPending(at);
    },
    remove: (row) => {
      if (!canRemove) return;
      const current = rows.find((candidate) => candidate.key === row.key);
      if (!current) return;
      if (current.key === openState?.key) setOpenState(null);
      ops.remove(current.name);
    },
    move: (fromKey, toKey) => {
      if (catalog) return;
      const from = indexOfKey(rows, fromKey);
      const to = indexOfKey(rows, toKey);
      if (from >= 0 && to >= 0 && from !== to) ops.move(from, to);
    },
    moveIndex: (from, to) => {
      const inRange = (index: number) => Number.isInteger(index) && index >= 0 && index < rows.length;
      if (catalog || !inRange(from) || !inRange(to) || from === to) return;
      keepFocus();
      ops.move(from, to);
    },
  };
}
