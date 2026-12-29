"use client";

/**
 * 表格式编辑(`variant="sheet"`)的粘贴:Excel 复制的多格(制表符分隔)贴进某一格 → 从这一格向右、向下填。
 *
 * - 只接管多格;单格文字交给控件自己(输入框原生粘贴、下拉当检索词)。
 * - 行不够时在末尾添加(`newRow()`,到 `max` 为止;目录模式不加),多出的行 / 列丢掉。
 * - 值经 antd Form 写入(`setFields`,标为已改动),写完校验写过的字段;拒收的格保留原值,挂上字段错误
 *   (「无匹配选项」/「不是有效数字」),用户改了这一格的值,错误随即清掉。
 * - 新加的行的字段在下一次提交后才注册:错误与校验放在布局阶段做(那时编辑器已挂上)。
 */
import { Form, type FormInstance, type FormListOperation } from "antd";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type RefObject } from "react";

import { valueAt, type FieldPath } from "./editable-table-model";
import { ownCellOf } from "./editable-table-grid-keys";
import { isBlock, parseTsv, pasteAcceptorOf, planPaste, type PastePlan, type PasteRejectReason } from "./editable-table-paste";
import type { EditableTableLabels } from "./editable-table-labels";
import type { EditableColumn, EditableRow } from "./editable-table-types";

export interface SheetPasteInput<T extends object> {
  rootRef: RefObject<HTMLElement | null>;
  form: FormInstance;
  ops: FormListOperation;
  listPath: FieldPath;
  rows: readonly EditableRow[];
  columns: ReadonlyArray<EditableColumn<T>>;
  /** 最多几行(含已有行);目录模式传当前行数(不加行)。 */
  limit: number;
  newRow: (() => object) | undefined;
  labels: Pick<EditableTableLabels, "pasteNoMatch" | "pasteInvalid">;
  enabled: boolean;
}

/** 一格拒收的错误:按行身份记(移行不错位),值变了就清。 */
interface RejectMark {
  rowKey: number;
  key: string;
  message: string;
  value: unknown;
}

function objectAt(store: unknown, path: FieldPath): object {
  const value = valueAt(store, path);
  return value !== null && typeof value === "object" ? value : {};
}

function messageOf(reason: PasteRejectReason, labels: SheetPasteInput<object>["labels"]): string {
  return reason === "invalid" ? labels.pasteInvalid : labels.pasteNoMatch;
}

/** 落点 → 写入计划;落点不在本表的格里或不是多格时 `null`。 */
function planFor<T extends object>(input: SheetPasteInput<T>, target: HTMLElement, text: string): PastePlan | null {
  const root = input.rootRef.current;
  const cell = root ? ownCellOf(root, target) : null;
  const grid = parseTsv(text);
  if (!cell || !isBlock(grid)) return null;
  const anchor = cell.getAttribute("data-editable-cell") ?? "";
  const at = anchor.indexOf(":");
  const startRow = input.rows.findIndex((row) => String(row.key) === anchor.slice(0, at));
  const startColumn = input.columns.findIndex((column) => column.key === anchor.slice(at + 1));
  if (startRow < 0 || startColumn < 0) return null;
  const store = input.form.getFieldsValue(true) as unknown;
  const template = () => input.newRow?.() ?? {};
  return planPaste({
    grid,
    startRow,
    startColumn,
    acceptors: input.columns.map(pasteAcceptorOf),
    rowCount: input.rows.length,
    limit: input.limit,
    rowValue: (index) => (index < input.rows.length ? objectAt(store, [...input.listPath, index]) : template()),
    form: input.form,
  });
}

/** 加行、写值(错误与校验在布局阶段补,见 `settlePlan`)。 */
function applyPlan<T extends object>(input: SheetPasteInput<T>, plan: PastePlan): void {
  for (let added = 0; added < plan.addRows; added += 1) input.ops.add(input.newRow?.() ?? {});
  if (plan.writes.length > 0) input.form.setFields(plan.writes.map((write) => ({ name: [...input.listPath, write.index, write.key], value: write.value, touched: true })));
}

