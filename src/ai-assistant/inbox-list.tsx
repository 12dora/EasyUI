"use client";

import { useRef, type KeyboardEvent } from "react";

import { useAppClock } from "../clock";
import { formatDate, formatDateLabel, formatTime, joinLabels } from "../format";
import type { UiLocale } from "../label-locale";
import { Badge } from "../primitives/badge";
import type { AiAssistantLabels } from "./ai-labels";
import type { AiInboxItem } from "./types";

export interface InboxListProps {
  items: readonly AiInboxItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  labels: AiAssistantLabels;
  locale: UiLocale;
  testId: string;
}

/** 上 / 下 / Home / End 要移到的位置;别的键返回 `null`。 */
function nextIndex(key: string, index: number, count: number): number | null {
  if (key === "ArrowDown") return Math.min(index + 1, count - 1);
  if (key === "ArrowUp") return Math.max(index - 1, 0);
  if (key === "Home") return 0;
  return key === "End" ? count - 1 : null;
}

/** 邮件 / 识别记录列表:上下键移动,Enter 打开;整个列表只占一个 Tab 位。 */
export function InboxList({ items, selectedId, onSelect, labels, locale, testId }: InboxListProps) {
  const list = useRef<HTMLUListElement>(null);
  const tabStop = items.some((item) => item.id === selectedId) ? selectedId : items[0]?.id;
  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const rows = Array.from(list.current?.querySelectorAll<HTMLButtonElement>("[data-part='ai-inbox-row']") ?? []);
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = index < 0 ? null : nextIndex(event.key, index, rows.length);
    if (next === null) return;
    event.preventDefault();
    rows[next]?.focus();
  };
  return (
    <ul ref={list} aria-label={labels.listLabel} onKeyDown={onKeyDown} className="m-0 list-none divide-y divide-hairline-soft p-0" data-test-id={testId}>
      {items.map((item) => (
        <li key={item.id}>
          <InboxRow item={item} active={item.id === selectedId} tabbable={item.id === tabStop} onSelect={onSelect} labels={labels} locale={locale} testId={`${testId}-${item.id}`} />
        </li>
      ))}
    </ul>
  );
}

interface InboxRowProps {
  item: AiInboxItem;
  active: boolean;
  tabbable: boolean;
  onSelect: (id: string) => void;
  labels: AiAssistantLabels;
  locale: UiLocale;
  testId: string;
}

function InboxRow({ item, active, tabbable, onSelect, labels, locale, testId }: InboxRowProps) {
  const clock = useAppClock();
  const today = formatDate(item.at) === clock.today();
  return (
    <button
      type="button"
      onClick={() => onSelect(item.id)}
      aria-current={active ? "true" : undefined}
      tabIndex={tabbable ? 0 : -1}
      className={`flex w-full min-w-0 flex-col gap-0.5 border-l-2 px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action ${
        active ? "border-l-action bg-action-soft" : "border-l-transparent hover:bg-paper-soft"
      }`}
      data-part="ai-inbox-row"
      data-row-id={item.id}
      data-test-id={testId}
    >
      <span className="flex min-w-0 items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-body font-medium text-ink">{item.title}</span>
        <time dateTime={item.at} className="shrink-0 text-caption text-ink-faint tabular-nums">
          {today ? formatTime(item.at) : formatDateLabel(item.at, { locale, clock })}
        </time>
      </span>
      <span className="flex min-w-0 items-center justify-between gap-3">
        <span className="min-w-0 truncate text-caption text-ink-soft">{item.from}</span>
        <RowState item={item} labels={labels} />
      </span>
      {item.files?.length ? <span className="truncate text-caption text-ink-faint">{labels.attachments(joinLabels(item.files, { locale }))}</span> : null}
    </button>
  );
}

/** 只标需要关注的状态:识别中、失败、待确认;处理完的不标。 */
function RowState({ item, labels }: { item: AiInboxItem; labels: AiAssistantLabels }) {
  if (item.state === "queued") return <Badge tone="neutral">{labels.states.queued}</Badge>;
  if (item.state === "running") return <Badge tone="progress">{labels.states.running}</Badge>;
  if (item.state === "failed") return <Badge tone="danger">{labels.states.failed}</Badge>;
  return item.pending ? <Badge tone="info">{labels.pendingItems(item.pending)}</Badge> : null;
}
