"use client";

/**
 * `FieldTagInput`:antd `Select mode="tags"` 的标签输入。下拉缺省不展开(只在给 `suggestions` 时展开),
 * 回车 / 分隔符(逗号、顿号、分号、换行)/ 失焦都会落成标签;值是 `string[]`。
 * 去首尾空白、去重(rc-select 本身也去重,不提供重复标签)、`normalize` 自定义规整;`max` 达到上限、`maxLength` 超长时
 * 在控件下方给行内提示(下拉收着,antd 自己的上限提示看不到),提示经 aria-describedby 关联到输入框;
 * 超长的文字留在输入框里改,不丢。规整、超长拒收与上限只管这次新输入的项:当前值里已有的标签(历史数据可能超长 / 超量)
 * 原样保留,直到用户自己删掉;已有数量达到或超过 `max` 时不再收新标签。
 * 上限只在本组件规整 / 拒收 / 去重之后实施(不交给 rc-select 的 `maxCount`:它在去重之前按原始分词截断,会漏收合法新项);
 * 满了以后输入框只能删字,候选项与 antd 按输入文字合成的候选都禁选(读屏读出不可用),留在框里的拒收文字可删改;
 * 超长与满额同时成立时两条提示都显示。`maxTagCount`(数字或 `"responsive"`)把放不下的标签收成「+N」(与 `TreePicker` 同一个折叠项,testId `${testId}-rest`)。
 *
 * 输入框里待改的文字与超长提示:自己 onChange 之后的那一次取值视为回传(保留,拒收文字照样可改);之后值内容变了
 * 就是宿主外部换值(`setFieldsValue`、受控换值),清掉。内容相同的新记录分不出来 —— 同一字段实例复用于多条记录时,
 * 宿主须按记录给字段 `key`(或 `form.resetFields()`)丢弃待改文字。
 */

import { Select, Tag, type GetRef, type SelectProps } from "antd";
import { useId, useState, type ReactElement } from "react";

import { useOwnedInputAutoComplete } from "../autocomplete-default";

import type { UiLocale } from "../label-locale";
import { usePopupEscape, type PopupOpenProps } from "../primitives/use-popup-escape";
import { useDefaultLabels } from "../use-default-labels";
import { useAntdFieldProps, type AntdFieldOwnProps } from "./field-adapters";
import { withFormFieldDefaultSpan } from "./form-field-traits";
import { FIELD_TAG_INPUT_LABEL_CATALOG, type FieldTagInputLabels } from "./field-adapters-more-labels";
import { renderSelectRest } from "./select-rest";

type CustomTagProps = Parameters<NonNullable<SelectProps["tagRender"]>>[0];

const TAG_INPUT_SEPARATORS = [",", "，", "、", ";", "；", "\n"];

export interface FieldTagInputProps extends AntdFieldOwnProps {
  value?: string[];
  onChange?: (tags: string[]) => void;
  /** 标签数量上限:达到后不再收新标签(当前值里已超量的不截断)。 */
  max?: number;
  /** 单个新标签的字数上限;超长的不收,给行内提示(当前值里已有的超长标签保留)。 */
  maxLength?: number;
  /** 自定义规整(在去空白之后);返回空串即丢弃。 */
  normalize?: (tag: string) => string;
  /** 候选项:给了才展开下拉。 */
  suggestions?: readonly string[];
  /** 标签折叠:数字 = 最多显示几个;`"responsive"` = 按宽度,放不下的收成「+N」(同 `TreePicker` 多选)。缺省全部显示、换行。 */
  maxTagCount?: number | "responsive";
  placeholder?: string;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  labels?: Partial<FieldTagInputLabels>;
  locale?: UiLocale;
  "aria-label"?: string;
}

interface NormalizeOptions {
  /** 当前值:其中的标签原样保留(不规整、不查超长、不计入截断)。 */
  existing?: readonly string[];
  max?: number;
  maxLength?: number;
  normalize?: (tag: string) => string;
}

export interface NormalizedTags {
  tags: string[];
  /** 第一个超长被丢的标签(放回输入框继续改);没有为 null。 */
  rejected: string | null;
}

function normalizeOne(item: string, normalize: NormalizeOptions["normalize"]): string {
  const trimmed = item.trim();
  return normalize ? normalize(trimmed) : trimmed;
}

function tooLong(tag: string, maxLength: number | undefined): boolean {
  return maxLength !== undefined && tag.length > maxLength;
}

/** 新输入的项:规整后丢空 / 去重 / 超长拒收;没有余量时不收。 */
function newTags(raw: readonly string[], kept: ReadonlySet<string>, options: NormalizeOptions): NormalizedTags {
  const room = options.max === undefined ? Infinity : Math.max(0, options.max - kept.size);
  const tags: string[] = [];
  let rejected: string | null = null;
  for (const item of raw) {
    if (kept.has(item)) continue;
    const tag = normalizeOne(item, options.normalize);
    if (!tag || kept.has(tag) || tags.includes(tag)) continue;
    if (tooLong(tag, options.maxLength)) rejected ??= tag;
    else if (tags.length < room) tags.push(tag);
  }
  return { tags, rejected };
}

