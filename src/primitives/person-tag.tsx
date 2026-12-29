"use client";

import type { JSX } from "react";

import { resolveUiLocale, type UiLocale } from "../label-locale";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { UserAvatar } from "./avatar";
import { Badge } from "./badge";
import { HoverCard } from "./hover-card";
import { PERSON_TAG_LABEL_CATALOG, type PersonTagLabels } from "./person-tag-labels";
import { defineStatusMap, type StatusTone } from "./status-badge";
import { TruncatedText } from "./truncated-text";

export { PERSON_TAG_LABEL_CATALOG, type PersonTagLabels };

export interface PersonTagStatus {
  label: string;
  tone?: StatusTone;
}

export interface PersonTagProps {
  name: string;
  avatarUrl?: string | null;
  status?: PersonTagStatus;
  className?: string;
  testId?: string;
}

export interface PersonTagItem extends Omit<PersonTagProps, "className" | "testId"> {
  key: string;
}

export interface PersonTagGroupProps {
  people: readonly PersonTagItem[];
  max?: number;
  /** "popover" (default): +N is a trigger listing the hidden people. "text": +N is plain text, for use inside another clickable surface; hidden names stay available to screen readers. */
  overflow?: "popover" | "text";
  labels?: Partial<PersonTagLabels>;
  locale?: UiLocale;
  className?: string;
  testId?: string;
}

/** 复用 defineStatusMap 的色调→StatusKind 映射,避免重复维护色表;文案由调用方传入。 */
const TONE_STATUS_MAP = defineStatusMap({
  success: { label: "", tone: "success" },
  warning: { label: "", tone: "warning" },
  danger: { label: "", tone: "danger" },
  progress: { label: "", tone: "progress" },
  neutral: { label: "", tone: "neutral" },
  muted: { label: "", tone: "muted" },
});

const MORE_BUTTON_CLASS =
  "inline-flex h-6 shrink-0 items-center rounded-[var(--radius-control)] border border-hairline bg-paper-soft px-1.5 " +
  "font-sans tabular-nums text-caption text-ink-soft outline-none hover:bg-paper-deep hover:text-ink " +
  "focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45";

const MORE_TEXT_CLASS = "inline-flex h-6 shrink-0 items-center px-1 font-sans tabular-nums text-caption text-ink-soft";

interface PersonTagViewProps extends PersonTagProps {
  readonly focusableName: boolean;
}

interface PersonTagStatusBadgeProps {
  readonly label: string;
  readonly tone: StatusTone;
  readonly focusable: boolean;
  readonly testId?: string;
}

function PersonTagStatusBadge({ label, tone, focusable, testId }: PersonTagStatusBadgeProps): JSX.Element {
  return (
    <span className="inline-flex min-w-0 shrink">
      <Badge
        tone={tone}
        data-part="status-badge"
        data-kind={TONE_STATUS_MAP.kindOf(tone)}
        data-status={tone}
        testId={testId}
        className="min-w-0 max-w-full"
      >
        {focusable ? <TruncatedText>{label}</TruncatedText> : <span className="block min-w-0 truncate">{label}</span>}
      </Badge>
    </span>
  );
}

/** 内部共用渲染:text 模式或浮层列表里关闭 TruncatedText 聚焦,避免可点卡片内嵌套聚焦点。 */
function PersonTagView({ name, avatarUrl, status, className = "", testId, focusableName }: PersonTagViewProps): JSX.Element {
  const statusLabel = status?.label.trim();
  const tone = status?.tone ?? "muted";
  return (
    <span
      data-part="person-tag"
      data-test-id={testId}
      className={`inline-flex h-6 max-w-full min-w-0 items-center gap-1.5 ${className}`.trim()}
    >
      {/* 头像紧邻姓名,属装饰性元素;对读屏隐藏以免同一姓名被朗读两次。 */}
      <span aria-hidden="true" className="inline-flex shrink-0">
        <UserAvatar name={name} avatarUrl={avatarUrl} size="2xs" testId={testId ? `${testId}-avatar` : undefined} />
      </span>
      {/* 带状态时为姓名保留至少两个字宽(2em),空间不足时先收缩姓名;仍放不下才收缩状态。不可聚焦模式下状态只做 CSS 截断不出独立浮层,避免与姓名浮层重叠。 */}
      <span className={statusLabel ? "min-w-[2em] shrink-[999] text-body" : "min-w-0 shrink text-body"}>
        <TruncatedText
          focusable={focusableName}
          data-part="person-tag-name"
          testId={testId ? `${testId}-name` : undefined}
          className="text-body text-ink"
        >
          {name}
        </TruncatedText>
      </span>
      {statusLabel ? (
        <PersonTagStatusBadge
          label={statusLabel}
          tone={tone}
          focusable={focusableName}
          testId={testId ? `${testId}-status` : undefined}
        />
      ) : null}
    </span>
  );
}

