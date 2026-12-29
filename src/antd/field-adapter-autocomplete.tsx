"use client";

/**
 * `FieldAutoComplete`:antd `AutoComplete` 的自由输入建议框,值是输入的字符串(区别于 EntityPicker 的「选 id」)。
 *
 * - 静态 `options`:缺省按 `matchesChineseQuery` 过滤(名称 / 别名 / 编码 / 拼音 / 首字母),`filterOption` 可换;
 * - 远程 `suggest(query, { signal })`:防抖(缺省 250ms)+ 新输入中止旧请求、晚到结果丢弃(复用 `useEntitySearch`),
 *   输入法组字中不请求、上屏后请求一次(`useImeSearchGate`,与 EntityPicker 同一套),结果视为服务端已过滤,不再二次过滤;加载中 / 无建议 / 失败在下拉里提示,失败不影响自由输入;
 * - 建议项按关键字标出命中(`HighlightText`,选项带拼音列时含拼音 / 首字母);
 * - 接入 `Field` / `Form.Item`(id / aria / 错误态 / 尺寸 / testId,`useAntdFieldProps`;`onBlur` / `onFocus` / `ref` 透传),
 *   下拉真有内容显示时才进 Esc 层栈。
 */

import { AutoComplete, type GetRef } from "antd";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEventHandler, type Ref } from "react";

import { useOwnedInputAutoComplete } from "../autocomplete-default";
import type { UiLocale } from "../label-locale";
import { HighlightText } from "../primitives/highlight-text";
import { useEscapeCapture } from "../primitives/escape-capture";
import { matchesChineseQuery, type ChineseQuerySubject } from "../search/chinese-query";
import { useDefaultLabels } from "../use-default-labels";
import { FIELD_AUTO_COMPLETE_LABEL_CATALOG, type FieldAutoCompleteLabels } from "./field-adapter-autocomplete-labels";
import { useAntdFieldProps, type AntdFieldOwnProps } from "./field-adapters";
import { withFormFieldDefaultSpan } from "./form-field-traits";
import { useEntitySearch, useImeSearchGate, type EntitySearchStatus, type ImeSearchGate } from "./use-entity-search";

/** 一条建议:`value` 即填入输入框的文字;可带拼音列 / 别名 / 编码供过滤与高亮。 */
export interface FieldAutoCompleteOption extends Omit<ChineseQuerySubject, "name"> {
  value: string;
  /** 下拉里显示在 `value` 下方的淡色第二行(如内部型号 · 单位);填入输入框的仍是 `value`。缺省过滤也匹配它。 */
  description?: string;
}

export type FieldAutoCompleteItem = string | FieldAutoCompleteOption;

/** 远程建议:按输入取一批;`signal` 在被新输入取代 / 卸载时中止。 */
export type FieldAutoCompleteSuggest = (query: string, context: { signal: AbortSignal }) => Promise<readonly FieldAutoCompleteItem[]>;

