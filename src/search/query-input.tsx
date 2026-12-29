"use client";

import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { CONTROL_CLASS } from "../control-class-tokens";
import { inputAutoComplete } from "../autocomplete-default";
import type { UiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { partId } from "../primitives/test-id";
import { useDefaultLabels } from "../use-default-labels";
import { handleQueryKey, useApplySuggestion, useFieldSuggest, useQueryText, overlayScrollSync, type FieldSuggestState } from "./query-input-hooks";
import { QUERY_INPUT_LABEL_CATALOG, type QueryInputLabels } from "./query-input-labels";
import { querySegments, singleLine, type QueryError, type QueryField, type QueryToken } from "./query-input-model";
import { ExpandToggle, QUERY_ROW_CLASS, QUERY_TEXT_BOX, QUERY_TYPE_CLASS, QueryActions, QueryHelp, QueryOverlay, queryWrapStyle, SuggestionList } from "./query-input-parts";

export { QUERY_INPUT_LABEL_CATALOG, type QueryInputLabels } from "./query-input-labels";
export type { FieldSuggestion, QueryError, QueryField, QueryRange, QueryToken, QueryTokenKind } from "./query-input-model";

export interface QueryInputProps {
  /** 检索式草稿(受控);不给则用 `defaultValue` 非受控。 */
  value?: string;
  defaultValue?: string;
  /** 每次输入(含选中字段建议、重置)后的草稿。 */
  onChange?: (text: string) => void;
  /** 回车或「检索」:原样交出草稿(不 trim),解析与校验在宿主。 */
  onSubmit: (text: string) => void;
  /** 「重置」:库先清空草稿,宿主再清自己的条件(筛选、排序…)。 */
  onReset?: () => void;
  /** 宿主的轻量词元切分(字段前缀、运算符、引号短语…),只用于着色;不给则不着色。 */
  tokenize?: (text: string) => readonly QueryToken[];
  /** 字段前缀:输入时按名称 / 代码 / 别名前缀给出建议,选中回填「前缀:」。 */
  fields?: readonly QueryField[];
  /** 语法说明浮层的内容;不给则不显示 ⓘ 按钮。 */
  helpContent?: ReactNode;
  /**
   * 「重置」之后的附加控件。与检索 / 重置同一 gap、同一 md 控件高;
   * 宽时与检索 / 重置同在首行控件带;窄宽度时输入盒满宽,动作组换到下一行并可再折行。不要在宿主再包 `min-h-*` 去对齐。
   */
  trailing?: ReactNode;
  /** 检索式错误(通常是提交后服务端解析失败):框下显示原因,`range` 在框内标出出错的那一段。 */
  error?: QueryError | null;
  /** 是否可展开为多行,缺省 true。 */
  expandable?: boolean;
  /** 初始是否多行。 */
  defaultExpanded?: boolean;
  /** 多行时的可见行数,缺省 4(可拖动调高)。 */
  rows?: number;
  /** 检索进行中:「检索」按钮转圈、不可再点;输入框照常可编辑。 */
  busy?: boolean;
  disabled?: boolean;
  /** 占位文字,缺省「输入关键词或检索式」。 */
  placeholder?: string;
  labels?: Partial<QueryInputLabels>;
  locale?: UiLocale;
  className?: string;
  /** 根 `testId`;`-input` / `-overlay` / `-submit` / `-reset` / `-expand` / `-help`(浮层 `-help-panel`)/ `-suggestions`(每项 `-suggestions-<key>`)/ `-error`。 */
  testId?: string;
}

/** 输入盒:单行锁控件高(与按钮同高);多行随内容长。`min-w` 让窄宽度先换行而不是把按钮挤碎。 */
const BOX_BASE = `relative flex min-w-[min(100%,24rem)] flex-1 ${CONTROL_CLASS.radius} border bg-paper-soft transition-colors`;

function queryBoxClass(expanded: boolean): string {
  return expanded ? BOX_BASE : `${BOX_BASE} ${CONTROL_CLASS.height}`;
}

const BOX_STATE = {
  normal: "border-ink/15 hover:border-ink/30 focus-within:border-[rgb(var(--amber))]",
  invalid: "border-[rgb(var(--signal))] ring-1 ring-[rgb(var(--signal))]/30",
} as const;
/** 不写字号 / 行高 / 颜色类:字号行高继承父盒(`QUERY_TYPE_CLASS`),文字透明走内联样式(见 `textareaLayout`)。 */
const TEXTAREA_CLASS = `relative block w-full bg-transparent caret-ink outline-none placeholder:text-ink-faint disabled:cursor-not-allowed ${QUERY_TEXT_BOX}`;

function useQueryInput(props: QueryInputProps) {
  const { value, defaultValue = "", onChange, fields, tokenize, error, defaultExpanded = false } = props;
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const draft = useQueryText(value, defaultValue, onChange);
  // 草稿里有换行(宿主受控写入、默认值)而当前是单行:自动展开,不把多行内容压成一行显示、也不静默改写宿主的值。
  if (!expanded && /[\r\n]/.test(draft.text)) setExpanded(true);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const suggest = useFieldSuggest(fields, draft.text, caret, focused);
  const setText = (next: string) => draft.setText(next, expanded);
  const pick = useApplySuggestion({ input: inputRef, text: draft.text, word: suggest.word, setText, setCaret });
  const segments = querySegments(draft.text, tokenize ? tokenize(draft.text) : [], error?.range);
  return { expanded, setExpanded, setCaret, setFocused, text: draft.text, setText, inputRef, overlayRef, boxRef, suggest, pick, segments, syncScroll: overlayScrollSync(inputRef, overlayRef) };
}

type QueryInputState = ReturnType<typeof useQueryInput>;

interface QueryBoxProps {
  props: QueryInputProps;
  state: QueryInputState;
  text: QueryInputLabels;
  listId: string;
  errorId: string;
  submit: () => void;
}

function comboboxAttrs(fields: QueryInputProps["fields"], suggest: FieldSuggestState, listId: string) {
  if (!fields || fields.length === 0) return {};
  return {
    // textarea 不能挂 role="combobox"(ARIA in HTML 不允许):保留原生 textbox 角色,用弹层属性接上建议列表。
    "aria-haspopup": "listbox" as const,
    "aria-autocomplete": "list" as const,
    "aria-expanded": suggest.open,
    "aria-controls": suggest.open ? listId : undefined,
    "aria-activedescendant": suggest.open ? `${listId}-${suggest.active}` : undefined,
  };
}

/**
 * 单行 / 多行两种排版(换行规则与覆盖层同一份 `queryWrapStyle`)。文字本身透明(只留光标),着色由覆盖层画。透明必须写内联:theme.css 无层的原生字段重置 `color: inherit` 压过
 * `text-transparent` 工具类,写类名不生效(占位文字由 `placeholder:` 单独着色,不受影响)。
 */
const TEXTAREA_TEXT_STYLE: CSSProperties = { color: "transparent" };

function textareaLayout(expanded: boolean, padEnd: string) {
  const style = { ...queryWrapStyle(expanded), ...TEXTAREA_TEXT_STYLE };
  const size = expanded ? "resize-y" : "h-full resize-none overflow-hidden";
  return { className: `${TEXTAREA_CLASS} ${padEnd} ${size}`, style };
}

function errorAttrs(error: QueryError | null | undefined, errorId: string) {
  return error ? { "aria-invalid": true, "aria-describedby": errorId } : {};
}

interface QueryTextareaProps extends QueryBoxProps {
  padEnd: string;
}

function QueryTextarea({ props, state, text, listId, errorId, submit, padEnd }: QueryTextareaProps) {
  const layout = textareaLayout(state.expanded, padEnd);
  return (
    <textarea
      ref={state.inputRef}
      rows={state.expanded ? (props.rows ?? 4) : 1}
      value={state.text}
      placeholder={props.placeholder ?? text.placeholder}
      aria-label={text.input}
      {...comboboxAttrs(props.fields, state.suggest, listId)}
      {...errorAttrs(props.error, errorId)}
      spellCheck={false}
      autoComplete={inputAutoComplete(undefined, undefined)}
      disabled={props.disabled}
      className={layout.className}
      style={layout.style}
      onChange={(event) => {
        state.setText(event.target.value);
        state.setCaret(event.target.selectionStart);
      }}
      onSelect={(event) => state.setCaret(event.currentTarget.selectionStart)}
      onKeyDown={(event) => handleQueryKey(event, { suggest: state.suggest, pick: state.pick, submit, multiline: state.expanded })}
      onScroll={state.syncScroll}
      onFocus={() => state.setFocused(true)}
      onBlur={() => state.setFocused(false)}
      data-test-id={partId(props.testId, "input")}
    />
  );
}

/** 输入框:透明文字的 textarea 叠在着色覆盖层上(无编辑器依赖),右上角单行 / 多行切换。 */
function QueryBox(box: QueryBoxProps) {
  const { props, state, text } = box;
  const expandable = props.expandable ?? true;
  const padEnd = expandable ? "pr-8" : "";
  const toggle = () => {
    if (state.expanded) state.setText(singleLine(state.text));
    state.setExpanded(!state.expanded);
    state.inputRef.current?.focus();
  };
  const tone = props.error ? BOX_STATE.invalid : BOX_STATE.normal;
  const textSize = state.expanded ? "" : "h-full";
  return (
    <div ref={state.boxRef} className={`${queryBoxClass(state.expanded)} ${tone} ${props.disabled ? "opacity-50" : ""}`} data-part="query-input-box">
      <div className={`relative w-full min-w-0 ${textSize} ${QUERY_TYPE_CLASS}`} data-part="query-input-text">
        <QueryOverlay ref={state.overlayRef} segments={state.segments} multiline={state.expanded} padEnd={padEnd} testId={partId(props.testId, "overlay")} />
        <QueryTextarea {...box} padEnd={padEnd} />
        {expandable ? <ExpandToggle expanded={state.expanded} text={text} disabled={props.disabled} onToggle={toggle} testId={partId(props.testId, "expand")} /> : null}
      </div>
    </div>
  );
}

/**
 * 检索式输入框:字段前缀 / 运算符 / 引号着色(词元由宿主 `tokenize` 给出,语法留在宿主)、字段建议、语法说明、
 * 回车检索、重置、`trailing` 附加按钮、错误提示(原因 + 出错位置)。单行缺省,可展开为多行(Shift+Enter 换行);输入法组字中的回车不提交。
 */
export function QueryInput(props: QueryInputProps) {
  const { onSubmit, onReset, helpContent, trailing, error, busy, disabled, labels, locale, className = "", testId } = props;
  const text = useDefaultLabels(QUERY_INPUT_LABEL_CATALOG, labels, locale);
  const state = useQueryInput(props);
  const listId = useId();
  const errorId = useId();
  const submit = () => {
    state.suggest.dismiss();
    // 检索进行中 / 禁用:回车与按钮同一道闸(按钮 busy 已拦点击,回车走的是这里)。
    if (busy || disabled) return;
    onSubmit(state.text);
  };
  const reset = () => {
    state.setText("");
    state.setCaret(0);
    onReset?.();
    state.inputRef.current?.focus();
  };
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`.trim()} data-part="query-input" data-test-id={testId}>
      <div className={QUERY_ROW_CLASS} data-part="query-input-row">
        <QueryBox props={props} state={state} text={text} listId={listId} errorId={errorId} submit={submit} />
        <QueryActions>
          {helpContent ? <QueryHelp content={helpContent} text={text} disabled={disabled} testId={partId(testId, "help")} /> : null}
          <Button variant="primary" size="md" busy={busy} disabled={disabled} onClick={submit} testId={partId(testId, "submit")}>{text.submit}</Button>
          <Button variant="outline" size="md" disabled={disabled} onClick={reset} testId={partId(testId, "reset")}>{text.reset}</Button>
          {trailing}
        </QueryActions>
      </div>
      {error ? <p id={errorId} role="alert" className="text-caption text-[rgb(var(--signal-ink))]" data-test-id={partId(testId, "error")}>{error.message}</p> : null}
      <SuggestionList anchorRef={state.boxRef} listId={listId} suggest={state.suggest} text={text} onPick={state.pick} testId={partId(testId, "suggestions")} />
    </div>
  );
}
