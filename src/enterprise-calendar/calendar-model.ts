import { addDays, daysApart, daysInMonth, formatDate, isoWeekday } from "./calendar-dates";
import type {
  CalendarCellTone,
  CalendarDayKind,
  CalendarNationalNote,
  CompanyCalendarDay,
  EnterpriseCalendarLabels,
  NationalCalendarDay,
} from "./types";

/** 调休上班日归到节日名下的最远距离(日历日)。 */
export const MAKEUP_REACH_DAYS = 14;

/** 放假格在一周行里的位置:连续的放假日连成一条,只在两端与换行处收圆角。 */
export type CalendarBand = "single" | "start" | "middle" | "end";

/** 一天在年历里的样子:状态、来源、连放位置、悬停提示。 */
export interface CalendarCell {
  date: string;
  /** 几号。 */
  dayOfMonth: number;
  kind: CalendarDayKind;
  tone: CalendarCellTone;
  /** 来源(手工指定的一律 `manual`);每周休息日与未写来源的没有来源。 */
  source: string | null;
  /** 来源的文字;没有登记的来源为 `null`。 */
  sourceLabel: string | null;
  /** 需要另写一句的来源文字:完整状态里已经写到的(调休上班之于调休)为 `null`。 */
  sourceNote: string | null;
  /** 节日名或手工说明(公司没写时取国家节日名)。 */
  name: string | null;
  manual: boolean;
  today: boolean;
  /** 国家当天的安排与公司不同时才有。 */
  national: CalendarNationalNote | null;
  /** 几月几日、星期几。 */
  dateLabel: string;
  /** 完整状态:上班 / 休息 / 放假,休息日上班另写「调休上班」。 */
  stateLabel: string;
  nationalText: string | null;
  /** 悬停提示 / 读屏名(多行,行与行之间 `\n`)。 */
  title: string;
  /** 补全后的这一天,交给 `onDayClick` / `renderDayPopover`。 */
  day: CompanyCalendarDay;
  /** 放假日在所在周行里的位置,由 `monthsOf` 按前后两天给出;非放假日与单独取一天时为 `null`。 */
  band: CalendarBand | null;
  /** 节日名标在本月这一段假期的第一天,`span` 是本周行里可占的格数;其余格为 `null`。 */
  holidayName: { text: string; span: number } | null;
}

/** 一个月的周行(周一起),每行 7 格,月初月末不属于本月的格为 `null`。 */
export type MonthWeeks = (CalendarCell | null)[][];

export interface DayContext {
  restWeekdays: readonly number[];
  national?: NationalCalendarDay;
  today?: string;
  labels: EnterpriseCalendarLabels;
}

/** 手工指定过:`manual` 为真,或来源写的就是 `manual`。 */
export function isManual(day: Pick<CompanyCalendarDay, "manual" | "source">): boolean {
  return day.manual === true || day.source === "manual";
}

/** 缺的日期按每周休息日推出:休息日是「休息」,其余是「上班」,来源 `weekly`。 */
export function resolveDay(date: string, given: CompanyCalendarDay | undefined, restWeekdays: readonly number[]): CompanyCalendarDay {
  if (given) return given;
  return { date, kind: restWeekdays.includes(isoWeekday(date)) ? "rest" : "workday", source: "weekly" };
}

export function toneOf(day: Pick<CompanyCalendarDay, "date" | "kind">, restWeekdays: readonly number[]): CalendarCellTone {
  if (day.kind === "holiday") return "holiday";
  if (day.kind === "rest") return "rest";
  return restWeekdays.includes(isoWeekday(day.date)) ? "extra" : "work";
}

/** 国家当天的安排与公司不同才有:国家放假而公司上班 / 国家调休上班而公司休息。 */
export function nationalNoteOf(kind: CalendarDayKind, national: NationalCalendarDay | null | undefined): CalendarNationalNote | null {
  if (!national) return null;
  const working = kind === "workday";
  if (national.off && working) return "off";
  if (!national.off && !working) return "work";
  return null;
}

/** 来源文字:只认目录里登记过的来源(自有键,`constructor` 之类不算),未知来源没有小标。 */
export function sourceLabelOf(source: string | null | undefined, labels: EnterpriseCalendarLabels): string | null {
  if (!source || !Object.prototype.hasOwnProperty.call(labels.sources, source)) return null;
  return labels.sources[source] ?? null;
}

/** 第一个非空文字(公司写的说明优先于国家节日名),都没有为 `null`。 */
function firstText(...texts: (string | null | undefined)[]): string | null {
  return texts.find((text): text is string => typeof text === "string" && text !== "") ?? null;
}

