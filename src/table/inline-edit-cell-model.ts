"use client";

/**
 * `InlineEditCell` 的状态与行为(视图在 inline-edit-cell.tsx):草稿、失败、焦点、保存流程、Esc / 未保存守卫 / 编辑范围接线。
 * 拆成几个小钩子,每个只管一件事。
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MutableRefObject, type RefObject } from "react";

import { useEscapeCapture } from "../primitives/escape-capture";
import { isImeKeyEvent } from "../primitives/ime";
import { useInlineEdit, type InlineEdit } from "../primitives/inline-edit-scope";
import { useOptionalUnsavedChanges } from "../primitives/unsaved-changes";
import { useDefaultLabels } from "../use-default-labels";
import { INLINE_EDIT_CELL_LABEL_CATALOG, type InlineEditCellLabels } from "./inline-edit-cell-labels";
import type { InlineEditCellProps } from "./inline-edit-cell-types";

/** 编辑槽里可聚焦的控件(只包着 Field 的控件槽,不含「保存」「取消」)。 */
const FOCUSABLE =
  "input:not([type=hidden]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex='-1'])";

/**
 * 草稿:`draftRef` 与状态同步更新(自定义控件 `onChange` 后立刻 `save()` 也读到新值);
 * 是否改过与**打开那一刻**的值比(编辑中外部刷新了 `value`、用户没动,不算改过)。
 */
function useDraft() {
  const [draft, setDraft] = useState("");
  const [snapshot, setSnapshot] = useState("");
  const draftRef = useRef("");
  const set = useCallback((next: string) => {
    draftRef.current = next;
    setDraft(next);
  }, []);
  const start = useCallback(
    (from: string) => {
      set(from);
      setSnapshot(from);
    },
    [set],
  );
  return { draft, draftRef, dirty: draft !== snapshot, set, start };
}

interface Failure {
  message: string | null;
  /** 每次失败 +1:同一句错误连报两次也能再聚焦、再浮出。 */
  seq: number;
}

function useFailure() {
  const [failure, setFailure] = useState<Failure>({ message: null, seq: 0 });
  const fail = useCallback((message: string) => setFailure((current) => ({ message, seq: current.seq + 1 })), []);
  const clear = useCallback(() => setFailure((current) => (current.message === null ? current : { message: null, seq: current.seq })), []);
  return { error: failure.message, seq: failure.seq, fail, clear };
}

function useMounted(): MutableRefObject<boolean> {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}

/** 焦点:打开时聚焦并全选;收起(保存 / 取消)后回到入口链接;每次失败(保存已结束)回到控件,浮出式错误随聚焦出现。 */
function useCellFocus(editing: boolean, failureSeq: number, saving: boolean) {
  const slotRef = useRef<HTMLDivElement | null>(null);
  const editRef = useRef<HTMLButtonElement | HTMLAnchorElement | null>(null);
  const returnFocus = useRef(false);
  const handledSeq = useRef(failureSeq);
  const focusControl = useCallback((select: boolean) => {
    const control = slotRef.current ? slotRef.current.querySelector<HTMLElement>(FOCUSABLE) : null;
    if (!control) return;
    control.focus();
    if (select && control instanceof HTMLInputElement) control.select();
  }, []);
  useLayoutEffect(() => {
    if (editing) focusControl(true);
    else if (returnFocus.current && editRef.current) editRef.current.focus();
    returnFocus.current = false;
  }, [editing, focusControl]);
  useEffect(() => {
    if (saving || failureSeq === handledSeq.current) return;
    handledSeq.current = failureSeq;
    focusControl(false);
  }, [failureSeq, saving, focusControl]);
  return { slotRef, editRef, returnFocus };
}

/** 编辑中被改成不可编辑(权限 / 归属刷新而格子没卸载):让出编辑范围,不然同范围的别的格一直打不开。 */
function useReleaseWhenReadOnly(edit: InlineEdit, editable: boolean) {
  const { editing, close } = edit;
  useEffect(() => {
    if (!editable && editing) close();
  }, [editable, editing, close]);
}

