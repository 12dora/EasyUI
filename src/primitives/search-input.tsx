"use client";

import type { UiLocale } from "../label-locale";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CompositionEvent,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useStandardControlSize, type ControlSize, type StandardControlSize } from "../control-size";
import { Icon } from "../icons/icon";
import { useDefaultLabels } from "../use-default-labels";
import { useFieldContext } from "./field-context";
import { Input, type ControlWidth } from "./field";
import { isImeKeyEvent } from "./ime";
import { SEARCH_INPUT_DEBOUNCE_MS } from "./search-debounce";
import { SEARCH_INPUT_LABEL_CATALOG, type SearchInputLabels } from "./search-input-labels";

export { SEARCH_INPUT_LABEL_CATALOG, type SearchInputLabels } from "./search-input-labels";

export { SEARCH_INPUT_DEBOUNCE_MS } from "./search-debounce";

/** 缺省宽度(px):筛选栏里一个关键字框的常见宽度。 */
const DEFAULT_WIDTH = 224;

export interface SearchInputProps {
  /** 已生效的关键字(受控,通常来自 URL / `table.query.q`);外部改了它,输入框草稿随之同步。 */
  value?: string;
  /** 非受控时的初始关键字。 */
  defaultValue?: string;
  /** 关键字生效时回调:停止输入 `debounceMs` 后、回车、点搜索、点清除。只报生效值,不报每次按键。 */
  onChange?: (next: string) => void;
  /** 停止输入多久后生效,缺省 300ms;0 = 每次输入立即生效。输入法组字期间不计时。 */
  debounceMs?: number;
  placeholder?: string;
  labels?: Partial<SearchInputLabels>;
  locale?: UiLocale;
  /** 输入框 `${testId}-input`、搜索按钮 `${testId}-submit`、清除按钮 `${testId}-reset`;根节点为 `testId`。 */
  testId?: string;
  /** 追加到根节点。 */
  className?: string;
  /** 尺寸档;缺省读所在 Field → ControlSizeProvider(FilterBar 内为 sm)→ md。 */
  size?: ControlSize;
  /** 宽度,缺省 224px;`full` 占满容器,`auto` 用输入框固有宽度。 */
  width?: ControlWidth;
  disabled?: boolean;
  /** 是否显示搜索按钮,缺省 true。 */
  submitButton?: boolean;
}

/** 框内按钮的视觉尺寸 / 图标尺寸 / 输入框右内边距(按是否有搜索按钮预留 1 或 2 个按钮位,文字不钻到按钮底下)。 */
const SIZE_GEOMETRY = {
  sm: { button: "size-5", icon: 14, pad: ["pr-7", "pr-12"] },
  md: { button: "size-6", icon: 14, pad: ["pr-8", "pr-14"] },
  lg: { button: "size-8", icon: 16, pad: ["pr-10", "pr-[4.5rem]"] },
} as const satisfies Record<StandardControlSize, { button: string; icon: 14 | 16; pad: readonly [string, string] }>;

const BUTTON_CLASS =
  "easy-hit flex shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-faint " +
  "hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))] " +
  "disabled:pointer-events-none disabled:opacity-50";

interface SearchDraftOptions {
  value?: string;
  defaultValue: string;
  onChange?: (next: string) => void;
  debounceMs: number;
}

/** 最新值的 ref:定时器回调里读,不因宿主每次渲染换了闭包而调到旧的 onChange。 */
function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

/**
 * 生效值变了之后怎么处理草稿:新值在「报出未回」的列表里 = 宿主写回的回声(可能滞后于更新的一次报出),
 * 不动草稿,列表丢掉它及更早的项;不在列表里 = 外部真改了(URL 恢复、清除筛选),同步草稿并清空列表。
 */
function resyncAfterApplied(pending: readonly string[], applied: string): { echo: boolean; pending: string[] } {
  const at = pending.indexOf(applied);
  if (at === -1) return { echo: false, pending: [] };
  return { echo: true, pending: pending.slice(at + 1) };
}