function effectiveSource(day: CompanyCalendarDay, manual: boolean): string | null {
  if (manual) return "manual";
  return day.source && day.source !== "weekly" ? day.source : null;
}

/** 悬停提示的各段:日期、今天、节日名、完整状态、来源、国家安排(没有的略去)。 */
function titleLines(cell: Pick<CalendarCell, "dateLabel" | "today" | "name" | "stateLabel" | "sourceNote" | "nationalText">, labels: EnterpriseCalendarLabels): string[] {
  const { dateLabel, today, name, stateLabel, sourceNote, nationalText } = cell;
  const lines = [dateLabel, today ? labels.today : null, name, stateLabel, sourceNote ? labels.sourceLine(sourceNote) : null, nationalText];
  return lines.filter((line): line is string => Boolean(line));
}

export function dayCell(day: CompanyCalendarDay, context: DayContext): CalendarCell {
  const { restWeekdays, national: nationalDay, today, labels } = context;
  const parts = day.date.split("-").map(Number);
  const month = parts[1] ?? 0;
  const dayOfMonth = parts[2] ?? 0;
  const tone = toneOf(day, restWeekdays);
  const note = nationalNoteOf(day.kind, nationalDay);
  const manual = isManual(day);
  const source = effectiveSource(day, manual);
  const sourceLabel = sourceLabelOf(source, labels);
  const stateLabel = tone === "extra" ? labels.restWork : labels.kinds[day.kind];
  const base = {
    date: day.date,
    dayOfMonth,
    kind: day.kind,
    tone,
    source,
    sourceLabel,
    sourceNote: sourceLabel && !stateLabel.includes(sourceLabel) ? sourceLabel : null,
    name: firstText(day.name, nationalDay?.name),
    manual,
    today: today === day.date,
    national: note,
    dateLabel: labels.dateLabel(month, dayOfMonth, labels.weekdayNames[isoWeekday(day.date) - 1] ?? ""),
    stateLabel,
    nationalText: note ? { off: labels.nationalOff, work: labels.nationalWork }[note] : null,
    day,
    band: null,
    holidayName: null,
  };
  return { ...base, title: titleLines(base, labels).join("\n") };
}

export interface MonthsInput {
  year: number;
  days: readonly CompanyCalendarDay[];
  restWeekdays: readonly number[];
  national?: readonly NationalCalendarDay[];
  today?: string;
  labels: EnterpriseCalendarLabels;
}

function indexByDate<T extends { date: string }>(items: readonly T[] | undefined, prefix: string): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items ?? []) if (item.date.startsWith(prefix)) map.set(item.date, item);
  return map;
}

const isHoliday = (cell: CalendarCell | null | undefined): cell is CalendarCell => cell?.tone === "holiday";

/** `cells` 是一个月按周一起排好的格子(月初前为 `null`);第 `at` 格的连放位置。 */
function bandOf(cells: readonly (CalendarCell | null)[], at: number): CalendarBand {
  const joinsLeft = at % 7 > 0 && isHoliday(cells[at - 1]);
  const joinsRight = at % 7 < 6 && isHoliday(cells[at + 1]);
  if (joinsLeft) return joinsRight ? "middle" : "end";
  return joinsRight ? "start" : "single";
}

/** 同名假期的第一天才写节日名,可占到本周行里同名假期的末尾。 */
function holidayNameOf(cells: readonly (CalendarCell | null)[], at: number): CalendarCell["holidayName"] {
  const name = cells[at]?.name;
  const same = (cell: CalendarCell | null | undefined) => isHoliday(cell) && cell.name === name;
  if (!name || same(cells[at - 1])) return null;
  const rowEnd = at - (at % 7) + 7;
  let span = 1;
  while (at + span < rowEnd && same(cells[at + span])) span += 1;
  return { text: name, span };
}

/** 一年 12 个月的周行(周一起);`days` 可稀疏,不在本年内的日期忽略,同一天重复时后者为准。 */
export function monthsOf({ year, days, restWeekdays, national, today, labels }: MonthsInput): MonthWeeks[] {
  const prefix = `${String(year).padStart(4, "0")}-`;
  const given = indexByDate(days, prefix);
  const nationalByDate = indexByDate(national, prefix);
  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const first = formatDate(year, month, 1);
    const cells: (CalendarCell | null)[] = Array.from({ length: isoWeekday(first) - 1 }, () => null);
    for (let day = 1; day <= daysInMonth(year, month); day += 1) {
      const date = formatDate(year, month, day);
      cells.push(dayCell(resolveDay(date, given.get(date), restWeekdays), { restWeekdays, national: nationalByDate.get(date), today, labels }));
    }
    const joined = cells.map((cell, at) => (isHoliday(cell) ? { ...cell, band: bandOf(cells, at), holidayName: holidayNameOf(cells, at) } : cell));
    const weeks: MonthWeeks = [];
    for (let at = 0; at < joined.length; at += 7) {
      const week = joined.slice(at, at + 7);
      while (week.length < 7) week.push(null);
      weeks.push(week);
    }
    return weeks;
  });
}

