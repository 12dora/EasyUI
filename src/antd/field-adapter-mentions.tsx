"use client";

/**
 * `FieldMentions`:`@` 提及输入(antd `Mentions`,多行文本框),值是带提及的原文字符串。
 *
 *   <FieldMentions options={[{ value: "alice", label: "Alice" }]} value={text} onChange={setText} />
 *
 * - `prefix`:触发字符,缺省 `@`,可给数组(如 `["@", "#"]`);`split`:提及后插入的分隔,缺省空格;
 * - 候选默认按文本 `label`(字符串 / 数字)、`value` 与可选 `subject`(拼音 / 首字母 / 别名 / 编码)走库内中文匹配,全角 / 大小写折叠,同 `FieldSelect`
 *   (`filterOption` 可换,`false` 不过滤;节点型 `label` 只按 `value` 与 `subject` 匹配);远程候选用 `onSearch(text, prefix)` 取数后更新 `options`,
 *   取数期间给 `loading`;
 * - `getMentions(text, { prefix, split })`:从原文里取出所有提及(`{ prefix, value }[]`),提交前校验 / 通知用;
 * - 接入 `Field` / `FormField`(id / aria / 错误态 / 尺寸 / testId,`ref` 的 focus / blur);`disabled` 只在为 true 时下发;
 * - 候选浮层展开期间文本框报告 `role="combobox"` + `aria-expanded`(开合由 antd 的测量节点推知,antd 不暴露开合回调;
 *   观察器挂在稳定的 DOM 根上,DOM 变了当即写回属性):Esc 层栈据此让出,第一次 Esc 只收候选,第二次才关所在对话框 / 侧滑。
 */

import { Mentions } from "antd";
import type { MentionsOptionProps, MentionsRef } from "antd/es/mentions";
import { useCallback, useEffect, useRef, useState, type FocusEventHandler, type Ref } from "react";

import { inputAutoComplete } from "../autocomplete-default";
import type { UiLocale } from "../label-locale";
import { matchesChineseQuery, type ChineseQuerySubject } from "../search/chinese-query";
import { useDefaultLabels } from "../use-default-labels";
import { useFieldExtraProps, type FieldExtraOwnProps } from "./field-extra-common";
import { FIELD_MENTIONS_LABEL_CATALOG, type FieldMentionsLabels } from "./field-extra-labels";
import { withFormFieldDefaultSpan } from "./form-field-traits";

/** 一条候选:`value` 是写进文本的提及名,`label` 是下拉里的显示。 */
export interface FieldMentionsOption extends MentionsOptionProps {
  /** 搜索用的检索主体(同 `FieldSelectOption.subject`,含拼音 / 首字母列):「wxm」能搜到「王小明」;不显示。 */
  subject?: ChineseQuerySubject;
}

/** 原文里的一处提及:触发字符与其后的名字。 */
export interface FieldMentionsEntity {
  prefix: string;
  value: string;
}

/** `getMentions` 的解析配置,与 `FieldMentions` 的 `prefix` / `split` 一致。 */
export interface FieldMentionsParseConfig {
  prefix?: string | string[];
  split?: string;
}

/** 取出原文里的全部提及(antd `Mentions.getMentions`);`prefix` / `split` 缺省同组件。 */
export function getMentions(text: string, config?: FieldMentionsParseConfig): FieldMentionsEntity[] {
  return Mentions.getMentions(text, config);
}

