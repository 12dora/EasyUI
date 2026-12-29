"use client";

/**
 * `searchColumn({ suggest })` 的建议框(表头漏斗与手机卡片工具条共用一份):
 * 芯片(已选,可移除)→ 关键词输入框 → 建议列表(打开即顶层候选,打字过滤)。
 *
 * 焦点始终留在输入框:列表是 `role="listbox"`,输入框是 `combobox`,`aria-activedescendant` 指向高亮项;
 * ↑ / ↓ 移动高亮;单选时回车选中高亮项,多选时回车 / 空格勾 / 取消高亮项;没有高亮时回车按关键词检索;
 * Esc 先收起列表。鼠标按下不抢焦点。选中、勾选、移除芯片都立即写入(一次 `onWrite`),漏斗不关。
 */

import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import type { EntityPickerItem } from "../antd/entity-picker";
import { optionContent, safeLabel } from "../antd/entity-picker-options";
import type { EntitySearchStatus } from "../antd/use-entity-search";
import { formatNumber } from "../format";
import type { UiLocale } from "../label-locale";
import { verticalStepOf } from "../primitives/action-menu-keys";
import { Input } from "../primitives/field";
import { isImeKeyEvent } from "../primitives/ime";
import { RemovablePill } from "../primitives/removable-pill";
import { usePresenceList } from "../primitives/use-presence-list";
import { useDefaultLabels } from "../use-default-labels";
import { rememberItems, type SearchSuggest, type SearchSuggestBinding, type SuggestEntry, type SuggestSection } from "./search-suggest";
import { useSuggestChips, useSuggestList, type SuggestChips, type SuggestList } from "./search-suggest-hooks";
import { SEARCH_SUGGEST_LABEL_CATALOG, type SearchSuggestLabels } from "./search-suggest-labels";
import { rowStateOf, toggledIds, type SuggestRowState } from "./search-suggest-tree";

export interface SearchSuggestBoxProps<S extends EntityPickerItem> {
  config: SearchSuggest<S>;
  /** 关键词的查询参数(选中建议时一并清掉);只做建议的列没有。 */
  keywordParam?: string;
  /** URL 里 `config.param` 的当前值。 */
  ids: readonly string[];
  locale?: UiLocale;
  binding: SearchSuggestBinding;
}

const OPTION_CLASS = "flex min-h-8 items-center gap-2 px-2 text-body [@media(pointer:coarse)]:min-h-11";
/** 层级每深一层的缩进(px),叠在行内边距 8px 上。 */
const INDENT_PX = 16;

function statusText(status: EntitySearchStatus, labels: SearchSuggestLabels): string {
  if (status === "failed") return labels.failed;
  return status === "loading" ? labels.loading : labels.empty;
}

function StatusLine({ status, labels, testId }: { status: EntitySearchStatus; labels: SearchSuggestLabels; testId: string }) {
  return (
    <div role="status" data-part="status" data-status={status} data-test-id={testId} className={`px-2 py-1 text-caption ${status === "failed" ? "text-[rgb(var(--signal-ink))]" : "text-ink-faint"}`}>
      {statusText(status, labels)}
    </div>
  );
}

interface ListProps<S extends EntityPickerItem> {
  config: SearchSuggest<S>;
  list: SuggestList<S>;
  listId: string;
  labels: SearchSuggestLabels;
  query: string;
  /** 已选 id(多选时决定各行勾选态)。 */
  selected: ReadonlySet<string>;
  testId: string;
  onChoose: (item: S) => void;
}

/** 行首勾选框只作显示(行本身是可点的 option,焦点留在输入框);半选经 DOM 属性 `indeterminate` 设置。 */
function RowCheck({ state, testId }: { state: SuggestRowState; testId: string }) {
  return (
    <input
      type="checkbox"
      tabIndex={-1}
      aria-hidden
      readOnly
      checked={state === "checked" || state === "implied"}
      ref={(node) => {
        if (node) node.indeterminate = state === "mixed";
      }}
      className={`pointer-events-none size-4 shrink-0 accent-[rgb(var(--action))] ${state === "implied" ? "opacity-60" : ""}`}
      data-test-id={testId}
    />
  );
}