/**
 * 生效值(受控 `value` 或内部 state)与草稿。外部改了生效值时在渲染期同步草稿并递增 `syncs`(挂起的节流据此作废);
 * 宿主异步写回本组件报出过的值时不覆盖草稿 —— 否则写回途中用户多打的字会被吞掉。
 */
function useAppliedDraft(value: string | undefined, defaultValue: string) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState(defaultValue);
  const applied = controlled ? value : inner;
  const [draft, setDraft] = useState(applied);
  const [seen, setSeen] = useState(applied);
  const [pending, setPending] = useState<readonly string[]>([]);
  const [syncs, setSyncs] = useState(0);
  if (seen !== applied) {
    const plan = resyncAfterApplied(pending, applied);
    setSeen(applied);
    setPending(plan.pending);
    if (!plan.echo) {
      setDraft(applied);
      setSyncs(syncs + 1);
    }
  }
  const markApplied = (next: string) => {
    setPending((list) => [...list, next]);
    if (!controlled) setInner(next);
  };
  return { applied, draft, setDraft, markApplied, syncs };
}

function useSearchDraft({ value, defaultValue, onChange, debounceMs }: SearchDraftOptions) {
  const { applied, draft, setDraft, markApplied, syncs } = useAppliedDraft(value, defaultValue);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const composing = useRef(false);
  const latest = useLatest({ onChange, applied, markApplied, syncs });
  useEffect(() => () => clearTimeout(timer.current), []);
  // 外部改了生效值:挂起的节流作废(回调里也按 syncs 再核一次,防止 effect 晚于定时器)。
  useEffect(() => () => clearTimeout(timer.current), [syncs]);

  const cancel = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
  };
  /** 立即生效(回车 / 搜索 / 清除):明确的操作,即使与当前生效值相同也报出(当作刷新)。 */
  const commit = (next: string) => {
    cancel();
    latest.current.markApplied(next);
    latest.current.onChange?.(next);
  };
  /** 输入停顿后生效:与当前生效值相同则不报,免得删了又打回原样也重置分页。 */
  const settle = (next: string) => {
    if (next !== latest.current.applied) commit(next);
  };
  const schedule = (next: string) => {
    cancel();
    if (debounceMs <= 0) return settle(next);
    const scheduledAt = latest.current.syncs;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      if (latest.current.syncs === scheduledAt) settle(next);
    }, debounceMs);
  };

  return {
    draft,
    commit,
    onInputChange(event: ChangeEvent<HTMLInputElement>) {
      const next = event.target.value;
      setDraft(next);
      // 组字中:compositionstart 已停表,等 compositionend 再计时。
      if (!composing.current && !(event.nativeEvent as InputEvent).isComposing) schedule(next);
    },
    onCompositionStart() {
      composing.current = true;
      cancel();
    },
    onCompositionEnd(event: CompositionEvent<HTMLInputElement>) {
      composing.current = false;
      schedule(event.currentTarget.value);
    },
    onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
      if (event.key !== "Enter" || composing.current || isImeKeyEvent(event.nativeEvent)) return;
      event.preventDefault();
      commit(event.currentTarget.value);
    },
    clear() {
      setDraft("");
      commit("");
    },
  };
}

function rootBox(width: ControlWidth): { className: string; style?: CSSProperties } {
  if (typeof width === "number") return { className: "block max-w-full", style: { width } };
  return { className: width === "full" ? "block w-full" : "inline-block w-auto max-w-full" };
}

interface InlineButtonProps {
  label: string;
  className: string;
  disabled?: boolean;
  onClick: () => void;
  testId?: string;
  part: string;
  children: ReactNode;
}

function InlineButton({ label, className, disabled, onClick, testId, part, children }: InlineButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`${BUTTON_CLASS} ${className}`}
      disabled={disabled}
      onClick={onClick}
      data-part={part}
      data-test-id={testId}
    >
      {children}
    </button>
  );
}

/** 与 Input 同一解析顺序(自身 → Field → ControlSizeProvider → md),框内按钮跟着同档缩放。 */
function useSearchInputSize(size: ControlSize | undefined) {
  const field = useFieldContext();
  const resolved = useStandardControlSize(size ?? field?.size);
  return { resolved, geometry: SIZE_GEOMETRY[resolved], fieldLabelled: Boolean(field?.labelId) };
}