export interface FieldAutoCompleteProps extends AntdFieldOwnProps {
  value?: string;
  onChange?: (value: string) => void;
  /** 静态建议;给了 `suggest` 时忽略。 */
  options?: readonly FieldAutoCompleteItem[];
  /** 远程建议;输入变化后防抖调用。 */
  suggest?: FieldAutoCompleteSuggest;
  /** 远程建议的防抖,默认 250ms。 */
  debounceMs?: number;
  /** 静态建议的过滤;缺省 `matchesChineseQuery`(含拼音 / 首字母),`false` 不过滤。 */
  filterOption?: false | ((query: string, option: FieldAutoCompleteOption) => boolean);
  placeholder?: string;
  /** 缺省 `"off"`(不弹浏览器输入历史);显式值原样生效。 */
  autoComplete?: string;
  disabled?: boolean;
  /** 默认 false。 */
  allowClear?: boolean;
  maxLength?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 选中一条建议(区别于打字);`option` 是这条建议(带拼音列等),之后 `onChange` 仍会以同一文字触发。 */
  onSelect?: (value: string, option: FieldAutoCompleteOption) => void;
  onFocus?: FocusEventHandler<HTMLElement>;
  /** `FormField validateTrigger="onBlur"` 靠它校验。 */
  onBlur?: FocusEventHandler<HTMLElement>;
  /** antd Select 实例(`focus()` / `blur()`);`FormField` 经它让 `form.focusField` 生效。 */
  ref?: Ref<AutoCompleteRef>;
  className?: string;
  "aria-label"?: string;
  /** 缺省取 `FIELD_AUTO_COMPLETE_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<FieldAutoCompleteLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
}

type AutoCompleteRef = GetRef<typeof AutoComplete>;

const NO_SUGGEST: FieldAutoCompleteSuggest = () => Promise.resolve([]);

function toOption(item: FieldAutoCompleteItem): FieldAutoCompleteOption {
  return typeof item === "string" ? { value: item } : item;
}

function defaultFilter(query: string, option: FieldAutoCompleteOption): boolean {
  const aliases = option.description ? [...(option.aliases ?? []), option.description] : option.aliases;
  return matchesChineseQuery(query, { ...option, aliases, name: option.value });
}

/** 静态建议按输入过滤;空输入列出全部。 */
function filterStatic(
  options: FieldAutoCompleteProps["options"],
  filterOption: FieldAutoCompleteProps["filterOption"],
  text: string,
): FieldAutoCompleteOption[] {
  const all = (options ?? []).map(toOption);
  const filter = filterOption ?? defaultFilter;
  if (filter === false || !text.trim()) return all;
  return all.filter((option) => filter(text, option));
}

/** 远程建议的下拉提示:加载中 / 失败 / 有输入却没建议;其余不出下拉。 */
function statusText(status: EntitySearchStatus, text: string, labels: FieldAutoCompleteLabels): string | null {
  if (status === "loading") return labels.loading;
  if (status === "failed") return labels.failed;
  return status === "ready" && text.trim() ? labels.empty : null;
}

function StatusContent({ text, testId }: { text: string; testId?: string }) {
  return (
    <span data-part="status" data-test-id={testId && `${testId}-status`} className="text-caption text-ink-soft">
      {text}
    </span>
  );
}

/**
 * 输入文字:按有没有 `value` 这个 prop 判受控(Form.Item 总会传这个键),不看它是不是空值;
 * 受控时 `undefined` 显示为空串 —— `form.resetFields()` / `setFieldsValue({ x: undefined })` 后输入框随之清空。
 * 与当前显示的文字相同的写入不回调:上屏时 compositionend 已回填,随后浏览器补发的 input 不再重复 `onChange`。
 */
function useText(props: FieldAutoCompleteProps) {
  const [own, setOwn] = useState("");
  const controlled = "value" in props;
  const text = controlled ? (props.value ?? "") : own;
  const shown = useRef(text);
  useLayoutEffect(() => {
    shown.current = text;
  });
  const setText = (next: string) => {
    if (next === shown.current) return;
    if (!controlled) setOwn(next);
    props.onChange?.(next);
  };
  return { text, setText };
}

/**
 * 远程建议:输入变化后防抖搜(组字中不搜,开始组字时撤下还在防抖的查询);上屏时经 `commitText` 回填值
 * (有的浏览器 compositionend 之后不再补发 input);清空输入时取消并清掉结果(`cancel()` 回到空闲,不出下拉)。
 */
function useSuggestions(props: FieldAutoCompleteProps, text: string, commitText: (next: string) => void) {
  const search = useEntitySearch<FieldAutoCompleteItem>({ load: props.suggest ?? NO_SUGGEST, debounceMs: props.debounceMs });
  const enabled = props.suggest !== undefined;
  const ime = useImeSearchGate(
    (next) => {
      if (!enabled) return;
      if (next.trim()) search.schedule(next);
      else search.cancel();
    },
    { onStart: search.pause, onCommit: commitText },
  );
  /** 显式清空(清除按钮 / 删光):不经组字闸门,立即作废;本次组字会话迟到的 compositionend 丢弃。 */
  const clear = () => {
    ime.reset();
    if (enabled) search.cancel();
  };
  const { options: staticOptions, filterOption } = props;
  const filtered = useMemo(
    () => (enabled ? null : filterStatic(staticOptions, filterOption, text)),
    [enabled, staticOptions, filterOption, text],
  );
  const remote = useMemo(() => search.items.map(toOption), [search.items]);
  const items = filtered ?? remote;
  return { items, status: enabled ? search.status : ("ready" as const), enabled, onType: ime.gate, clear, cancel: search.cancel, compositionHandlers: ime.compositionHandlers };
}

/**
 * 下拉开合 + Esc 层栈。只有真有东西可显示(有建议或有提示)时才交给 antd `open` 并登记一层:
 * antd 在没内容时自己不弹,却不回调关闭,若照登记,对话框的第一次 Esc 会被看不见的下拉吃掉。
 * 失焦时清掉自管的开合,之后异步到的 `options` 不会在没焦点的输入框上弹出下拉。
 */
function useSuggestOpen(props: FieldAutoCompleteProps, hasPopup: boolean) {
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = props.open !== undefined;
  const open = (controlled ? props.open === true : ownOpen) && hasPopup;
  const onOpenChange = (next: boolean) => {
    if (!controlled) setOwnOpen(next);
    props.onOpenChange?.(next);
  };
  useEscapeCapture(open, () => onOpenChange(false));
  const onBlur = () => {
    if (!controlled) setOwnOpen(false);
  };
  return { open, onOpenChange, onBlur };
}

function OptionContent({ option, text }: { option: FieldAutoCompleteOption; text: string }) {
  const main = <HighlightText text={option.value} query={text} subject={option} />;
  if (!option.description) return main;
  return (
    <div className="min-w-0">
      <div>{main}</div>
      <div data-part="option-description" className="truncate text-caption text-ink-soft">
        {option.description}
      </div>
    </div>
  );
}

function optionElements(items: readonly FieldAutoCompleteOption[], text: string) {
  return items.map((option) => ({ value: option.value, label: <OptionContent option={option} text={text} /> }));
}

/**
 * 打字 vs 选中:远程建议只由打字(antd `showSearch.onSearch`,选中建议不触发)驱动;选中只取消这次打字还没发出的请求。
 * `onChange` 只写值(选中、清空也走它),清空时顺带取消并清掉结果。
 */
function useInputHandlers(props: FieldAutoCompleteProps, setText: (next: string) => void, suggestions: ReturnType<typeof useSuggestions>) {
  const onChange = (next: string | undefined) => {
    const value = next ?? "";
    setText(value);
    if (!value.trim()) suggestions.clear();
  };
  const onSelect = (value: string) => {
    suggestions.cancel();
    props.onSelect?.(value, suggestions.items.find((item) => item.value === value) ?? { value });
  };
  return { onChange, onSelect, showSearch: { filterOption: false as const, onSearch: suggestions.onType } };
}

/**
 * antd AutoComplete 不转发组字事件:在它的根节点上听原生 compositionstart / compositionend(从输入框冒泡上来),
 * 不另包一层元素(栅格 / 筛选栏按子元素排版)。同时把实例交给宿主的 `ref`。
 */
function useCompositionRef(
  ref: Ref<AutoCompleteRef> | undefined,
  handlers: ImeSearchGate["compositionHandlers"],
  autoComplete: string | undefined,
) {
  const { ref: setRef, classNames, rootRef } = useOwnedInputAutoComplete<AutoCompleteRef>({
    autoComplete,
    hostRef: ref,
  });
  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const { onCompositionStart, onCompositionEnd } = handlers;
    element.addEventListener("compositionstart", onCompositionStart);
    element.addEventListener("compositionend", onCompositionEnd);
    return () => {
      element.removeEventListener("compositionstart", onCompositionStart);
      element.removeEventListener("compositionend", onCompositionEnd);
    };
  }, [handlers, rootRef]);
  return { setRef, classNames };
}

