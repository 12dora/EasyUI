import type { CalendarDayKind, CompanyCalendarDay, NationalCalendarDay } from "@easy-enterprise/ui/enterprise-calendar";

/*
 * 公司日历的演示数据:双休公司,照国家放假安排排出法定假与调休上班,另有一天厂休与一天手工放假。
 * 只给与「每周休息日」不同的日子(稀疏),其余由年历按每周休息日补出。人名、说明都是演示值。
 */

export const DEMO_REST_WEEKDAYS: readonly number[] = [6, 7];
export const DEMO_TODAY = "2026-10-06";

const day = (date: string, kind: CalendarDayKind, source: string, name: string | null, extra: Partial<CompanyCalendarDay> = {}): CompanyCalendarDay => ({
  date,
  kind,
  source,
  name,
  ...extra,
});

/** `MM-DD` 连续若干天(演示用,不跨月)。 */
const run = (month: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => `${month}-${String(from + index).padStart(2, "0")}`);

/** 某一年的稀疏日期(日期照 2026 年排,其他年份只当样子看)。调休上班与它的节日同名,放假安排里归在一起。 */
export function demoDays(year: number): CompanyCalendarDay[] {
  const d = (date: string) => `${year}-${date}`;
  const holidays = (dates: string[], source: string, name: string) => dates.map((date) => day(d(date), "holiday", source, name));
  return [
    ...holidays(run("01", 1, 3), "statutory", "元旦"),
    day(d("02-14"), "workday", "swap", "春节"),
    ...holidays(run("02", 15, 23), "statutory", "春节"),
    ...holidays(["02-24"], "spring_closure", "春节"),
    day(d("02-28"), "workday", "swap", "春节"),
    ...holidays(run("04", 4, 6), "statutory", "清明节"),
    ...holidays(run("05", 1, 5), "statutory", "劳动节"),
    day(d("05-09"), "workday", "swap", "劳动节"),
    day(d("06-12"), "holiday", "manual", "公司活动", { manual: true, autoKind: "workday", autoSource: "weekly" }),
    ...holidays(run("06", 19, 21), "statutory", "端午节"),
    // 09-20 是周日:调休上班格由它撑起。
    day(d("09-20"), "workday", "swap", "国庆节"),
    ...holidays(run("09", 25, 27), "statutory", "中秋节"),
    ...holidays(run("10", 1, 7), "statutory", "国庆节"),
    day(d("10-10"), "workday", "swap", "国庆节"),
  ];
}

/** 某一年国家的放假安排;10 月 8 日国家放假而公司上班,会提示「国家:放假」。 */
export function demoNational(year: number): NationalCalendarDay[] {
  const d = (date: string) => `${year}-${date}`;
  const off = (dates: string[], name: string) => dates.map((date) => ({ date: d(date), name, off: true }));
  return [
    ...off(run("01", 1, 3), "元旦"),
    ...off(run("02", 15, 23), "春节"),
    ...off(run("04", 4, 6), "清明节"),
    ...off(run("05", 1, 5), "劳动节"),
    ...off(run("06", 19, 21), "端午节"),
    ...off(run("09", 25, 27), "中秋节"),
    ...off(run("10", 1, 8), "国庆节"),
  ];
}

/** 手工设置一天:换掉当天的记录,并记下手工之前的自动结果(再次手工设置沿用最初的自动结果)。 */
export function setManual(days: readonly CompanyCalendarDay[], date: string, kind: CalendarDayKind, note: string | null): CompanyCalendarDay[] {
  const previous = days.find((item) => item.date === date);
  const next = day(date, kind, "manual", note, { manual: true, ...autoResultOf(previous) });
  return [...days.filter((item) => item.date !== date), next];
}

type AutoResult = Pick<CompanyCalendarDay, "autoKind" | "autoSource" | "autoName">;

/** 手工之前的自动结果:原本就是手工的沿用它记下的,否则取原记录本身;没有原记录则全空。 */
function autoResultOf(previous: CompanyCalendarDay | undefined): AutoResult {
  if (!previous) return { autoKind: null, autoSource: null, autoName: null };
  if (previous.manual) return { autoKind: previous.autoKind, autoSource: previous.autoSource, autoName: previous.autoName };
  return { autoKind: previous.kind, autoSource: previous.source ?? null, autoName: previous.name ?? null };
}

/** 恢复自动:回到手工之前的结果;自动结果就是每周休息日本身(没有记录)时去掉当天的记录。 */
export function restoreAuto(days: readonly CompanyCalendarDay[], date: string): CompanyCalendarDay[] {
  const previous = days.find((item) => item.date === date);
  const rest = days.filter((item) => item.date !== date);
  if (!previous?.autoKind || previous.autoSource === "weekly") return rest;
  return [...rest, day(date, previous.autoKind, previous.autoSource ?? "imported", previous.autoName ?? null)];
}
