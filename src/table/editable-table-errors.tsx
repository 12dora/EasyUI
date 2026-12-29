"use client";

/**
 * `EditableTable` 的错误汇总:在表格上方用 `FormErrorSummary` 列出各行的错误,点一项聚焦到那一格的控件;
 * 编辑器看不见的行(行模式未编辑的行、手机卡片)落到这一行的「编辑」按钮,一格都没有可聚焦控件的行落到「删除」。
 *
 * 哪些错误进汇总(输入过程中不弹出、不抢焦点):
 * - 提交(所在 `<form>` 的 submit 事件:提交按钮、回车)之后、下一次改动行值之前出现的错误 —— 提交时的一份快照;
 *   之后改好一条删一条(异步校验中的不算改好),新出的错误要等下一次提交才进来;每次提交重新聚焦汇总标题(`focusKey`)。
 * - 编辑器看不见的行上的错误一律列出:那里没法输入,这类错误只会来自整表校验(含 `form.submit()` /
 *   `validateFields()` / `<Form component={false}>`)、服务端回填或关上带错的编辑面板,不列出就完全看不见。
 * - 快照按行身份(行 key + 行内子路径)记:移行、删上面的行后,还没改好的错误仍留在汇总里。
 * - `errorSummary={false}` 只去掉汇总本身;错误行照样报给表格,「编辑」按钮的错误标记不丢。
 * - 控件 id 从 DOM 取(单元格里第一个带 id 的出错控件 / 可聚焦控件),不依赖 Form 的 `name` 拼法。
 */

import { Form, type FormInstance } from "antd";
import { useEffect, useLayoutEffect, useReducer, useRef, useState, type RefObject } from "react";

import { focusFieldById, FormErrorSummary } from "../primitives/form-error-summary";
import type { MotionProp } from "../motion-policy";
import { editButtonId, editorInSheet, editorVisible, removeButtonId, useEditableContext, type EditableContextValue } from "./editable-table-cells";
import { cellAnchor, rowErrorsOf, type FieldErrorState, type FieldPath, type RowErrorEntry } from "./editable-table-model";
import type { EditableRow } from "./editable-table-types";

const CONTROL_SELECTOR = "[aria-invalid='true'][id], input[id], textarea[id], select[id], button[id], [tabindex][id]";

/** 所在 `<form>` 每提交一次 +1。 */
function useSubmitCount(rootRef: RefObject<HTMLElement | null>): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const form = rootRef.current?.closest("form");
    if (!form) return;
    const onSubmit = () => setCount((current) => current + 1);
    form.addEventListener("submit", onSubmit);
    return () => form.removeEventListener("submit", onSubmit);
  }, [rootRef]);
  return count;
}

/** 快照里的一条:行身份 + 行内子路径(移行 / 删上面的行后仍认得,路径按当前行号现算)。 */
interface SnapshotEntry {
  rowKey: number;
  sub: (string | number)[];
}

/** 提交时的错误快照:提交后到下一次改动行值之前持续收录,之后只删不增。 */
interface SubmitSnapshot {
  submits: number;
  /** 收录中:提交后、行值还没改。 */
  capturing: boolean;
  listValue: unknown;
  /** 按 `RowErrorEntry.key`(行 key + 子路径)记,不按下标路径。 */
  allowed: Map<string, SnapshotEntry>;
}

interface SnapshotInput {
  entries: readonly RowErrorEntry[];
  form: FormInstance;
  submits: number;
  listValue: unknown;
  /** 行 key → 当前 Form.List 下标;删掉的行不在里面。 */
  liveNames: ReadonlyMap<number, number>;
  listPath: FieldPath;
}

/** 已不报错的条目:行删了,或字段不再出错且不在异步校验中(异步校验中的不算改好)。 */
function settled(item: SnapshotEntry, current: ReadonlySet<string>, key: string, input: SnapshotInput): boolean {
  if (current.has(key)) return false;
  const name = input.liveNames.get(item.rowKey);
  return name === undefined || !input.form.isFieldValidating([...input.listPath, name, ...item.sub]);
}

function updateSnapshot(snapshot: SubmitSnapshot, input: SnapshotInput) {
  const { entries, submits, listValue } = input;
  if (submits !== snapshot.submits) {
    snapshot.submits = submits;
    snapshot.capturing = true;
    snapshot.listValue = listValue;
  } else if (snapshot.capturing && listValue !== snapshot.listValue) {
    snapshot.capturing = false;
  }
  if (snapshot.capturing) {
    snapshot.allowed = new Map(entries.map((entry) => [entry.key, { rowKey: entry.rowKey, sub: entry.sub }]));
    return;
  }
  const current = new Set(entries.map((entry) => entry.key));
  for (const [key, item] of snapshot.allowed) if (settled(item, current, key, input)) snapshot.allowed.delete(key);
}

function resolveId(root: HTMLElement | null, context: EditableContextValue, entry: RowErrorEntry): string {
  if (!root || !editorVisible(context, entry.rowKey)) return editButtonId(context, entry.rowKey);
  const cell = root.querySelector(`[data-editable-cell="${cellAnchor(entry.rowKey, entry.column)}"]`);
  const own = cell?.querySelector(CONTROL_SELECTOR)?.id;
  if (own) return own;
  // 只读列、列 key 与字段名不同、不在任何列里的字段:落到这一行第一个控件,再不行落到「删除」。
  const cells = root.querySelectorAll(`[data-editable-cell^="${entry.rowKey}:"]`);
  const first = Array.from(cells, (candidate) => candidate.querySelector(CONTROL_SELECTOR)?.id).find(Boolean);
  return first || removeButtonId(context, entry.rowKey);
}

