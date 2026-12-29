/**
 * `FieldTimePicker` / `FieldTimeRangePicker` 的值换算:宿主存 "HH:mm"(或 `format="HH:mm:ss"` 时 "HH:mm:ss")字符串,antd TimePicker 要 dayjs。
 * 只在 `./antd` 入口里用(dayjs 不进主包);公开的 `parseTimeString` / `toTimeString` 保持单参数,带格式的版本只给选择器内部。
 */
import dayjs, { type Dayjs } from "dayjs";

/** 值的字符串格式;缺省 "HH:mm",带秒用 "HH:mm:ss"。 */
export type FieldTimeFormat = "HH:mm" | "HH:mm:ss";

/** 禁用的时 / 分 / 秒(antd `disabledTime` 的返回形态,不含毫秒)。 */
export interface FieldDisabledTimes {
  disabledHours?: () => number[];
  disabledMinutes?: (hour: number) => number[];
  disabledSeconds?: (hour: number, minute: number) => number[];
}

/** "HH:mm",数据库 time 列常带的 ":ss" 也接受(`format="HH:mm"` 时秒丢弃)。 */
const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

/** "HH:mm" / "HH:mm:ss" → dayjs(当天该时刻;`format="HH:mm"` 时秒丢弃);空值 / 不合法返回 null。选择器内部用,带格式。 */
export function parseTime(value: string | null | undefined, format: FieldTimeFormat): Dayjs | null {
  const match = value ? TIME_PATTERN.exec(value.trim()) : null;
  if (!match) return null;
  const second = format === "HH:mm:ss" ? Number(match[3] ?? 0) : 0;
  return dayjs().hour(Number(match[1])).minute(Number(match[2])).second(second).millisecond(0);
}

/** dayjs → 带格式的时间串;空值返回 null。选择器内部用。 */
export function formatTime(value: Dayjs | null | undefined, format: FieldTimeFormat): string | null {
  return value ? value.format(format) : null;
}

/** "HH:mm",数据库 time 列常带的 ":ss" 也接受(秒丢弃);空值 / 不合法返回 null。只收一个参数:`values.map(parseTimeString)` 照常可用。 */
export function parseTimeString(value: string | null | undefined): Dayjs | null {
  return parseTime(value, "HH:mm");
}

/** dayjs → "HH:mm";空值返回 null。只收一个参数:`dates.map(toTimeString)` 照常可用。 */
export function toTimeString(value: Dayjs | null | undefined): string | null {
  return formatTime(value, "HH:mm");
}

/** 单个时间的禁用:宿主收到字符串时刻;没给就不传(antd 无禁用)。 */
export function singleDisabledTime(host: ((time: string) => FieldDisabledTimes) | undefined, format: FieldTimeFormat): ((date: Dayjs) => FieldDisabledTimes) | undefined {
  return host ? (date) => host(date.format(format)) : undefined;
}

/** 区间的禁用:额外收到正在编辑的是开始还是结束。 */
export function rangeDisabledTime(
  host: ((time: string, range: "start" | "end") => FieldDisabledTimes) | undefined,
  format: FieldTimeFormat,
): ((date: Dayjs, range: "start" | "end") => FieldDisabledTimes) | undefined {
  return host ? (date, range) => host(date.format(format), range) : undefined;
}