/**
 * `existing`(当前值)里的项原样保留(不规整、不查超长、超量也不截断);其余新项:
 * 去空白 → 自定义规整 → 丢空 / 超长 → 去重 → 总数到 `max` 后不再收。已有项保持原位,新项接在后面。
 */
export function normalizeTags(raw: readonly string[], options: NormalizeOptions): NormalizedTags {
  const existing = options.existing ?? [];
  const kept = new Set(raw.filter((item) => existing.includes(item)));
  const added = newTags(raw, kept, options);
  return { tags: [...kept, ...added.tags], rejected: added.rejected };
}

function fill(template: string, key: string, value: number | undefined): string {
  return template.replace(`{${key}}`, String(value ?? ""));
}

interface TagMessage {
  key: "tooLong" | "maxReached";
  text: string;
  error: boolean;
}

function sameTags(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((tag, index) => tag === b[index]);
}

/**
 * 行内提示:超长(只对应产生它的那次取值,外部换值时状态本身也清掉,见 `useTagDraft`)与满额可同时成立,两条都给 ——
 * 满额时框里的拒收文字改短了也加不进去,原因要看得到。
 */
function messagesOf(labels: FieldTagInputLabels, props: FieldTagInputProps, value: readonly string[], rejectedFor: readonly string[] | null): TagMessage[] {
  const messages: TagMessage[] = [];
  if (rejectedFor !== null && sameTags(rejectedFor, value)) messages.push({ key: "tooLong", text: fill(labels.tooLong, "maxLength", props.maxLength), error: true });
  if (isFull(value, props.max)) messages.push({ key: "maxReached", text: fill(labels.maxReached, "max", props.max), error: false });
  return messages;
}

function partTestId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

function tagRenderer(testId: string | undefined, value: readonly string[]) {
  return function renderTag({ label, value: tag, closable, onClose }: CustomTagProps): ReactElement {
    const index = value.indexOf(String(tag));
    return (
      <Tag
        closable={closable}
        onClose={onClose}
        onMouseDown={(event) => event.preventDefault()}
        data-test-id={partTestId(testId, `tag-${index}`)}
        className="me-1"
      >
        {label}
      </Tag>
    );
  };
}

const EMPTY: readonly string[] = [];

/**
 * 上次看到的值,与自己 onChange 刚发出的值(只在紧接着的那一次渲染里算回传,随即作废:宿主拒收 / 同批改回旧值后,
 * 以后的外部取值不会被误认成自己的回传)。
 */
interface ValueSync {
  readonly seen: readonly string[];
  readonly echo: readonly string[] | null;
}

function isFull(value: readonly string[], max: number | undefined): boolean {
  return max !== undefined && value.length >= max;
}

/**
 * 输入框文字与超长提示的状态。外部换值(值内容变了、又不是自己 onChange 的回传)时清空,
 * 免得上一条记录的待改文字留在框里、换回原值时旧错误复活;自己的回传保留,拒收的文字照样可改。
 * 父级每次渲染复制同内容数组、连续输入(只改输入框文字)都不算换值。
 */
function useTagDraft(value: readonly string[]) {
  const [rejectedFor, setRejectedFor] = useState<readonly string[] | null>(null);
  const [search, setSearch] = useState("");
  const [sync, setSync] = useState<ValueSync>({ seen: value, echo: null });
  const changed = !sameTags(sync.seen, value);
  if (changed || sync.echo !== null) {
    // 渲染期按 props 校正状态(React 允许的派生写法),同一次渲染就生效、不闪旧文字;echo 在这里一并作废。
    setSync({ seen: value, echo: null });
    if (changed && (sync.echo === null || !sameTags(sync.echo, value))) {
      setSearch("");
      setRejectedFor(null);
    }
  }
  const expectEcho = (tags: readonly string[]) => setSync((current) => ({ ...current, echo: tags }));
  return { rejectedFor, setRejectedFor, search, setSearch, expectEcho };
}

