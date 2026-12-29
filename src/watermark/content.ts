/**
 * 水印文字行(纯函数):明水印用(隐水印只编码载荷数字,不画文字)。
 *
 * 顺序固定:姓名 → 账号 → 工号末 4 位 → 日期时间 → 自定义行。
 * 勾了某项但值为空时跳过该行(不出空行)。日期时间按业务时区(`APP_TIME_ZONE`)格式化到分钟。
 */
import { APP_TIME_ZONE } from "../clock-core";
import { formatDateTime, type DateInput } from "../format-date";
import type { WatermarkIdentity, WatermarkSettings } from "./types";

/** 工号末几位。 */
export const EMPLOYEE_TAIL_LENGTH = 4;

export interface WatermarkLinesOptions {
  /** 日期时间行的时区,缺省 `APP_TIME_ZONE`。 */
  timeZone?: string;
}

/** 工号末 4 位;不足 4 位取全部;空值返回空串。 */
export function employeeTail(employeeNumber: string | null | undefined): string {
  const value = employeeNumber?.trim() ?? "";
  return value.length > EMPLOYEE_TAIL_LENGTH ? value.slice(-EMPLOYEE_TAIL_LENGTH) : value;
}

function optional(enabled: boolean, value: string | null | undefined): string[] {
  const text = value?.trim() ?? "";
  return enabled && text !== "" ? [text] : [];
}

/** 按设置拼出水印文字行。`now` 为当前时刻(宿主 / 组件已按服务端时间校正)。 */
export function watermarkLines(
  settings: WatermarkSettings,
  identity: WatermarkIdentity,
  now: DateInput,
  { timeZone = APP_TIME_ZONE }: WatermarkLinesOptions = {},
): string[] {
  const datetime = settings.includeDatetime ? formatDateTime(now, { timeZone, fallback: "" }) : "";
  return [
    ...optional(true, identity.name),
    ...optional(settings.includeAccount, identity.username),
    ...optional(settings.includeEmployeeTail, employeeTail(identity.employeeNumber)),
    ...optional(settings.includeDatetime, datetime),
    ...optional(true, settings.customText),
  ];
}