function partTestIds(testId: string | undefined) {
  if (!testId) return { input: undefined, submit: undefined, reset: undefined };
  return { input: `${testId}-input`, submit: `${testId}-submit`, reset: `${testId}-reset` };
}

/**
 * 输入框的读屏名:在带标签的 Field 里不给(由 `<label for>` 命名,不被「搜索」盖掉);
 * 否则用占位文字,没有占位才用「搜索」—— 尽量与搜索按钮的名字区分开。
 */
function inputName(fieldLabelled: boolean, placeholder: string | undefined, text: SearchInputLabels): string | undefined {
  if (fieldLabelled) return undefined;
  return placeholder || text.search;
}

interface SearchInputButtonsProps {
  showClear: boolean;
  showSubmit: boolean;
  disabled?: boolean;
  text: SearchInputLabels;
  geometry: (typeof SIZE_GEOMETRY)[StandardControlSize];
  ids: ReturnType<typeof partTestIds>;
  onClear: () => void;
  onSubmit: () => void;
}

/** 框内右侧:清除(有草稿才出现)+ 搜索。 */
function SearchInputButtons({ showClear, showSubmit, disabled, text, geometry, ids, onClear, onSubmit }: SearchInputButtonsProps) {
  return (
    <span className="absolute inset-y-0 right-1 flex items-center gap-0.5">
      {showClear ? (
        <InlineButton label={text.clear} className={geometry.button} disabled={disabled} onClick={onClear} part="search-input-clear" testId={ids.reset}>
          <Icon glyph="x" size={geometry.icon} />
        </InlineButton>
      ) : null}
      {showSubmit ? (
        <InlineButton label={text.search} className={geometry.button} disabled={disabled} onClick={onSubmit} part="search-input-submit" testId={ids.submit}>
          <Icon glyph="search" size={geometry.icon} />
        </InlineButton>
      ) : null}
    </span>
  );
}

/**
 * 关键字搜索框:边打边搜,但停下来才生效;回车与搜索按钮立刻生效,不等节流;输入法组字期间不计时、
 * 组字中的回车不提交。外部改了生效值(从 URL 恢复、清除筛选)时同步草稿。不 trim,原样报出。
 *
 * 宿主接表格查询:`<SearchInput value={table.query.q} onChange={(q) => table.setSearch("q", q)} />`。
 */
export function SearchInput({
  value,
  defaultValue = "",
  onChange,
  debounceMs = SEARCH_INPUT_DEBOUNCE_MS,
  labels,
  locale,
  testId,
  className = "",
  size,
  width = DEFAULT_WIDTH,
  disabled,
  submitButton = true,
  placeholder,
}: SearchInputProps) {
  const text = useDefaultLabels(SEARCH_INPUT_LABEL_CATALOG, labels, locale);
  const { resolved, geometry, fieldLabelled } = useSearchInputSize(size);
  const search = useSearchDraft({ value, defaultValue, onChange, debounceMs });
  const inputRef = useRef<HTMLInputElement>(null);
  const box = rootBox(width);
  const ids = partTestIds(testId);
  return (
    <div className={`relative ${box.className} ${className}`} style={box.style} data-part="search-input" data-test-id={testId}>
      <Input
        ref={inputRef}
        type="text"
        size={resolved}
        value={search.draft}
        placeholder={placeholder}
        aria-label={inputName(fieldLabelled, placeholder, text)}
        disabled={disabled}
        className={geometry.pad[Number(submitButton)]}
        onChange={search.onInputChange}
        onCompositionStart={search.onCompositionStart}
        onCompositionEnd={search.onCompositionEnd}
        onKeyDown={search.onKeyDown}
        testId={ids.input}
      />
      <SearchInputButtons
        showClear={search.draft !== ""}
        showSubmit={submitButton}
        disabled={disabled}
        text={text}
        geometry={geometry}
        ids={ids}
        onClear={() => {
          search.clear();
          inputRef.current?.focus();
        }}
        onSubmit={() => search.commit(search.draft)}
      />
    </div>
  );
}