interface SaveFlowArgs {
  props: InlineEditCellProps;
  labels: InlineEditCellLabels;
  draftRef: MutableRefObject<string>;
  failure: ReturnType<typeof useFailure>;
  setSaving: (saving: boolean) => void;
  close: () => void;
}

/** 保存:同步的 `savingRef` 挡住连按 Enter / Enter + 点「保存」的重复提交;卸载后不再写状态。 */
function useSaveFlow({ props, labels, draftRef, failure, setSaving, close }: SaveFlowArgs) {
  const savingRef = useRef(false);
  const mounted = useMounted();
  const commit = async (text: string) => {
    savingRef.current = true;
    setSaving(true);
    failure.clear();
    try {
      await props.onSave(text);
      if (mounted.current) close();
    } catch (cause) {
      if (mounted.current) failure.fail(props.errorText ? props.errorText(cause) : labels.failed);
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  };
  const save = () => {
    if (savingRef.current) return;
    const text = draftRef.current;
    const invalid = props.validate ? props.validate(text) : null;
    if (invalid) failure.fail(invalid);
    else void commit(text);
  };
  return { savingRef, save };
}

export interface InlineEditCellModel {
  labels: InlineEditCellLabels;
  editing: boolean;
  editable: boolean;
  /** 同范围另一格在编辑(或保存中):入口受阻。 */
  blocked: boolean;
  original: string;
  draft: string;
  error: string | null;
  saving: boolean;
  slotRef: RefObject<HTMLDivElement | null>;
  editRef: RefObject<HTMLButtonElement | HTMLAnchorElement | null>;
  open: () => void;
  cancel: () => void;
  save: () => void;
  change: (next: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/** 一格的全部状态与动作。 */
export function useInlineEditCellModel(props: InlineEditCellProps): InlineEditCellModel {
  const labels = useDefaultLabels(INLINE_EDIT_CELL_LABEL_CATALOG, props.labels, props.locale);
  const autoKey = useId();
  const editable = props.editable !== false;
  const original = props.value ?? "";
  const draft = useDraft();
  const failure = useFailure();
  const [saving, setSaving] = useState(false);
  const edit = useInlineEdit(props.editKey ?? autoKey, saving);
  const editing = edit.editing && editable;
  const focus = useCellFocus(editing, failure.seq, saving);
  const { returnFocus } = focus;
  const { close: closeScope } = edit;
  const close = useCallback(() => {
    returnFocus.current = true;
    closeScope();
  }, [returnFocus, closeScope]);
  const flow = useSaveFlow({ props, labels, draftRef: draft.draftRef, failure, setSaving, close });
  useReleaseWhenReadOnly(edit, editable);
  useOptionalUnsavedChanges(editing && draft.dirty);
  const cancel = () => {
    if (flow.savingRef.current) return;
    failure.clear();
    close();
  };
  // 编辑期间是 Esc 层栈的最上层(外层对话框 / 侧滑在下):第一次 Esc 取消这一格,第二次才关外层;保存中吃掉 Esc 但不取消。
  useEscapeCapture(editing, cancel);
  return {
    labels,
    editing,
    editable,
    blocked: edit.blocked || edit.othersEditing,
    original,
    draft: draft.draft,
    error: failure.error,
    saving,
    slotRef: focus.slotRef,
    editRef: focus.editRef,
    open: () => {
      draft.start(original);
      failure.clear();
      edit.open();
    },
    cancel,
    save: flow.save,
    change: (next) => {
      draft.set(next);
      failure.clear();
    },
    onKeyDown: (event) => {
      if (event.key !== "Enter" || isImeKeyEvent(event)) return;
      // 不让 Enter 落到外层 <form> 的隐式提交。
      event.preventDefault();
      flow.save();
    },
  };
}