function safeCount<S>(item: S, getCount: ((item: S) => number | null | undefined) | undefined): number | null {
  try {
    const count = getCount?.(item);
    return typeof count === "number" && Number.isFinite(count) ? count : null;
  } catch {
    return null;
  }
}

/** 多选时的勾选态与读屏属性;已含在已勾上级中的行禁用并说明原因。单选时 `aria-selected` 跟随高亮(同 0.57)。 */
function optionState<S extends EntityPickerItem>(props: ListProps<S>, id: string, active: boolean) {
  if (!props.config.multiple) return { state: null, aria: { "aria-selected": active } };
  const state = rowStateOf(id, props.selected, props.list.tree);
  const on = state === "checked" || state === "implied";
  const implied = state === "implied" ? { "aria-disabled": true, title: props.labels.implied } : {};
  return { state, aria: { "aria-selected": on, "aria-checked": state === "mixed" ? ("mixed" as const) : on, ...implied } };
}

/** 行的底色 / 字色 / 指针:高亮、已含在上级中(禁用)、普通。 */
function rowTone(active: boolean, state: SuggestRowState | null): string {
  if (state === "implied") return `cursor-default text-ink-faint ${active ? "bg-paper-deep" : ""}`;
  return active ? "cursor-pointer bg-action-soft text-action-ink" : "cursor-pointer text-ink hover:bg-paper-deep";
}

function OptionRow<S extends EntityPickerItem>({ entry, props }: { entry: SuggestEntry<S>; props: ListProps<S> }) {
  const { config, list, listId, query, testId, onChoose } = props;
  const { item, index, label, depth, header } = entry;
  const active = index === list.active;
  const { state, aria } = optionState(props, item.id, active);
  const count = safeCount(item, config.getCount);
  return (
    <div
      id={`${listId}-${index}`}
      role="option"
      {...aria}
      data-active={active || undefined}
      data-header={header || undefined}
      data-state={state}
      className={`${OPTION_CLASS} ${rowTone(active, state)}`}
      style={depth ? { paddingLeft: 8 + depth * INDENT_PX } : undefined}
      onMouseDown={(event) => event.preventDefault()}
      onMouseEnter={() => list.setActive(index)}
      onClick={() => onChoose(item)}
      data-test-id={`${testId}-${item.id}`}
    >
      {state && <RowCheck state={state} testId={`${testId}-${item.id}-check`} />}
      <span className={`min-w-0 flex-1 truncate ${header ? "font-medium" : ""}`}>
        {optionContent(item, label, { query, getSubject: config.getSubject, renderOption: config.renderOption })}
      </span>
      {count !== null && (
        <span className="shrink-0 text-caption tabular-nums text-ink-faint" data-test-id={`${testId}-${item.id}-count`}>
          {formatNumber(count, { maxDecimals: 0 })}
        </span>
      )}
    </div>
  );
}

function SuggestOptions<S extends EntityPickerItem>({ section, props }: { section: SuggestSection<S>; props: ListProps<S> }) {
  return section.entries.map((entry) => <OptionRow key={entry.item.id} entry={entry} props={props} />);
}

/** 建议列表:有结果时是 listbox(请求在途时保留上一批),没有结果时一行状态(加载中 / 无匹配 / 失败)。 */
function SuggestListBox<S extends EntityPickerItem>(props: ListProps<S>) {
  const { config, list, listId, labels, testId } = props;
  if (list.sections.length === 0) return <StatusLine status={list.status} labels={labels} testId={`${testId}-status`} />;
  return (
    <div
      id={listId}
      role="listbox"
      aria-label={labels.suggestions}
      aria-multiselectable={config.multiple || undefined}
      data-part="search-suggest-list"
      data-test-id={testId}
      className="max-h-60 overflow-y-auto rounded-[var(--radius-control)] border border-hairline py-1"
    >
      {list.sections.map((section) =>
        section.title === null ? (
          <SuggestOptions key={section.entries[0]?.item.id} section={section} props={props} />
        ) : (
          <div key={`group:${section.title}`} role="group" aria-label={section.title}>
            <div role="presentation" className="px-2 pt-1 text-caption text-ink-faint">
              {section.title}
            </div>
            <SuggestOptions section={section} props={props} />
          </div>
        ),
      )}
    </div>
  );
}