/** 单人标签(24px 高):2xs 头像 + 自动截断姓名 + 可选文字状态。 */
export function PersonTag(props: PersonTagProps): JSX.Element {
  return <PersonTagView {...props} focusableName />;
}

/** max 小于 1 按 1 计;恰好只隐藏 1 人时直接展示该人,不出现无意义的「+1」。 */
function partitionPeople<T>(people: readonly T[], max = 3): { visible: readonly T[]; hidden: readonly T[] } {
  const limit = Number.isNaN(max) ? 1 : Math.max(1, Math.floor(max));
  if (people.length <= limit + 1) return { visible: people, hidden: [] };
  return { visible: people.slice(0, limit), hidden: people.slice(limit) };
}

function formatHiddenNames(moreLabel: string, hidden: readonly PersonTagItem[], locale: UiLocale): string {
  const separator = locale === "en" ? ", " : "、";
  const colon = locale === "en" ? ": " : "：";
  const parts = hidden.map((person) => {
    const statusLabel = person.status?.label.trim();
    if (!statusLabel) return person.name;
    return locale === "en" ? `${person.name} (${statusLabel})` : `${person.name}（${statusLabel}）`;
  });
  return `${moreLabel}${colon}${parts.join(separator)}`;
}

interface OverflowItemProps {
  readonly hidden: readonly PersonTagItem[];
  readonly overflow: "popover" | "text";
  readonly moreLabel: string;
  readonly locale: UiLocale;
  readonly testId?: string;
}

function OverflowItem({ hidden, overflow, moreLabel, locale, testId }: OverflowItemProps): JSX.Element {
  const moreTestId = testId ? `${testId}-more` : undefined;
  if (overflow === "text") {
    return (
      <li className="inline-flex max-w-full min-w-0 items-center" data-part="person-tag-overflow">
        <span aria-hidden="true" data-part="person-tag-more" data-test-id={moreTestId} className={MORE_TEXT_CLASS}>
          +{hidden.length}
        </span>
        <span className="sr-only" data-part="person-tag-more-names">
          {formatHiddenNames(moreLabel, hidden, locale)}
        </span>
      </li>
    );
  }
  const content = (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0" data-part="person-tag-overflow-list">
      {hidden.map((person) => (
        <li key={person.key} className="flex max-w-full min-w-0 items-center">
          <PersonTagView name={person.name} avatarUrl={person.avatarUrl} status={person.status} focusableName={false} />
        </li>
      ))}
    </ul>
  );
  return (
    <li className="inline-flex max-w-full min-w-0 items-center" data-part="person-tag-overflow">
      <HoverCard interactive content={content} testId={moreTestId}>
        <button type="button" aria-label={moreLabel} data-part="person-tag-more" data-test-id={moreTestId} className={MORE_BUTTON_CLASS}>
          <span aria-hidden="true">+{hidden.length}</span>
        </button>
      </HoverCard>
    </li>
  );
}

/** 多人标签组:换行列表,超出 max 时折叠为「+N」(popover 浮层或 text 纯文字模式)。 */
export function PersonTagGroup({
  people,
  max = 3,
  overflow = "popover",
  labels,
  locale,
  className = "",
  testId,
}: PersonTagGroupProps): JSX.Element {
  const resolvedLocale = resolveUiLocale(locale, useUiLocale());
  const text = useDefaultLabels(PERSON_TAG_LABEL_CATALOG, labels, resolvedLocale);
  const { visible, hidden } = partitionPeople(people, max);
  return (
    <ul
      data-part="person-tag-group"
      data-test-id={testId}
      className={`m-0 flex max-w-full min-w-0 list-none flex-wrap items-center gap-x-3 gap-y-1.5 p-0 ${className}`.trim()}
    >
      {visible.map((person) => (
        <li key={person.key} className="inline-flex max-w-full min-w-0 items-center">
          <PersonTagView
            name={person.name}
            avatarUrl={person.avatarUrl}
            status={person.status}
            focusableName={overflow !== "text"}
          />
        </li>
      ))}
      {hidden.length > 0 ? (
        <OverflowItem hidden={hidden} overflow={overflow} moreLabel={text.more(hidden.length)} locale={resolvedLocale} testId={testId} />
      ) : null}
    </ul>
  );
}