/** 每条错误的落点 id:从 DOM 解析,变了才更新。 */
function useTargetIds(rootRef: RefObject<HTMLElement | null>, context: EditableContextValue, entries: readonly RowErrorEntry[]) {
  const [ids, setIds] = useState<Readonly<Record<string, string>>>({});
  useLayoutEffect(() => {
    const next: Record<string, string> = {};
    for (const entry of entries) next[entry.id] = resolveId(rootRef.current, context, entry);
    const same = Object.keys(next).length === Object.keys(ids).length && Object.entries(next).every(([key, id]) => ids[key] === id);
    if (!same) setIds(next);
  });
  return ids;
}

/** 把有错误的行 key 报给表格(「编辑」按钮的错误标记);集合变了才报。 */
function useReportErrorRows(entries: readonly RowErrorEntry[], onErrorRows: (keys: ReadonlySet<number>) => void) {
  const signature = [...new Set(entries.map((entry) => entry.rowKey))].sort((a, b) => a - b).join(",");
  useLayoutEffect(() => {
    onErrorRows(new Set(signature ? signature.split(",").map(Number) : []));
  }, [signature, onErrorRows]);
}

/**
 * 增删移行的那一次渲染里,字段实体的路径还是上一次提交的(实体在提交阶段才换 props),而行已是新的:
 * 有出错字段对不上任何一行。这一帧不删快照,提交后再读一次。
 */
function namesOutOfSync(all: readonly FieldErrorState[], listPath: FieldPath, rows: readonly EditableRow[]): boolean {
  const names = new Set(rows.map((row) => row.name));
  const under = all.filter((state) => state.errors.length > 0 && state.name.length > listPath.length && listPath.every((segment, index) => String(state.name[index]) === String(segment)));
  return under.some((state) => !names.has(Number(state.name[listPath.length])));
}

/** 本次渲染读到的行错误;路径与行对不上时提交后重读。 */
function useRowErrors(form: FormInstance, listPath: FieldPath, rows: readonly EditableRow[], columnOrder: readonly string[]) {
  const [, reread] = useReducer((count: number) => count + 1, 0);
  // 只连续重读一次:对不上的若不是换行造成(列表下挂了非行字段),不反复渲染。
  const rereading = useRef(false);
  const all = form.getFieldsError() as unknown as FieldErrorState[];
  const stale = namesOutOfSync(all, listPath, rows) && !rereading.current;
  useLayoutEffect(() => {
    rereading.current = stale;
    if (stale) reread();
  });
  return { entries: rowErrorsOf(all, listPath, rows, columnOrder), stale };
}

interface SummaryViewProps {
  rootRef: RefObject<HTMLElement | null>;
  columnOrder: readonly string[];
  rows: readonly EditableRow[];
  form: FormInstance;
  submits: number;
  motion: MotionProp | undefined;
  /** `false`:只报错误行(「编辑」按钮的标记照旧),不渲染汇总。 */
  summary: boolean;
  onErrorRows: (keys: ReadonlySet<number>) => void;
}

function SummaryView({ rootRef, columnOrder, rows, form, submits, motion, summary, onErrorRows }: SummaryViewProps) {
  const context = useEditableContext();
  const { entries, stale } = useRowErrors(form, context.listPath, rows, columnOrder);
  const [snapshot] = useState<SubmitSnapshot>(() => ({ submits: 0, capturing: false, listValue: undefined, allowed: new Map() }));
  const liveNames = new Map(rows.map((row) => [row.key, row.name]));
  if (!stale) updateSnapshot(snapshot, { entries, form, submits, listValue: form.getFieldValue(context.listPath), liveNames, listPath: context.listPath });
  const hidden = (rowKey: number) => !editorVisible(context, rowKey) && !editorInSheet(context, rowKey);
  const shown = summary ? entries.filter((entry) => snapshot.allowed.has(entry.key) || hidden(entry.rowKey)) : [];
  const ids = useTargetIds(rootRef, context, shown);
  useReportErrorRows(entries, onErrorRows);
  if (!summary) return null;
  const errors = shown.map((entry) => ({
    onSelect: (reduced: boolean) => focusFieldById(ids[entry.id] ?? editButtonId(context, entry.rowKey), reduced),
    message: context.labels.rowError(entry.index + 1, entry.message),
  }));
  return <FormErrorSummary title={context.labels.errorTitle} errors={errors} focusKey={submits} headingLevel={3} motion={motion} testId={`${context.testId}-errors`} />;
}

export interface EditableErrorSummaryProps {
  rootRef: RefObject<HTMLElement | null>;
  rows: readonly EditableRow[];
  columnOrder: readonly string[];
  motion: MotionProp | undefined;
  /** 宿主 `errorSummary={false}` 时只报错误行,不渲染汇总。 */
  summary: boolean;
  onErrorRows: (keys: ReadonlySet<number>) => void;
}

export function EditableErrorSummary({ rootRef, rows, columnOrder, motion, summary, onErrorRows }: EditableErrorSummaryProps) {
  const submits = useSubmitCount(rootRef);
  return (
    <Form.Item noStyle shouldUpdate>
      {(form) => {
        return (
          <SummaryView
            rootRef={rootRef}
            columnOrder={columnOrder}
            rows={rows}
            form={form as FormInstance}
            submits={submits}
            motion={motion}
            summary={summary}
            onErrorRows={onErrorRows}
          />
        );
      }}
    </Form.Item>
  );
}
