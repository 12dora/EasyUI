"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";

import { verticalStepOf } from "../primitives/action-menu-keys";
import { isImeKeyEvent } from "../primitives/ime";
import { applyFieldSuggestion, fieldWordAt, matchQueryFields, singleLine, type FieldSuggestion, type FieldWord, type QueryField } from "./query-input-model";

/** 草稿:受控(`value` + `onChange`)或非受控(`defaultValue`);单行时换行折成空格。 */
export function useQueryText(value: string | undefined, defaultValue: string, onChange: ((next: string) => void) | undefined) {
  const [inner, setInner] = useState(defaultValue);
  const text = value ?? inner;
  const setText = (next: string, multiline: boolean) => {
    const clean = multiline ? next : singleLine(next);
    if (value === undefined) setInner(clean);
    onChange?.(clean);
  };
  return { text, setText };
}

export interface FieldSuggestState {
  open: boolean;
  items: FieldSuggestion[];
  word: FieldWord | null;
  active: number;
  /** 用户在本位置用 ↑ / ↓ 主动选过一项(Tab 只在这时回填,否则 Tab 照常移走焦点)。 */
  navigated: boolean;
  /** `navigated`:是否由键盘选择触发(悬停高亮不算)。 */
  setActive: (index: number, navigated?: boolean) => void;
  /** Esc / 点外面:本位置不再弹,直到文本或光标变化。 */
  dismiss: () => void;
}

/** 光标处的字段建议:有字段、输入框有焦点、光标前是没写冒号的词且有前缀命中时打开。 */
export function useFieldSuggest(fields: readonly QueryField[] | undefined, text: string, caret: number, focused: boolean): FieldSuggestState {
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);
  const [activeState, setActiveState] = useState({ at: "", index: 0, navigated: false });
  const word = fields && fields.length > 0 ? fieldWordAt(text, caret) : null;
  const items = word ? matchQueryFields(fields!, word.word) : [];
  const at = `${caret}|${text}`;
  // 文本或光标一变,高亮回到第一项。
  const current = activeState.at === at;
  const active = current ? Math.min(activeState.index, Math.max(0, items.length - 1)) : 0;
  return {
    open: focused && items.length > 0 && dismissedAt !== at,
    items,
    word,
    active,
    navigated: current && activeState.navigated,
    setActive: (index, navigated = false) => setActiveState({ at, index, navigated }),
    dismiss: () => setDismissedAt(at),
  };
}

/** 覆盖层跟随输入框滚动(单行横向、多行纵向)。 */
export function overlayScrollSync(input: RefObject<HTMLTextAreaElement | null>, overlay: RefObject<HTMLDivElement | null>) {
  return () => {
    if (!input.current || !overlay.current) return;
    overlay.current.scrollTop = input.current.scrollTop;
    overlay.current.scrollLeft = input.current.scrollLeft;
  };
}

export interface QueryKeyArgs {
  suggest: FieldSuggestState;
  pick: (suggestion: FieldSuggestion) => void;
  submit: () => void;
  multiline: boolean;
}

/** 建议列表打开时:↑ / ↓ 移动高亮,Enter / Tab 选中(Esc 由浮层的层栈处理)。返回 true = 已处理。 */
function suggestKey(event: KeyboardEvent<HTMLTextAreaElement>, { suggest, pick }: QueryKeyArgs): boolean {
  if (!suggest.open) return false;
  const count = suggest.items.length;
  const step = verticalStepOf(event.key);
  if (step !== null) {
    suggest.setActive((suggest.active + step + count) % count, true);
    return true;
  }
  // Enter 回填高亮项;Tab 只在用户用方向键选过一项时回填,否则照常移走焦点(不劫持 Tab)。
  const picks = event.key === "Enter" || (event.key === "Tab" && suggest.navigated);
  if (!picks) return false;
  pick(suggest.items[suggest.active]!);
  return true;
}

/**
 * 键盘:输入法组字中一概不管;建议打开时先交给建议;Enter 提交(多行模式 Shift+Enter 换行)。
 */
export function handleQueryKey(event: KeyboardEvent<HTMLTextAreaElement>, args: QueryKeyArgs): void {
  if (isImeKeyEvent(event.nativeEvent)) return;
  if (suggestKey(event, args)) {
    event.preventDefault();
    return;
  }
  if (event.key !== "Enter" || (args.multiline && event.shiftKey)) return;
  event.preventDefault();
  args.submit();
}

export interface ApplySuggestionArgs {
  input: RefObject<HTMLTextAreaElement | null>;
  text: string;
  word: FieldWord | null;
  setText: (next: string) => void;
  setCaret: (caret: number) => void;
}

/** 选中建议:替换光标处的词并补冒号,光标落到冒号后(新值写进 DOM 之后的 layout 阶段再放光标)。 */
export function useApplySuggestion({ input, text, word, setText, setCaret }: ApplySuggestionArgs) {
  const pendingCaret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    input.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  });
  return (suggestion: FieldSuggestion) => {
    if (!word) return;
    const next = applyFieldSuggestion(text, word, suggestion.insert);
    pendingCaret.current = next.caret;
    setText(next.text);
    setCaret(next.caret);
  };
}
