import { formatNumber } from "../format";
import { formatDateLabel, formatTime } from "../format-date";
import { formatDuration } from "../format-duration";
import type { UiLocale } from "../label-locale";
import { REPORT_TZ } from "./usage-model";

/** 整数计数:`8,100`。 */
export function countText(value: number, locale: UiLocale): string {
  return formatNumber(value, { decimals: 0, locale });
}

/** 使用时长:「45 分钟」「12.5 小时」;缺失为「—」。 */
export function durationText(seconds: number | null | undefined, locale: UiLocale): string {
  return formatDuration(seconds, { locale });
}

/** 图上的小时数(一位小数)。 */
export function hoursText(value: number, locale: UiLocale): string {
  return formatNumber(value, { maxDecimals: 1, locale });
}

const MISSING = "—";

/**
 * 最近使用:「11月28日 14:05」(报表时区;不是 `currentYear` 那年才带年份)。
 * `currentYear` 由调用方按宿主时钟(`useAppClock`)算一次传入;缺失或无法解析时只写一个「—」。
 */
export function lastActiveText(iso: string | null | undefined, locale: UiLocale, currentYear?: number): string {
  if (!iso) return MISSING;
  const day = formatDateLabel(iso, { locale, currentYear, timeZone: REPORT_TZ, fallback: "" });
  const time = formatTime(iso, { timeZone: REPORT_TZ, fallback: "" });
  return day && time ? `${day} ${time}` : MISSING;
}
