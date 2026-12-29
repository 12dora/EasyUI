// 纯函数,不带 "use client":服务端组件也可直接调用。

export interface DataAsOfLabels {
  /** 如 (t) => `数据截至 ${t}`。 */
  at: (time: string) => string;
  /** 如 (m) => `已月结至 ${m} 月`;month 为不补零的月份数字。 */
  closedThrough?: (month: string) => string;
}

export interface FormatDataAsOfOptions {
  at: string | Date;
  closedThrough?: string;
  labels: DataAsOfLabels;
  locale?: string;
  timeZone?: string;
  now?: Date;
}

export interface DataAsOfText {
  text: string;
  /** 悬停提示:时区内完整时间 YYYY-MM-DD HH:mm:ss。 */
  title: string;
}

export interface ZonedParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
}

const zonedFormatters = new Map<string, Intl.DateTimeFormat>();

/** 按时区缓存 formatter:表格里每个单元格都会走到这里,不能每次 new。 */
function zonedFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = zonedFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    zonedFormatters.set(timeZone, fmt);
  }
  return fmt;
}

/** 某时刻在指定时区的墙上年月日时分秒(均为补零字符串)。 */
export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const map: Record<string, string> = {};
  for (const part of zonedFormatter(timeZone).formatToParts(date)) map[part.type] = part.value;
  return { year: map.year, month: map.month, day: map.day, hour: map.hour, minute: map.minute, second: map.second };
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

/** 按语言 + 时区 + 是否带年缓存 formatter(时间线 / 列表里按条目调用)。 */
function dateFormatter(locale: string, timeZone: string, withYear: boolean): Intl.DateTimeFormat {
  const key = `${locale}|${timeZone}|${withYear ? "y" : ""}`;
  let fmt = dateFormatters.get(key);
  if (!fmt) {
    // 中文 long 月份得「10月15日」(numeric 会退化成「10/15」),其他语言用缩写「Oct 15」。
    // 霰弹豁免：这里是时钟下层的零依赖模块(轻入口模块数有预算),中文判定与 isChineseLocale 同一口径就地写
    const month = locale.toLowerCase().startsWith("zh") ? "long" : "short";
    fmt = new Intl.DateTimeFormat(locale, { timeZone, month, day: "numeric", year: withYear ? "numeric" : undefined });
    dateFormatters.set(key, fmt);
  }
  return fmt;
}

function datePart(date: Date, options: { locale: string; timeZone: string; withYear: boolean }): string {
  return dateFormatter(options.locale, options.timeZone, options.withYear).format(date);
}

function closedMonth(closedThrough: string | undefined): string | null {
  const match = closedThrough ? /^\d{4}-(\d{2})$/.exec(closedThrough) : null;
  if (!match) return null;
  const month = Number(match[1]);
  return month >= 1 && month <= 12 ? String(month) : null;
}

interface StampArgs {
  time: Date;
  parts: ZonedParts;
  now: ZonedParts;
  locale: string;
  timeZone: string;
}

/** 当天只写时分,同年补月日,跨年再补年份。 */
function stampText({ time, parts: p, now: n, locale, timeZone }: StampArgs): string {
  const clock = `${p.hour}:${p.minute}`;
  const sameYear = p.year === n.year;
  if (sameYear && p.month === n.month && p.day === n.day) return clock;
  return `${datePart(time, { locale, timeZone, withYear: !sameYear })} ${clock}`;
}

const DEFAULT_LOCALE = "zh-CN";
const DEFAULT_TIME_ZONE = "Asia/Shanghai";

const validLocales = new Set<string>();

/** 「zh_CN」规范成「zh-CN」;Intl 仍不认则回落默认,绝不抛错。已验证的 locale 缓存,表格单元格里反复调用不重复 new Intl。 */
export function safeLocale(locale: string | undefined): string {
  const normalized = (locale ?? DEFAULT_LOCALE).replace(/_/g, "-");
  if (validLocales.has(normalized)) return normalized;
  try {
    new Intl.DateTimeFormat(normalized);
    validLocales.add(normalized);
    return normalized;
  } catch {
    return DEFAULT_LOCALE;
  }
}

const validTimeZones = new Set<string>();

/** 拼错的时区(如「Asia/Shangha」)回落默认时区,绝不抛错。 */
export function safeTimeZone(timeZone: string | undefined): string {
  const zone = timeZone ?? DEFAULT_TIME_ZONE;
  if (validTimeZones.has(zone)) return zone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    validTimeZones.add(zone);
    return zone;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

const WALL_TIME = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?$/;

function zoneOffsetMs(instant: number, timeZone: string): number {
  const p = zonedParts(new Date(instant), timeZone);
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** 无偏移的字符串按 timeZone 的墙上时间解释(服务端 UTC 与浏览器结果一致);带 Z/±hh:mm 及 Date 按绝对时刻。 */
export function parseDataTime(at: string | Date, timeZone: string): Date | null {
  const match = typeof at === "string" ? WALL_TIME.exec(at.trim()) : null;
  if (match && !isRealWallTime(match)) return null;
  const time = match ? wallTimeToDate(match, timeZone) : new Date(at);
  return Number.isNaN(time.getTime()) ? null : time;
}

/** 拒绝 Date.UTC 会悄悄进位的值(如 13 月、25 点)。 */
function isRealWallTime(match: RegExpExecArray): boolean {
  const [, y, mo, d, h = "0", mi = "0", s = "0"] = match;
  const probe = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)));
  const back = [probe.getUTCFullYear(), probe.getUTCMonth() + 1, probe.getUTCDate(), probe.getUTCHours(), probe.getUTCMinutes(), probe.getUTCSeconds()];
  return back.join(",") === [y, mo, d, h, mi, s].map(Number).join(",");
}

/** 无偏移的墙上时间字符串(YYYY-MM-DD 或带 T/空格的时分[秒])直接拆成各段,不经过任何时区换算;不合法返回 null。 */
export function wallTimeParts(text: string): ZonedParts | null {
  const match = WALL_TIME.exec(text);
  if (!match || !isRealWallTime(match)) return null;
  const [, year = "", month = "", day = "", hour = "00", minute = "00", second = "00"] = match;
  return { year, month, day, hour, minute, second };
}

function wallTimeToDate(match: RegExpExecArray, timeZone: string): Date {
  const [, y, mo, d, h = "0", mi = "0", s = "0"] = match;
  const guess = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
  // 两次查偏移:第一次用猜测时刻,第二次用校正后的时刻,跨夏令时切换也能落准。
  const first = guess - zoneOffsetMs(guess, timeZone);
  return new Date(guess - zoneOffsetMs(first, timeZone));
}

/**
 * 数据时间戳文案:当天只写时分,同年补月日,跨年再补年份;
 * closedThrough(YYYY-MM)合法且提供了 labels.closedThrough 时追加月结说明。时间不合法返回 null。
 */
export function formatDataAsOf(options: FormatDataAsOfOptions): DataAsOfText | null {
  const { labels, closedThrough, now = new Date() } = options;
  const locale = safeLocale(options.locale);
  const timeZone = safeTimeZone(options.timeZone);
  const time = parseDataTime(options.at, timeZone);
  if (!time) return null;
  const p = zonedParts(time, timeZone);
  const stamp = stampText({ time, parts: p, now: zonedParts(now, timeZone), locale, timeZone });
  const parts = [labels.at(stamp)];
  const month = closedMonth(closedThrough);
  if (month && labels.closedThrough) parts.push(labels.closedThrough(month));
  return { text: parts.join(" · "), title: `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}` };
}
