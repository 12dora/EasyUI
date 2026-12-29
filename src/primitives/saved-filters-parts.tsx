"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "../icons/icon";
import type { UiLocale } from "../label-locale";
import { Button } from "./button";
import { RemovablePill } from "./removable-pill";
import type { RemovalSlot } from "./saved-filters-focus";
import type { PendingSave } from "./saved-filters-mutations";
import { SavedFilterOverflow } from "./saved-filters-overflow";
import type { SavedFilterBarLabels } from "./saved-filters-labels";
import type { SavedFilter } from "./saved-filters-store";
import { Skeleton } from "./skeleton";
import { partId } from "./test-id";
import { usePresenceList, type PresenceEntry } from "./use-presence-list";

/** 前 `visibleCount` 个直接显示;当前项落在溢出里时换到最后一个可见位,生效的筛选永远看得见。 */
export function splitVisible<T extends { id: string }>(items: readonly T[], activeId: string | null | undefined, visibleCount: number) {
  const count = Math.max(1, visibleCount);
  const activeIndex = items.findIndex((item) => item.id === activeId);
  if (activeIndex < count) return { visible: items.slice(0, count), hidden: items.slice(count) };
  const visible = [...items.slice(0, count - 1), items[activeIndex]];
  const hidden = [items[count - 1], ...items.slice(count).filter((_, i) => i + count !== activeIndex)];
  return { visible, hidden };
}

const savedFilterId = (item: { id: string }) => item.id;

/**
 * 仍在数据里的 id 不算被删:行内 ↔「+N」之间挪动只是换了位置,不播删除收起。
 * 这类退场项不渲染,并在提交后立即结清(否则会一直留在在场状态里)。
 */
function useDeletedOnly<T extends { id: string }>(entries: Array<PresenceEntry<T>>, liveIds: ReadonlySet<string>): Array<PresenceEntry<T>> {
  const moved = entries.filter((entry) => entry.exiting && liveIds.has(entry.key));
  useEffect(() => {
    for (const entry of moved) entry.onExited();
  });
  return moved.length === 0 ? entries : entries.filter((entry) => !moved.includes(entry));
}

/**
 * 可见区 / 「+N」浮层的在场列表:被删的胶囊(onRemove 照常立即调用)留在各自区域里收起淡出,之后才移除。
 * 放在整条之上,最后一枚被删时整条 / 浮层也等退场结束再卸载。
 * 浮层没开时它里面的胶囊没有挂载、没人调 `onExited`,所以此时溢出区的退场立即结清(motion none)。
 */
export function useSavedFilterPresence<Q>(items: readonly SavedFilter<Q>[], activeId: string | null | undefined, visibleCount: number) {
  const { visible, hidden } = splitVisible(items, activeId, visibleCount);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const liveIds = new Set(items.map(savedFilterId));
  const visibleEntries = useDeletedOnly(usePresenceList(visible, savedFilterId), liveIds);
  const hiddenEntries = useDeletedOnly(usePresenceList(hidden, savedFilterId, { motion: overflowOpen ? undefined : "none" }), liveIds);
  return { visible, hidden, visibleEntries, hiddenEntries, overflowOpen, setOverflowOpen };
}

export type SavedFilterPresence<Q> = ReturnType<typeof useSavedFilterPresence<Q>>;

export interface SavedFilterPillsProps<Q> {
  presence: SavedFilterPresence<Q>;
  pending: readonly PendingSave[];
  busyIds: ReadonlySet<string>;
  activeId?: string | null;
  onApply: (item: SavedFilter<Q>) => void;
  /** 删除;`slot` = 被删胶囊所在区与序号,供删除后的焦点去向使用。 */
  onRemove?: (item: SavedFilter<Q>, slot: RemovalSlot) => void;
  labels: SavedFilterBarLabels;
  locale?: UiLocale;
  testId?: string;
}

/** 可见胶囊 + 保存中的临时胶囊 + 「+N」溢出;作为片段渲染,由外层决定是独立一行还是并入动作行。退场中的胶囊 inert,不计入焦点移交。 */
export function SavedFilterPills<Q>({ presence, pending, busyIds, activeId, onApply, onRemove, labels, locale, testId }: SavedFilterPillsProps<Q>) {
  const chipTestId = (id: string) => partId(testId, `chip-${id}`);
  const { visible, hidden, visibleEntries, hiddenEntries } = presence;
  return (
    <>
      {visibleEntries.map(({ key, item, exiting, onExited }) => (
        <RemovablePill
          key={key}
          label={item.label}
          selected={item.id === activeId}
          busy={busyIds.has(item.id)}
          exiting={exiting}
          onExited={onExited}
          onSelect={() => onApply(item)}
          onRemove={onRemove ? () => onRemove(item, { zone: "row", index: visible.findIndex((live) => live.id === item.id) }) : undefined}
          locale={locale}
          testId={chipTestId(item.id)}
        />
      ))}
      {pending.map((entry) => (
        <RemovablePill key={entry.key} label={entry.label} busy locale={locale} testId={chipTestId(entry.key)} />
      ))}
      {hiddenEntries.length > 0 ? (
        <SavedFilterOverflow hidden={hidden} entries={hiddenEntries} open={presence.overflowOpen} onOpenChange={presence.setOverflowOpen} activeId={activeId} onApply={onApply} onRemove={onRemove} labels={labels} chipTestId={chipTestId} locale={locale} testId={testId} />
      ) : null}
    </>
  );
}

const PLACEHOLDER_WIDTHS = [72, 96] as const;

/** 加载中:两枚胶囊形骨架(延迟出现,快速返回不闪);读屏名经 role="status" 播报。 */
export function SavedFilterLoading({ labels, testId }: { labels: SavedFilterBarLabels; testId?: string }) {
  return (
    <span role="status" aria-label={labels.loading} className="inline-flex shrink-0 items-center gap-2" data-part="saved-filter-loading" data-test-id={partId(testId, "loading")}>
      {PLACEHOLDER_WIDTHS.map((width) => (
        <Skeleton key={width} shape="rect" width={width} height={28} radius="full" />
      ))}
    </span>
  );
}

/** 加载失败:一行说明 + 「重试」(宿主给了 `onRetry` 才显示),留在胶囊的位置,不打断动作行。 */
export function SavedFilterError({ error, onRetry, labels, testId }: { error: ReactNode; onRetry?: () => void; labels: SavedFilterBarLabels; testId?: string }) {
  return (
    <span role="alert" className="inline-flex shrink-0 items-center gap-1 text-caption text-ink-soft" data-part="saved-filter-error" data-test-id={partId(testId, "error")}>
      <Icon glyph="alertCircle" size={14} />
      {error === true ? labels.loadFailed : error}
      {onRetry ? (
        <Button variant="ghost" size="xs" onClick={onRetry} testId={partId(testId, "retry")}>
          {labels.retry}
        </Button>
      ) : null}
    </span>
  );
}

/** 条上的直接动作(保存 / 重命名);行内放置时尺寸跟随宿主动作行(ControlSize 上下文)。 */
export function SavedFilterAction({ glyph, label, onClick, size, testId }: { glyph?: "star"; label: string; onClick: () => void; size?: "sm"; testId?: string }) {
  return (
    <Button variant="ghost" size={size} onClick={onClick} testId={testId} data-part="saved-filter-action">
      {glyph ? <Icon glyph={glyph} size={14} /> : null}
      {label}
    </Button>
  );
}