interface ChipProps<S extends EntityPickerItem> {
  config: SearchSuggest<S>;
  ids: readonly string[];
  chips: SuggestChips<S>;
  labels: SearchSuggestLabels;
  locale?: UiLocale;
  testId: string;
  onWrite: (ids: string[]) => void;
}

/** 芯片文字:已知记录的名字;取不到时名字请求在途显示「加载中」,否则「已删除或无权限」(绝不露 id)。 */
function chipLabel<S extends EntityPickerItem>(props: ChipProps<S>, id: string): string {
  const item = props.chips.registry.get(id);
  const name = item ? safeLabel(item, props.config.getLabel) : null;
  if (name !== null) return name;
  return props.chips.pending ? props.labels.loading : props.labels.unknown;
}

const chipId = (id: string) => id;

/** 已选芯片:URL 里的每个 id 一个,× 移除即写入;被移除的芯片留在行里收起淡出(inert)后再卸载,写入照常立即发生。 */
function SuggestChipRow<S extends EntityPickerItem>(props: ChipProps<S>) {
  const { ids, locale, testId, onWrite } = props;
  const entries = usePresenceList(ids, chipId);
  if (entries.length === 0) return null;
  return (
    <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto" data-test-id={`${testId}-chips`}>
      {entries.map(({ key: id, exiting, onExited }) => {
        const label = chipLabel(props, id);
        return (
          <RemovablePill
            key={id}
            label={label}
            textValue={label}
            removeReveal="always"
            exiting={exiting}
            onExited={onExited}
            locale={locale}
            onRemove={() => onWrite(ids.filter((other) => other !== id))}
            testId={`${testId}-chip-${id}`}
          />
        );
      })}
    </div>
  );
}

interface KeyInput<S extends EntityPickerItem> {
  list: SuggestList<S>;
  multiple: boolean;
  choose: (item: S) => void;
  /** 没有关键词的列不给:回车没有高亮项时什么也不做。 */
  submit?: () => void;
}

/** ↑ / ↓ 移动高亮、Esc 收起列表(列表开着时 Esc 只收起列表,不关漏斗);处理了返回 true。 */
function onListKey<S extends EntityPickerItem>(list: SuggestList<S>, event: KeyboardEvent<HTMLInputElement>): boolean {
  const step = verticalStepOf(event.key);
  if (step !== null) {
    if (list.move(step)) event.preventDefault();
    return true;
  }
  if (event.key !== "Escape" || !list.open) return false;
  event.preventDefault();
  event.stopPropagation();
  list.dismiss();
  return true;
}

/** 回车选中 / 勾选高亮项,没有高亮时按关键词检索(没有关键词的列什么也不做);多选时空格也勾选高亮项(没有高亮时照常输入空格);组字中的按键一律不管。 */
function onSuggestKeyDown<S extends EntityPickerItem>({ list, multiple, choose, submit }: KeyInput<S>, event: KeyboardEvent<HTMLInputElement>) {
  if (list.composing() || isImeKeyEvent(event.nativeEvent)) return;
  if (onListKey(list, event)) return;
  const space = event.key === " " && multiple && list.activeItem !== undefined;
  if (event.key !== "Enter" && !space) return;
  // 表格常落在宿主的 <form> 里:回车只管表头检索,不能顺带把外层表单交出去。
  event.preventDefault();
  if (list.activeItem) choose(list.activeItem);
  else submit?.();
}

function comboboxAttrs<S extends EntityPickerItem>(list: SuggestList<S>, listId: string) {
  const expanded = list.open && list.sections.length > 0;
  return {
    role: "combobox" as const,
    "aria-autocomplete": "list" as const,
    "aria-expanded": expanded,
    "aria-controls": expanded ? listId : undefined,
    "aria-activedescendant": expanded && list.active >= 0 ? `${listId}-${list.active}` : undefined,
  };
}

/** 手机工具条常显:点到建议框外面收起列表(表头漏斗由收起漏斗清掉)。 */
function useDismissOutside(ref: RefObject<HTMLDivElement | null>, enabled: boolean, dismiss: () => void): void {
  const dismissRef = useRef(dismiss);
  useEffect(() => {
    dismissRef.current = dismiss;
  });
  useEffect(() => {
    if (!enabled) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !ref.current?.contains(event.target)) dismissRef.current();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [ref, enabled]);
}

