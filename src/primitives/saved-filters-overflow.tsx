"use client";

import { useEffect, useId, useRef } from "react";
import type { UiLocale } from "../label-locale";
import { AnchoredPopover } from "./anchored-popover";
import { RemovablePill } from "./removable-pill";
import type { RemovalSlot } from "./saved-filters-focus";
import type { SavedFilterBarLabels } from "./saved-filters-labels";
import type { SavedFilter } from "./saved-filters-store";
import type { PresenceEntry } from "./use-presence-list";

const MORE_CLASS =
  "easy-hit inline-flex h-6 shrink-0 items-center rounded-full border border-hairline bg-paper px-3 text-caption text-ink-soft tabular-nums hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]";
const PANEL_CLASS =
  "flex max-w-[min(22rem,calc(100vw-1rem))] flex-wrap gap-2 rounded-[var(--radius-control)] border border-ink/10 bg-paper p-2 outline-none";

export interface SavedFilterOverflowProps<Q> {
  /** 数据里的溢出项(「+N」的 N、删除后的序号);退场中的不在其中。 */
  hidden: readonly SavedFilter<Q>[];
  /** 浮层开合由整条持有(浮层没开时溢出区的退场立即结清)。 */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 溢出项 + 退场中的胶囊(在场列表由整条持有)。 */
  entries: readonly PresenceEntry<SavedFilter<Q>>[];
  activeId?: string | null;
  onApply: (item: SavedFilter<Q>) => void;
  onRemove?: (item: SavedFilter<Q>, slot: RemovalSlot) => void;
  labels: SavedFilterBarLabels;
  chipTestId: (id: string) => string | undefined;
  locale?: UiLocale;
  testId?: string;
}

/** 「+N」:打开浮层列出其余胶囊,行为与行内一致(点击应用、× 删除);打开后焦点落到第一枚,Tab 依次可达,Esc 关闭并还焦。 */
export function SavedFilterOverflow<Q>({ hidden, entries, open, onOpenChange, activeId, onApply, onRemove, labels, chipTestId, locale, testId }: SavedFilterOverflowProps<Q>) {
  const setOpen = onOpenChange;
  const anchorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (open) panelRef.current?.querySelector<HTMLElement>("button")?.focus();
  }, [open]);
  // 卸载(含数据里没有溢出项)时收起,下次出现不自动打开。
  useEffect(() => () => onOpenChange(false), [onOpenChange]);
  // 数据里已无溢出项:浮层没开就不留「+0」;开着则触发器隐形占位(不可聚焦),等浮层里的退场结束整块卸载。
  const idle = hidden.length === 0;
  const apply = (item: SavedFilter<Q>) => {
    setOpen(false);
    onApply(item);
  };
  if (idle && !open) return null;
  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={idle ? `${MORE_CLASS} invisible` : MORE_CLASS}
        tabIndex={idle ? -1 : undefined}
        aria-hidden={idle || undefined}
        aria-label={labels.moreLabel(hidden.length)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        data-part="saved-filter-more"
        data-test-id={testId ? `${testId}-more` : undefined}
        onClick={() => setOpen(!open)}
      >
        {labels.more(hidden.length)}
      </button>
      <AnchoredPopover
        ref={panelRef}
        open={open && entries.length > 0}
        anchorRef={anchorRef}
        onDismiss={() => setOpen(false)}
        id={panelId}
        role="group"
        aria-label={labels.title}
        className={PANEL_CLASS}
        testId={testId ? `${testId}-more-panel` : undefined}
      >
        {entries.map(({ key, item, exiting, onExited }) => (
          <RemovablePill
            key={key}
            label={item.label}
            selected={item.id === activeId}
            exiting={exiting}
            onExited={onExited}
            onSelect={() => apply(item)}
            onRemove={onRemove ? () => onRemove(item, { zone: "panel", index: hidden.findIndex((live) => live.id === item.id) }) : undefined}
            locale={locale}
            testId={chipTestId(item.id)}
          />
        ))}
      </AnchoredPopover>
    </>
  );
}