/** 写入后的那次提交里:拒收的格挂错误,写过的格校验;返回要跟踪清理的错误。 */
function settlePlan<T extends object>(input: SheetPasteInput<T>, plan: PastePlan): RejectMark[] {
  const { form, listPath, rows } = input;
  const store = form.getFieldsValue(true) as unknown;
  const marks = plan.rejects.flatMap((reject) => {
    const row = rows[reject.index];
    if (!row) return [];
    const message = messageOf(reject.reason, input.labels);
    return [{ rowKey: row.key, key: reject.key, message, value: valueAt(store, [...listPath, row.name, reject.key]) }];
  });
  const nameOf = (mark: RejectMark) => [...listPath, rows.find((row) => row.key === mark.rowKey)?.name ?? -1, mark.key];
  if (marks.length > 0) form.setFields(marks.map((mark) => ({ name: nameOf(mark), errors: [mark.message] })));
  const written = plan.writes.map((write) => [...listPath, write.index, write.key]);
  if (written.length > 0) form.validateFields(written).catch(() => undefined);
  return marks;
}

export interface SheetPaste {
  onPaste?: (event: ClipboardEvent<HTMLElement>) => void;
  /** 跟踪中的拒收错误(交给 `PasteErrorJanitor`)。 */
  marks: readonly RejectMark[];
  settleMarks: (next: readonly RejectMark[]) => void;
}

interface PasteState {
  /** 写入了、还没在布局阶段补错误 / 校验的计划。 */
  pending: PastePlan | null;
  marks: readonly RejectMark[];
}

const IDLE: PasteState = { pending: null, marks: [] };

function mergeMarks(current: readonly RejectMark[], added: readonly RejectMark[]): RejectMark[] {
  return [...current.filter((mark) => !added.some((next) => next.rowKey === mark.rowKey && next.key === mark.key)), ...added];
}

export function useSheetPaste<T extends object>(input: SheetPasteInput<T>): SheetPaste {
  const latest = useRef(input);
  latest.current = input;
  const [state, setState] = useState<PasteState>(IDLE);
  const { pending } = state;
  useLayoutEffect(() => {
    if (!pending) return;
    const added = settlePlan(latest.current, pending);
    // 字段在这次提交里才注册(新加的行):错误 / 校验只能在布局阶段补,补完清掉待办并记下要跟踪的错误。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState((current) => ({ pending: null, marks: mergeMarks(current.marks, added) }));
  }, [pending]);
  const onPaste = useCallback((event: ClipboardEvent<HTMLElement>) => {
    const plan = planFor(latest.current, event.target as HTMLElement, event.clipboardData.getData("text/plain"));
    if (!plan) return;
    event.preventDefault();
    applyPlan(latest.current, plan);
    setState((current) => ({ ...current, pending: plan }));
  }, []);
  const settleMarks = useCallback((marks: readonly RejectMark[]) => setState((current) => ({ ...current, marks })), []);
  return { onPaste: input.enabled ? onPaste : undefined, marks: state.marks, settleMarks };
}

interface JanitorProps {
  form: FormInstance;
  listPath: FieldPath;
  rows: readonly EditableRow[];
  marks: readonly RejectMark[];
  onSettled: (next: readonly RejectMark[]) => void;
}

/** 拒收的格改了值(或行被删):清掉它的粘贴错误(只清还是这条错误的;字段规则后来报的错误不动)。 */
export function PasteErrorJanitor({ form, listPath, rows, marks, onSettled }: JanitorProps) {
  // 只为值变化时重渲染;值从 store 读(useWatch 首次渲染还是 undefined,拿它比会把刚挂上的错误当成过期清掉)。
  const watched = Form.useWatch(listPath, { form, preserve: true }) as unknown;
  useEffect(() => {
    const list = form.getFieldValue(listPath) as unknown;
    const stale = marks.filter((mark) => {
      const row = rows.find((candidate) => candidate.key === mark.rowKey);
      return !row || JSON.stringify(valueAt(list, [row.name, mark.key])) !== JSON.stringify(mark.value);
    });
    if (stale.length === 0) return;
    const clear = stale.flatMap((mark) => {
      const row = rows.find((candidate) => candidate.key === mark.rowKey);
      const name = row ? [...listPath, row.name, mark.key] : null;
      const errors = name ? form.getFieldError(name) : [];
      return name && errors.length === 1 && errors[0] === mark.message ? [{ name, errors: [] as string[] }] : [];
    });
    if (clear.length > 0) form.setFields(clear);
    onSettled(marks.filter((mark) => !stale.includes(mark)));
  }, [form, watched, listPath, marks, onSettled, rows]);
  return null;
}