function fieldControlId(id: unknown, fallback: string | undefined): string | undefined {
  return typeof id === "string" ? id : fallback;
}

function hasPopup(optionCount: number, notFound: string | null): boolean {
  return optionCount > 0 || notFound !== null;
}

function statusNode(text: string | null, testId: string | undefined) {
  return text === null ? null : <StatusContent text={text} testId={testId} />;
}

function mergeBlur(openerBlur: () => void, onBlur?: FocusEventHandler<HTMLElement>): FocusEventHandler<HTMLElement> {
  return (event) => {
    openerBlur();
    onBlur?.(event);
  };
}

/** 在 `FormField` 里缺省 1 列。 */
export const FieldAutoComplete = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldAutoComplete(props: FieldAutoCompleteProps) {
  const labels = useDefaultLabels(FIELD_AUTO_COMPLETE_LABEL_CATALOG, props.labels, props.locale);
  const { id, testId, ref, onFocus, onBlur } = props;
  const wired = useAntdFieldProps(props);
  const { text, setText } = useText(props);
  const suggestions = useSuggestions(props, text, setText);
  const options = useMemo(() => optionElements(suggestions.items, text), [suggestions.items, text]);
  const notFound = suggestions.enabled ? statusText(suggestions.status, text, labels) : null;
  const opener = useSuggestOpen(props, hasPopup(options.length, notFound));
  const handlers = useInputHandlers(props, setText, suggestions);
  const { setRef, classNames } = useCompositionRef(ref, suggestions.compositionHandlers, props.autoComplete);
  return (
    <AutoComplete<string>
      {...wired}
      // 显式 `data-test-id` 由 useAntdFieldProps 交回调用方透传(与 fieldControl 展开 props 一致)
      data-test-id={props["data-test-id"] ?? wired["data-test-id"]}
      ref={setRef}
      classNames={classNames}
      id={fieldControlId(id, wired.id)}
      className={props.className ?? "w-full"}
      value={text}
      options={options}
      {...handlers}
      open={opener.open}
      onOpenChange={opener.onOpenChange}
      onFocus={onFocus}
      onBlur={mergeBlur(opener.onBlur, onBlur)}
      // 没有提示时给 null:antd 才不弹出空下拉
      notFoundContent={statusNode(notFound, testId)}
      placeholder={props.placeholder}
      disabled={props.disabled}
      allowClear={props.allowClear ?? false}
      maxLength={props.maxLength}
      aria-label={props["aria-label"]}
    />
  );
}, 1);
