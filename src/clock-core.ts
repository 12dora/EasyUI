// 纯函数,不带 "use client":服务端组件也可直接调用。
import { parseDataTime, safeTimeZone, zonedParts } from "./primitives/data-as-of-format";

/** 业务默认时区:日历日一律按它算,绝不用浏览器本地时区。 */
export const APP_TIME_ZONE = "Asia/Shanghai";

export interface AppClock {
  readonly timeZone: string;
  /** 演示 / 测试固定的日历日 YYYY-MM-DD;null = 真实日期 */
  readonly fixedDate: string | null;
  /** 演示锚点(创建时传入的原串);null = 不锚定。 */
  readonly anchor?: string | null;
  /**
   * 有 anchor:锚点时刻 + 创建以来流逝的真实时间(时间照常走,只是起点被搬到锚点);
   * 有 fixedDate:再把墙上日期钉到 fixedDate(墙上时刻保留,均按 timeZone)。
   */
  now(): Date;
  /** now() 在 timeZone 下的 YYYY-MM-DD。 */
  today(): string;
}

export interface AppClockOptions {
  timeZone?: string;
  fixedDate?: string | null;
  /**
   * 演示起点:now() = anchor + 创建以来的流逝时间。带偏移的 ISO 按绝对时刻,
   * 无偏移的墙上时间 / 日期按 timeZone 解释;不合法抛 RangeError。可与 fixedDate 叠加。
   */
  anchor?: string | null;
  /** 真实时间来源,测试注入用(anchor 的流逝时间也以它为准)。 */
  now?: () => Date;
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 真实存在的日历日;2026-02-30 不会被进位成 3 月。 */
export function isIsoDay(value: string): boolean {
  const match = ISO_DAY.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** 某时刻在 timeZone 下的日历日 YYYY-MM-DD。 */
export function zonedDay(instant: Date, timeZone: string): string {
  const p = zonedParts(instant, safeTimeZone(timeZone));
  return `${p.year}-${p.month}-${p.day}`;
}

/** 纯日历加减(UTC 运算,无时区、无夏令时),自动处理跨月跨年。 */
export function addDays(isoDay: string, days: number): string {
  if (!isIsoDay(isoDay)) throw new RangeError(`Invalid ISO day: ${isoDay}`);
  const [year, month, day] = isoDay.split("-").map(Number);
  const moved = new Date(Date.UTC(year, month - 1, day + days));
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  return `${pad(moved.getUTCFullYear(), 4)}-${pad(moved.getUTCMonth() + 1)}-${pad(moved.getUTCDate())}`;
}

/** 把真实时刻的「时分秒」搬到 fixedDate 当天(同一时区下),毫秒原样保留。 */
function pinToDate(real: Date, fixedDate: string, timeZone: string): Date {
  const p = zonedParts(real, timeZone);
  const pinned = parseDataTime(`${fixedDate}T${p.hour}:${p.minute}:${p.second}`, timeZone);
  return new Date((pinned ?? real).getTime() + real.getUTCMilliseconds());
}

/** 锚点转毫秒;空串 / 无法解析抛 RangeError,与 fixedDate 一致。 */
function anchorMs(anchor: string, timeZone: string): number {
  const parsed = parseDataTime(anchor, timeZone);
  if (parsed === null) throw new RangeError(`Invalid anchor: ${anchor}`);
  return parsed.getTime();
}

/** 创建时钟:fixedDate 不是真实日历日 / anchor 无法解析抛 RangeError;时区拼错回落默认时区。 */
export function createAppClock(options: AppClockOptions = {}): AppClock {
  const timeZone = safeTimeZone(options.timeZone ?? APP_TIME_ZONE);
  const fixedDate = options.fixedDate ?? null;
  if (fixedDate !== null && !isIsoDay(fixedDate)) throw new RangeError(`Invalid fixedDate: ${fixedDate}`);
  const anchor = options.anchor ?? null;
  const source = options.now ?? (() => new Date());
  const origin = anchor === null ? null : anchorMs(anchor, timeZone);
  // 没有锚点时不多读一次时钟,保持与旧行为完全一致
  const createdAt = origin === null ? 0 : source().getTime();
  const now = (): Date => {
    const real = source();
    const instant = origin === null ? real : new Date(origin + (real.getTime() - createdAt));
    return fixedDate === null ? instant : pinToDate(instant, fixedDate, timeZone);
  };
  return { timeZone, fixedDate, anchor, now, today: () => zonedDay(now(), timeZone) };
}

/** 默认时钟:真实时间 + APP_TIME_ZONE。 */
export const SYSTEM_CLOCK: AppClock = createAppClock();