export interface FieldMentionsProps extends FieldExtraOwnProps {
  value?: string;
  onChange?: (value: string) => void;
  options?: FieldMentionsOption[];
  /** 触发字符;缺省 `@`。 */
  prefix?: string | string[];
  /** 提及后插入的分隔;缺省空格。 */
  split?: string;
  /** 自定义候选过滤;`false` 不过滤。 */
  filterOption?: false | ((input: string, option: FieldMentionsOption) => boolean);
  /** 输入触发字符后的检索回调(远程候选)。 */
  onSearch?: (text: string, prefix: string) => void;
  /** 选中一条候选。 */
  onSelect?: (option: FieldMentionsOption, prefix: string) => void;
  /** 候选加载中。 */
  loading?: boolean;
  placeholder?: string;
  /** 缺省 `"off"`(不弹浏览器输入历史);显式值原样生效。 */
  autoComplete?: string;
  /** 缺省 2 行。 */
  rows?: number;
  allowClear?: boolean;
  maxLength?: number;
  onFocus?: FocusEventHandler<HTMLTextAreaElement>;
  /** `FormField validateTrigger="onBlur"` 靠它校验。 */
  onBlur?: FocusEventHandler<HTMLTextAreaElement>;
  /** antd Mentions 实例(`focus()` / `blur()`);`FormField` 经它让 `form.focusField` 生效。 */
  ref?: Ref<MentionsRef>;
  /** 缺省取 `FIELD_MENTIONS_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<FieldMentionsLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
}

function textOf(label: unknown): string | null {
  return typeof label === "string" || typeof label === "number" ? String(label) : null;
}

/** 候选的检索主体:名称取文本 `label`(没有时取 `value`),`value` 记为编码,并入宿主给的 `subject`。 */
function subjectOf(option: FieldMentionsOption): ChineseQuerySubject {
  const value = typeof option.value === "string" ? option.value : "";
  const own = option.subject;
  return {
    ...own,
    name: textOf(option.label) ?? value,
    aliases: [...(own?.aliases ?? []), own?.name],
    codes: [...(own?.codes ?? []), value],
  };
}

/** 缺省过滤:与 `FieldSelect` 同一套中文匹配(全角 / 大小写折叠,带 `subject` 时含拼音 / 首字母)。 */
function matchMention(input: string, option: FieldMentionsOption): boolean {
  return matchesChineseQuery(input, subjectOf(option));
}

const MEASURE_SELECTOR = '[class*="mentions-measure"]';
const OBSERVE: MutationObserverInit = { childList: true, subtree: true };

interface Watch {
  root: Element;
  observer: MutationObserver;
}

/**
 * antd 在候选展开期间才渲染测量节点(`*-mentions-measure`):据此得到开合,变化时才重渲。
 *
 * antd 每次提交都换一个新的 ref 实例(`useImperativeHandle` 不带依赖),但 DOM 根不变:观察器挂在 DOM 根上,
 * 根没换就一直挂着(换 ref 实例时拆了重挂,会漏掉同一次提交里候选的展开);挂上新根时先读一次当前开合。
 * 读到的开合同步写到文本框的 `aria-expanded` 上(观察器回调是微任务,早于下一次按键):Esc 层栈读 DOM 做决定,
 * 不等 React 重渲。
 */
function useSuggestionsOpen(): { open: boolean; attach: (node: MentionsRef | null) => void } {
  const [open, setOpen] = useState(false);
  const watch = useRef<Watch | null>(null);
  const attach = useCallback((node: MentionsRef | null) => {
    const root = node?.nativeElement;
    if (!root || watch.current?.root === root) return;
    watch.current?.observer.disconnect();
    const sync = () => {
      const expanded = root.querySelector(MEASURE_SELECTOR) !== null;
      root.querySelector("textarea")?.setAttribute("aria-expanded", String(expanded));
      setOpen(expanded);
    };
    const observer = new MutationObserver(sync);
    observer.observe(root, OBSERVE);
    watch.current = { root, observer };
    sync();
  }, []);
  // 卸载时断开(读当时挂着的那一个);StrictMode 的卸载 → 重挂演练里重新接上同一个根。
  useEffect(() => {
    watch.current?.observer.observe(watch.current.root, OBSERVE);
    return () => watch.current?.observer.disconnect();
  }, []);
  return { open, attach };
}

function assignRef(ref: Ref<MentionsRef> | undefined, node: MentionsRef | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

/** 提及输入:多行文本框,缺省整行。 */
export const FieldMentions = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldMentions(props: FieldMentionsProps) {
  const labels = useDefaultLabels(FIELD_MENTIONS_LABEL_CATALOG, props.labels, props.locale);
  const wired = useFieldExtraProps(props);
  const suggestions = useSuggestionsOpen();
  const { attach } = suggestions;
  const hostRef = props.ref;
  const setRef = useCallback(
    (node: MentionsRef | null) => {
      attach(node);
      assignRef(hostRef, node);
    },
    [attach, hostRef],
  );
  return (
    <Mentions
      {...wired}
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={suggestions.open}
      ref={setRef}
      className={props.className}
      aria-label={props["aria-label"]}
      value={props.value}
      onChange={(next) => props.onChange?.(next)}
      options={props.options}
      prefix={props.prefix}
      split={props.split}
      filterOption={props.filterOption ?? matchMention}
      onSearch={props.onSearch}
      onSelect={props.onSelect}
      loading={props.loading}
      placeholder={props.placeholder ?? labels.placeholder}
      autoComplete={inputAutoComplete(props.autoComplete, undefined)}
      rows={props.rows ?? 2}
      allowClear={props.allowClear}
      maxLength={props.maxLength}
      onFocus={props.onFocus}
      onBlur={props.onBlur}
    />
  );
}, "full");
