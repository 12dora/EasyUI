"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { useAppClock } from "../clock";
import { useCursorList, type CursorList, type CursorPage } from "../data/use-cursor-list";
import { resolveUiLocale, type UiLocale } from "../label-locale";
import { AnchoredPopover } from "../primitives/anchored-popover";
import type { PopoverPlacement } from "../primitives/anchored-position";
import { Button, type ButtonSize } from "../primitives/button";
import { LoadMore } from "../primitives/load-more";
import { partId } from "../primitives/test-id";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { collapseHistoryRepeats, formatHistoryTime, type SearchHistoryItem } from "./search-history-format";
import { SEARCH_HISTORY_LABEL_CATALOG, type SearchHistoryPopoverLabels } from "./search-history-labels";

export { SEARCH_HISTORY_LABEL_CATALOG, type SearchHistoryPopoverLabels } from "./search-history-labels";
export type { SearchHistoryItem } from "./search-history-format";

/** 自定义触发器拿到的接线:把 `props` 展开到按钮上(含 ref 与 aria),点击调 `toggle`。 */
export interface SearchHistoryTriggerArgs {
  open: boolean;
  toggle: () => void;
  props: {
    ref: RefObject<HTMLButtonElement | null>;
    "aria-haspopup": "dialog";
    "aria-expanded": boolean;
    "aria-controls": string | undefined;
  };
}

export interface SearchHistoryPopoverProps<T extends SearchHistoryItem = SearchHistoryItem> {
  /** 取一页(本人的检索记录,新的在前);`cursor` 为 null 即第一页。每次打开浮层都重取第一页,关闭即中止在途请求。 */
  load: (cursor: string | null, context: { signal: AbortSignal }) => Promise<CursorPage<T>>;
  /** 点一行:浮层先关闭,再交给宿主回填条件并检索。 */
  onPick: (item: T) => void;
  /** 触发器:节点 = 缺省按钮的文字;函数 = 完全自绘(展开 `args.props`)。缺省「检索记录」。 */
  trigger?: ReactNode | ((args: SearchHistoryTriggerArgs) => ReactNode);
  /** 相邻两条是否「同一次检索」的键(翻页、重复点检索只留最近一条);缺省按 `summary`。 */
  repeatKey?: (item: T) => string;
  /** 换了它(账号、模块)就清空已取的记录。 */
  resetKey?: string | number;
  /** 缺省按钮的尺寸,缺省 `sm`(与 `SavedFilterBar` 同一行)。 */
  size?: ButtonSize;
  placement?: PopoverPlacement;
  disabled?: boolean;
  labels?: Partial<SearchHistoryPopoverLabels>;
  locale?: UiLocale;
  /** 缺省按钮 `testId`;浮层 `-panel`、列表 `-list`、每行 `-row`、`-loading` / `-empty` / `-error` / `-retry`、`-load-more-*`。 */
  testId?: string;
}

/** 宽 ≈ min(28rem, 视口 − 2rem);内容区 ≤ 60vh,超出在面板(唯一滚动容器)里滚动。 */
const PANEL_STYLE = { width: "min(28rem, calc(100vw - 2rem))" } as const;
const CONTENT_STYLE = { maxHeight: "60vh" } as const;
const PANEL_CLASS = "flex flex-col rounded-[var(--radius-control)] border border-ink/10 bg-paper py-1 outline-none";
const ROW_CLASS =
  "flex w-full min-w-0 items-baseline gap-3 px-3 py-2 text-left text-body text-ink hover:bg-paper-deep focus-visible:bg-paper-deep focus-visible:outline-none";
const ROW_SELECTOR = "[data-part='search-history-row']";

/** ↑ / ↓ / Home / End 在行之间移动焦点(Tab 仍按顺序走到「加载更多」)。 */
function moveRowFocus(event: KeyboardEvent<HTMLElement>): void {
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>(ROW_SELECTOR)];
  if (rows.length === 0) return;
  const at = rows.indexOf(document.activeElement as HTMLElement);
  const last = rows.length - 1;
  const targets: Record<string, number> = { ArrowDown: at < 0 ? 0 : Math.min(last, at + 1), ArrowUp: at < 0 ? last : Math.max(0, at - 1), Home: 0, End: last };
  const next = targets[event.key];
  if (next === undefined) return;
  event.preventDefault();
  rows[next]?.focus();
}

interface HistoryRowProps<T extends SearchHistoryItem> {
  item: T;
  time: string;
  text: SearchHistoryPopoverLabels;
  onPick: (item: T) => void;
  testId?: string;
}

function HistoryRow<T extends SearchHistoryItem>({ item, time, text, onPick, testId }: HistoryRowProps<T>) {
  const summary = item.summary || "—";
  return (
    <li>
      <button type="button" className={ROW_CLASS} title={summary} aria-label={text.row(summary, time)} onClick={() => onPick(item)} data-part="search-history-row" data-test-id={testId}>
        <span className="min-w-0 flex-1 truncate">{summary}</span>
        <span className="shrink-0 text-caption text-ink-faint tabular-nums">{time}</span>
      </button>
    </li>
  );
}

