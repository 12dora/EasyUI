"use client";

import type { ReactNode } from "react";

import { useAppClock, useNow } from "../clock";
import { relativeTime } from "../enterprise/relative-time";
import { Icon } from "../icons/icon";
import { resolveUiLocale, type UiLocale } from "../label-locale";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { parseDataTime, safeTimeZone, zonedParts } from "./data-as-of-format";
import { Badge, type BadgeTone } from "./badge";
import { HelpTriggerPlaceholder } from "./help-trigger-box";
import { lazyPart } from "./lazy-part";
import { FRESHNESS_BADGE_LABEL_CATALOG, type FreshnessBadgeLabels } from "./freshness-badge-labels";
import { STATUS_TEXT_CLASS } from "./status-text";
import { partId } from "./test-id";

export { FRESHNESS_BADGE_LABEL_CATALOG, type FreshnessBadgeLabels } from "./freshness-badge-labels";

// ⓘ 浮层(HelpPopover + 定位)按需加载;加载期间 / 加载失败时画同一盒子的静态图标,版面不跳。
const InfoTooltip = /* @__PURE__ */ lazyPart(() => import("./info-tooltip").then((m) => m.InfoTooltip), {
  fallback: () => <HelpTriggerPlaceholder icon={<Icon glyph="info" size={14} />} part="info-tooltip" />,
});

/** 结果的新鲜度:实时 / 缓存 / 过期 / 部分。宿主把自己的查询元数据映射到这四种,细节放 `hint`。 */
export type FreshnessStatus = "live" | "cached" | "stale" | "partial";

/** 实时是正常态,纯文字(`none`);缓存 / 过期 / 部分是要留意的,仍是徽标。 */
const TONE: Record<FreshnessStatus, BadgeTone | "none"> = { live: "none", cached: "info", stale: "warning", partial: "warning" };

export interface FreshnessBadgeProps {
  status: FreshnessStatus;
  /** 取数 / 快照时刻;无偏移字符串按 `timeZone` 的墙上时间解释。 */
  at?: string | Date | null;
  /** 预先格式化好的绝对时间;缺省按时区格式化为 YYYY-MM-DD HH:mm:ss。 */
  absoluteLabel?: string | null;
  /** 浮层里追加的说明(如「取自邻近快照」)。 */
  hint?: ReactNode;
  /** 徽标旁显示相对时间;缺省:非 `live` 时显示。 */
  showAge?: boolean;
  labels?: Partial<FreshnessBadgeLabels>;
  locale?: UiLocale;
  /** 固定「现在」;缺省取 AppClockProvider 的时钟并每分钟刷新。 */
  now?: Date;
  /** 缺省取 AppClockProvider 的时区。 */
  timeZone?: string;
  testId?: string;
  className?: string;
}

function absoluteOf(time: Date, timeZone: string): string {
  const p = zonedParts(time, timeZone);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

/**
 * 查询结果的新鲜度徽标:状态词 + 相对时间(随时钟刷新),绝对时间与说明放在 ⓘ 浮层。
 * 与 `DataAsOf` 分工:DataAsOf 回答「报表截至何时」(页头),本组件回答「这次结果是否实时」(查询区 / 表格工具栏)。
 */
interface FreshnessTimes {
  time: Date | null;
  absolute: string | null;
  relative: string | null;
}

/** 解析取数时刻,得出绝对 / 相对两种文案;时间缺失或不合法时都为 null。 */
function useFreshnessTimes(at: FreshnessBadgeProps["at"], absoluteLabel: string | null | undefined, nowProp: Date | undefined, zoneProp: string | undefined, locale: string): FreshnessTimes {
  const clock = useAppClock();
  const ticking = useNow();
  const now = nowProp ?? ticking;
  const timeZone = safeTimeZone(zoneProp ?? clock.timeZone);
  const time = at ? parseDataTime(at, timeZone) : null;
  if (!time) return { time: null, absolute: absoluteLabel ?? null, relative: null };
  return { time, absolute: absoluteLabel ?? absoluteOf(time, timeZone), relative: relativeTime(time.toISOString(), locale, now.getTime(), timeZone) };
}

function FreshnessInfo({ about, fetched, absolute, hint, locale, testId }: { about: string; fetched: string | null; absolute: string | null; hint: ReactNode; locale: UiLocale; testId?: string }) {
  if (!absolute && !hint) return null;
  return (
    <InfoTooltip label={about} locale={locale} testId={testId}>
      {fetched ? <span className="block tabular-nums">{fetched}</span> : null}
      {hint ? <span className="block">{hint}</span> : null}
    </InfoTooltip>
  );
}

/**
 * 查询结果的新鲜度徽标:状态词 + 相对时间(随时钟刷新),绝对时间与说明放在 ⓘ 浮层。
 * 与 `DataAsOf` 分工:DataAsOf 回答「报表截至何时」(页头),本组件回答「这次结果是否实时」(查询区 / 表格工具栏)。
 */
export function FreshnessBadge({ status, at, absoluteLabel, hint, showAge, labels: labelsProp, locale, now, timeZone, testId, className = "" }: FreshnessBadgeProps) {
  const uiLocale = resolveUiLocale(locale, useUiLocale());
  const labels = useDefaultLabels(FRESHNESS_BADGE_LABEL_CATALOG, labelsProp, uiLocale);
  const { time, absolute, relative } = useFreshnessTimes(at, absoluteLabel, now, timeZone, uiLocale);
  const age = (showAge ?? status !== "live") && relative ? labels.age(relative) : null;
  const tone = TONE[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-caption text-ink-faint ${className}`.trim()} data-part="freshness-badge" data-status={status} data-test-id={testId}>
      {tone === "none" ? (
        <span className={STATUS_TEXT_CLASS} data-test-id={partId(testId, "status")}>{labels[status]}</span>
      ) : (
        <Badge tone={tone} testId={partId(testId, "status")}>{labels[status]}</Badge>
      )}
      {age ? (
        <time dateTime={time?.toISOString()} className="tabular-nums" suppressHydrationWarning data-test-id={partId(testId, "age")}>
          {age}
        </time>
      ) : null}
      <FreshnessInfo about={labels.about} fetched={absolute ? labels.fetched(absolute) : null} absolute={absolute} hint={hint} locale={uiLocale} testId={partId(testId, "info")} />
    </span>
  );
}
