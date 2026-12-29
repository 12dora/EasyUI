/**
 * EasyUI — 时长的约数显示(纯函数):剩余时间、预计耗时。
 *
 * 只给一个单位、取整:「不到 1 分钟」「约 25 分钟」「约 3 小时」「约 2 天」,不显示原始秒数,
 * 也不写「2 小时 13 分 5 秒」这种假精确(预计值本来就是估算)。
 * 舍入进位后跨单位时换到大单位:59.6 分钟是「约 1 小时」,23.6 小时是「约 1 天」。
 * 数字与单位之间用不换行空格(与 `formatQuantity` 一致),「约 3 / 小时」不会被折成两行。
 */
import { formatNumber } from "./format";
import { uiLocaleOf, type UiLocale } from "./label-locale";

const NBSP = "\u00a0";
const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;

type DurationUnit = "minute" | "hour" | "day";

interface DurationWords {
  lessThanMinute: string;
  approx: (count: string, unit: DurationUnit, value: number) => string;
}

const ZH_UNIT: Record<DurationUnit, string> = { minute: "分钟", hour: "小时", day: "天" };

const ZH: DurationWords = {
  lessThanMinute: `不到${NBSP}1${NBSP}分钟`,
  approx: (count, unit) => `约${NBSP}${count}${NBSP}${ZH_UNIT[unit]}`,
};

const EN: DurationWords = {
  lessThanMinute: "under a minute",
  approx: (count, unit, value) => `about${NBSP}${count}${NBSP}${unit}${value === 1 ? "" : "s"}`,
};

export interface FormatApproxDurationOptions {
  /** `en*` 用英文,其余中文。 */
  locale?: string;
  /** 无法解析(负数、NaN、null)时的占位,默认 `—`。 */
  fallback?: string;
}

/** 秒数 → 取整到一个单位后的值;进位到下一单位的门槛时换大单位。 */
function pickUnit(seconds: number): { unit: DurationUnit; value: number } {
  const minutes = Math.round(seconds / MINUTE);
  if (minutes < 60) return { unit: "minute", value: minutes };
  const hours = Math.round(seconds / HOUR);
  if (hours < 24) return { unit: "hour", value: hours };
  return { unit: "day", value: Math.max(1, Math.round(seconds / DAY)) };
}

/**
 * 约数时长:`formatApproxDuration(10_800)` → `约 3 小时`;`{ locale: "en" }` → `about 3 hours`。
 * 不足 30 秒(四舍五入后不到 1 分钟)为「不到 1 分钟」。
 */
export function formatApproxDuration(seconds: number | null | undefined, options: FormatApproxDurationOptions = {}): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return options.fallback ?? "—";
  const locale = uiLocaleOf(options.locale);
  const words = locale === "en" ? EN : ZH;
  if (seconds < MINUTE / 2) return words.lessThanMinute;
  const { unit, value } = pickUnit(Math.max(seconds, MINUTE));
  return words.approx(formatNumber(value, { decimals: 0, locale }), unit, value);
}

/** 不满 1 小时的上限:3570 秒(59.5 分钟)起按小时,四舍五入后不会出现「60 分钟」。 */
const HOUR_THRESHOLD = 3570;

export interface DurationParts {
  value: number;
  unit: "minute" | "hour";
}

/**
 * 时长 → 一个数字 + 一个单位:不足 3570 秒取整分钟,否则取小时(1 位小数)。
 * `durationParts(2700)` → `{ value: 45, unit: "minute" }`;`durationParts(45_000)` → `{ value: 12.5, unit: "hour" }`。
 * 负数、NaN 按 0。
 */
export function durationParts(seconds: number): DurationParts {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  if (safe < HOUR_THRESHOLD) return { value: Math.round(safe / MINUTE), unit: "minute" };
  return { value: Math.round(safe / 360) / 10, unit: "hour" };
}

const DURATION_UNITS: Record<UiLocale, Record<DurationParts["unit"], string>> = {
  "zh-CN": { minute: "分钟", hour: "小时" },
  en: { minute: "min", hour: "h" },
};

export interface FormatDurationOptions {
  /** `en*` 用英文,其余中文。 */
  locale?: UiLocale | string;
  /** 无法解析(null、undefined、NaN)时的占位,默认 `—`。 */
  fallback?: string;
}

/**
 * 精确到一位的时长:`formatDuration(2700)` → `45 分钟`,`formatDuration(45_000)` → `12.5 小时`(整数小时不写 `.0`);
 * `{ locale: "en" }` → `45 min` / `12.5 h`。数字与单位之间是不换行空格;大数带千分位。
 */
export function formatDuration(seconds: number | null | undefined, options: FormatDurationOptions = {}): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return options.fallback ?? "—";
  const locale = uiLocaleOf(options.locale);
  const { value, unit } = durationParts(seconds);
  return `${formatNumber(value, { maxDecimals: 1, locale })}${NBSP}${DURATION_UNITS[locale][unit]}`;
}