/** 放假安排里的一段假期:连续、同名的放假日。 */
export interface CalendarHoliday {
  name: string | null;
  from: string;
  to: string;
  /** 连同中间每周休息日的天数。 */
  days: number;
  /** 其中来源是厂休的天数。 */
  closureDays: number;
  /** 归在这段假期名下的调休上班日(同名、相距 `MAKEUP_REACH_DAYS` 天以内)。 */
  makeups: string[];
}

/** 调休上班日归到最近的同名假期;太远或没有同名假期的不归。 */
function holidayOfMakeup(holidays: readonly CalendarHoliday[], cell: CalendarCell): CalendarHoliday | null {
  let nearest: CalendarHoliday | null = null;
  let reach = MAKEUP_REACH_DAYS + 1;
  for (const holiday of holidays) {
    if (holiday.name !== cell.name) continue;
    const distance = Math.min(daysApart(cell.date, holiday.from), daysApart(cell.date, holiday.to));
    if (distance < reach) [nearest, reach] = [holiday, distance];
  }
  return nearest;
}

const cellsOf = (months: readonly MonthWeeks[]): CalendarCell[] => months.flat(2).filter((cell): cell is CalendarCell => cell !== null);

/** 同名的放假日归成一段(按日期升序):连续,或中间只隔每周休息日(隔着的休息日算进天数)。 */
function holidayRunsOf(cells: readonly CalendarCell[]): CalendarHoliday[] {
  const holidays: CalendarHoliday[] = [];
  // 当前这段假期之后接着的每周休息日:后面又是同名假期时一并算进这一段
  let gap = 0;
  for (const cell of cells) {
    const last = holidays.at(-1);
    if (cell.tone === "rest") {
      gap += 1;
      continue;
    }
    if (cell.tone === "holiday") {
      const closure = cell.source === "spring_closure" ? 1 : 0;
      if (last && last.name === cell.name && addDays(last.to, gap + 1) === cell.date) {
        last.to = cell.date;
        last.days += gap + 1;
        last.closureDays += closure;
      } else {
        holidays.push({ name: cell.name, from: cell.date, to: cell.date, days: 1, closureDays: closure, makeups: [] });
      }
    }
    gap = 0;
  }
  return holidays;
}

/** 全年的放假安排,从 `monthsOf` 排好的格子里归并,调休上班日记到同名假期名下。 */
export function holidaysOf(months: readonly MonthWeeks[]): CalendarHoliday[] {
  const cells = cellsOf(months);
  const holidays = holidayRunsOf(cells);
  for (const cell of cells) {
    if (cell.tone === "extra" && cell.name) holidayOfMakeup(holidays, cell)?.makeups.push(cell.date);
  }
  return holidays;
}

export interface CalendarSummaryCounts {
  /** 全年上班的天数(含调休上班)。 */
  work: number;
  holiday: number;
  /** 休息日上班的天数。 */
  extra: number;
}

export function summaryOf(months: readonly MonthWeeks[]): CalendarSummaryCounts {
  const cells = cellsOf(months);
  return {
    work: cells.filter((cell) => cell.kind === "workday").length,
    holiday: cells.filter((cell) => cell.tone === "holiday").length,
    extra: cells.filter((cell) => cell.tone === "extra").length,
  };
}

/** 点一天能做的:只给与现状相反的一项(上班 → 放假,休息 / 放假 → 上班);手工指定过的另给「恢复自动」。 */
export function dayActions(day: Pick<CompanyCalendarDay, "kind" | "manual" | "source">): { set: CalendarDayKind; restore: boolean } {
  return { set: day.kind === "workday" ? "holiday" : "workday", restore: isManual(day) };
}

/** 年份切换的范围:缺省今年 ±2;当前年份在范围外时并入,保证选项里总有当前值。 */
export function yearRange(current: number, year: number, minYear?: number, maxYear?: number): { min: number; max: number } {
  return { min: Math.min(minYear ?? current - 2, year), max: Math.max(maxYear ?? current + 2, year) };
}