function useTagInput(props: FieldTagInputProps) {
  const { value = EMPTY as string[], onChange, max, maxLength, normalize, suggestions } = props;
  const draft = useTagDraft(value);
  const { search, setSearch, setRejectedFor, expectEcho } = draft;
  const hasSuggestions = suggestions !== undefined;
  const opener = usePopupEscape(props, hasSuggestions);
  const full = isFull(value, max);
  const commit = (next: string[]) => {
    const result = normalizeTags(next, { existing: value, max, maxLength, normalize });
    if (next.some((tag) => !value.includes(tag))) {
      setRejectedFor(result.rejected === null ? null : result.tags);
      setSearch(result.rejected ?? "");
    } else {
      // 只删标签:框里待改的文字与它的超长提示留着(提示跟到新值上)。
      setRejectedFor((current) => (current === null ? null : result.tags));
    }
    if (!sameTags(result.tags, value)) expectEcho(result.tags);
    onChange?.(result.tags);
  };
  // 满了:只能删字(留在框里的拒收文字仍可删改短),不能再输入新标签。
  const onSearch = (text: string) => {
    if (!full || text.length < search.length) setSearch(text);
  };
  return { value, search, onSearch, commit, hasSuggestions, opener, rejectedFor: draft.rejectedFor, suggestions, full };
}

function fieldIdOf(id: unknown, fallback: string | undefined): string | undefined {
  return typeof id === "string" ? id : fallback;
}

function describedByOf(existing: string | undefined, messageId: string, show: boolean): string | undefined {
  const joined = [existing, show ? messageId : undefined].filter(Boolean).join(" ");
  return joined || undefined;
}

interface TagOption {
  value: string;
  label: string;
  disabled: boolean;
}

/**
 * 满了以后:未选的候选禁选(已选的仍可点掉);框里的文字也给一个禁用候选 —— rc-select tags 模式遇到同值的禁用项
 * 就不再合成可选的搜索候选,回车 / 分隔符也不收它(文字留在框里可改)。
 */
function tagOptions(suggestions: readonly string[] | undefined, value: readonly string[], full: boolean, search: string): TagOption[] | undefined {
  const listed = suggestions?.map((item) => ({ value: item, label: item, disabled: full && !value.includes(item) }));
  if (!full || !search.trim()) return listed;
  const blocked = [...new Set([search, search.trim()])]
    .filter((text) => !value.includes(text) && !suggestions?.includes(text))
    .map((text) => ({ value: text, label: text, disabled: true }));
  return [...blocked, ...(listed ?? [])];
}

function popupOf(hasSuggestions: boolean, opener: PopupOpenProps): PopupOpenProps {
  return hasSuggestions ? opener : { open: false };
}

function messageClass(error: boolean | undefined): string {
  return error ? "text-caption text-[rgb(var(--signal-ink))]" : "text-caption text-ink-soft";
}

function TagInputMessage({ id, messages, testId }: { id: string; messages: readonly TagMessage[]; testId?: string }) {
  return (
    <span id={id} role="status" aria-live="polite" className="flex flex-wrap gap-x-2" data-test-id={partTestId(testId, "message")}>
      {messages.map((message) => (
        <span key={message.key} className={messageClass(message.error)} data-part={message.key}>
          {message.text}
        </span>
      ))}
    </span>
  );
}

/** 缺省跨 2 列:多个标签并排,1 列放两三个就折行。 */
export const FieldTagInput = /* @__PURE__ */ withFormFieldDefaultSpan(function FieldTagInput(props: FieldTagInputProps) {
  const { labels: own, locale, testId, className, ...rest } = props;
  const labels = useDefaultLabels(FIELD_TAG_INPUT_LABEL_CATALOG, own, locale);
  const { value, search, onSearch, commit, hasSuggestions, opener, rejectedFor, suggestions, full } = useTagInput(props);
  const wired = useAntdFieldProps({ ...rest, testId });
  const messageId = useId();
  const messages = messagesOf(labels, props, value, rejectedFor);
  const { ref: setSelectRef, classNames: selectClassNames } = useOwnedInputAutoComplete<GetRef<typeof Select>>();
  return (
    <div className={`flex flex-col gap-1 ${className ?? ""}`}>
      <Select<string[]>
        ref={setSelectRef}
        classNames={selectClassNames}
        mode="tags"
        aria-label={rest["aria-label"]}
        placeholder={rest.placeholder ?? labels.placeholder}
        disabled={rest.disabled}
        {...wired}
        id={fieldIdOf(rest.id, wired.id)}
        aria-describedby={describedByOf(wired["aria-describedby"], messageId, messages.length > 0)}
        value={value}
        onChange={commit}
        searchValue={search}
        onSearch={onSearch}
        // 满额时不切分:分隔符会让 antd 把框里文字切走又不提交,留下空框与旧提示;关掉后它只是一个更长的输入，按现有规则拒绝。
        tokenSeparators={full ? undefined : TAG_INPUT_SEPARATORS}
        suffixIcon={null}
        notFoundContent={null}
        options={tagOptions(suggestions, value, full, search)}
        tagRender={tagRenderer(testId, value)}
        maxTagCount={rest.maxTagCount}
        maxTagPlaceholder={renderSelectRest(testId)}
        {...popupOf(hasSuggestions, opener)}
      />
      {/* 常驻 live region:内容变化才会被读出 */}
      <TagInputMessage id={messageId} messages={messages} testId={testId} />
    </div>
  );
}, 2);