interface HistoryFooterProps<T> {
  history: CursorList<T>;
  shown: number;
  text: SearchHistoryPopoverLabels;
  locale: UiLocale;
  testId?: string;
}

/** 第一页失败 → 行内失败 + 重试(`reset()`,不露旧记录);取第一页中 / 空 → 一行说明;否则 `LoadMore`。 */
function HistoryFooter<T>({ history, shown, text, locale, testId }: HistoryFooterProps<T>) {
  if (history.error) {
    return (
      <div className="flex items-center justify-between gap-3 px-3 py-2 text-caption text-ink-soft" role="alert" data-test-id={partId(testId, "error")}>
        <span>{text.loadError}</span>
        <Button variant="ghost" size="xs" onClick={() => void history.reset()} testId={partId(testId, "retry")}>{text.retry}</Button>
      </div>
    );
  }
  if (shown === 0 || history.loading) {
    return (
      <p className="px-3 py-2 text-caption text-ink-faint" role="status" data-test-id={partId(testId, history.loading ? "loading" : "empty")}>
        {history.loading ? text.loading : text.empty}
      </p>
    );
  }
  return (
    <LoadMore hasMore={history.hasMore} loading={history.loadingMore} failed={history.loadMoreFailed} pagesLoaded={history.pagesLoaded} loaded={shown} onLoadMore={history.loadMore} locale={locale} className="px-3" testId={partId(testId, "load-more")} />
  );
}

function useHistoryPopover<T extends SearchHistoryItem>({ load, resetKey }: Pick<SearchHistoryPopoverProps<T>, "load" | "resetKey">) {
  const [open, setOpen] = useState(false);
  // 只在打开时取:打开即回第一页,关闭 / 卸载作废在途请求;换 resetKey 数据层清空上一轮的记录(开着就立即重取)。
  const history = useCursorList<T>({ load, getKey: (item) => item.id, resetKey, enabled: open });
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // 浮层 portal 在 body 末尾:打开即把焦点放进面板;Esc / 点外面关闭后焦点回到触发器。
    if (open) panelRef.current?.focus({ preventScroll: true });
  }, [open]);
  const toggle = () => setOpen((current) => !current);
  return { history, open, setOpen, toggle, anchorRef, panelRef };
}

/**
 * 「检索记录」:按钮 + 锚定浮层,每行 = 条件摘要 + 时间,点一行回填并检索;键集分页「加载更多」。
 * 每次打开重取第一页(关闭即中止),第一页失败就地重试;相邻重复的检索只留一条。
 */
export function SearchHistoryPopover<T extends SearchHistoryItem = SearchHistoryItem>(props: SearchHistoryPopoverProps<T>) {
  const { onPick, trigger, repeatKey, size = "sm", placement, disabled, labels, locale, testId } = props;
  const text = useDefaultLabels(SEARCH_HISTORY_LABEL_CATALOG, labels, locale);
  const uiLocale = resolveUiLocale(locale, useUiLocale());
  const now = useAppClock().now();
  const panelId = useId();
  const state = useHistoryPopover<T>(props);
  // 第一页失败时不展示上一轮的旧记录(数据层保留条目,这里不画)。
  const lines = state.history.error ? [] : collapseHistoryRepeats(state.history.items, repeatKey);
  const pick = (item: T) => {
    state.setOpen(false);
    onPick(item);
  };
  const args: SearchHistoryTriggerArgs = {
    open: state.open,
    toggle: state.toggle,
    props: { ref: state.anchorRef, "aria-haspopup": "dialog", "aria-expanded": state.open, "aria-controls": state.open ? panelId : undefined },
  };
  return (
    <>
      {typeof trigger === "function" ? trigger(args) : (
        <Button {...args.props} variant="ghost" size={size} disabled={disabled} onClick={state.toggle} testId={testId}>{trigger ?? text.title}</Button>
      )}
      <AnchoredPopover ref={state.panelRef} id={panelId} tabIndex={-1} open={state.open} anchorRef={state.anchorRef} placement={placement} onDismiss={() => state.setOpen(false)} role="dialog" aria-label={text.title} aria-busy={state.history.loading || state.history.loadingMore} className={PANEL_CLASS} style={PANEL_STYLE} onKeyDown={moveRowFocus} testId={partId(testId, "panel")}>
        <div style={CONTENT_STYLE}>
          {lines.length > 0 ? (
            <ul data-test-id={partId(testId, "list")}>
              {lines.map((item) => <HistoryRow key={item.id} item={item} time={formatHistoryTime(item.at, uiLocale, now)} text={text} onPick={pick} testId={partId(testId, "row")} />)}
            </ul>
          ) : null}
          <HistoryFooter history={state.history} shown={lines.length} text={text} locale={uiLocale} testId={testId} />
        </div>
      </AnchoredPopover>
    </>
  );
}