/**
 * 手机工具条上只带建议的列:检索框里的字只用来收窄候选、不是关键词。列表收起(Esc / 点框外 / 单选选中)或已选被清空
 * (外部「清除筛选」)后把字清掉,框里不留一段看着像生效关键词的文字,下次聚焦也从顶层列表开始。
 */
function useClearIdleDraft(enabled: boolean, open: boolean, hasIds: boolean, onDraft: (value: string) => void): void {
  const before = useRef({ open, hasIds });
  useEffect(() => {
    const prev = before.current;
    before.current = { open, hasIds };
    if (enabled && ((prev.open && !open) || (prev.hasIds && !hasIds))) onDraft("");
  }, [enabled, open, hasIds, onDraft]);
}

/** 单选:写入这一个 id、清关键词,收起列表;多选:按勾选规则写入、首次勾选清关键词,列表不动;已含在已勾上级中的行不响应。 */
function chooserOf<S extends EntityPickerItem>({ config, keywordParam, ids, binding }: SearchSuggestBoxProps<S>, list: SuggestList<S>) {
  return (item: S) => {
    if (config.multiple && rowStateOf(item.id, new Set(ids), list.tree) === "implied") return;
    rememberItems(config.param, config.multiple ? list.items : [item]);
    const keyword = keywordParam === undefined ? {} : { [keywordParam]: [] };
    if (config.multiple) {
      binding.onWrite({ ...keyword, [config.param]: toggledIds(ids, item.id, list.tree) });
      return;
    }
    list.clear();
    binding.onDraft("");
    binding.onWrite({ ...keyword, [config.param]: [item.id] });
  };
}

export function SearchSuggestBox<S extends EntityPickerItem>(props: SearchSuggestBoxProps<S>): ReactNode {
  const { config, ids, locale, binding } = props;
  const labels = useDefaultLabels(SEARCH_SUGGEST_LABEL_CATALOG, config.labels, locale);
  const list = useSuggestList(config, binding);
  const chips = useSuggestChips(config, ids, list.items);
  const listId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const cards = binding.variant === "cards";
  useDismissOutside(boxRef, cards && list.open, list.dismiss);
  useClearIdleDraft(cards && !binding.onSubmit, list.open, ids.length > 0, binding.onDraft);
  const { testId } = binding;
  const choose = chooserOf(props, list);
  const { onSubmit } = binding;
  const submit = onSubmit
    ? () => {
        list.clear();
        onSubmit();
      }
    : undefined;
  const selected = new Set(ids);
  return (
    <div ref={boxRef} className="space-y-2" data-part="search-suggest">
      <SuggestChipRow config={config} ids={ids} chips={chips} labels={labels} locale={locale} testId={testId} onWrite={(next) => binding.onWrite({ [config.param]: next })} />
      <Input
        autoFocus={!cards}
        type={cards ? "search" : undefined}
        value={binding.draft}
        placeholder={binding.placeholder}
        aria-label={binding.placeholder || labels.search}
        {...comboboxAttrs(list, listId)}
        onChange={(event) => {
          binding.onDraft(event.target.value);
          list.onInput(event.target.value, (event.nativeEvent as InputEvent).isComposing === true);
        }}
        onFocus={cards ? (event) => list.onFocus(event.currentTarget.value) : undefined}
        onCompositionStart={list.onCompositionStart}
        onCompositionEnd={(event) => list.onCompositionEnd(event.currentTarget.value)}
        onKeyDown={(event) => onSuggestKeyDown({ list, multiple: config.multiple === true, choose, submit }, event)}
        // 卡片工具条的检索框沿用原来的 testId;表头漏斗里是 `<testId>-input`(同不带建议时)。
        data-test-id={cards ? testId : `${testId}-input`}
      />
      {list.open && <SuggestListBox config={config} list={list} listId={listId} labels={labels} query={binding.draft} selected={selected} testId={`${testId}-suggestions`} onChoose={choose} />}
    </div>
  );
}
