import { describe, expect, it } from "vitest";

import { addDays, daysApart, daysInMonth, formatDate, isoWeekday, nextDay } from "./calendar-dates";
import { ENTERPRISE_CALENDAR_LABEL_CATALOG } from "./calendar-labels";
import { dayActions, dayCell, holidaysOf, isManual, monthsOf, nationalNoteOf, sourceLabelOf, summaryOf, toneOf, yearRange } from "./calendar-model";
import { companyCalendarMarker } from "./calendar-marker";
import type { CompanyCalendarDay, NationalCalendarDay } from "./types";

/** 用户风险:休息日上班(周日对调)被画成普通上班、国家与公司不一致的日子没有提示、闰年 / 月初对错星期、未知来源让页面报错。 */

const t = ENTERPRISE_CALENDAR_LABEL_CATALOG["zh-CN"];
const en = ENTERPRISE_CALENDAR_LABEL_CATALOG.en;
const SUNDAY = [7];

const day = (date: string, over: Partial<CompanyCalendarDay> = {}): CompanyCalendarDay => ({ date, kind: "workday", ...over });
const cellOf = (item: CompanyCalendarDay, national?: NationalCalendarDay, today?: string, rest = SUNDAY) => dayCell(item, { restWeekdays: rest, national, today, labels: t });

describe("日期运算(纯字符串,不经本地时区)", () => {
  it("isoWeekday:周一 1、周日 7", () => {
    expect(isoWeekday("2026-10-05")).toBe(1);
    expect(isoWeekday("2026-10-04")).toBe(7);
    expect(isoWeekday("2027-01-01")).toBe(5);
  });

  it("daysInMonth 认闰年", () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 12)).toBe(31);
  });

  it("addDays 跨月跨年,formatDate 补零", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(formatDate(2026, 3, 5)).toBe("2026-03-05");
  });

  it("daysApart:跨月跨年按日历日数,与先后无关", () => {
    expect(daysApart("2026-06-19", "2026-06-21")).toBe(2);
    expect(daysApart("2027-01-02", "2026-12-31")).toBe(2);
  });

  it("nextDay:左右 ±1、上下 ±7、Home / End;越出本月不动", () => {
    const dates = ["2026-10-01", "2026-10-02", "2026-10-03", "2026-10-08", "2026-10-31"];
    expect(nextDay(dates, "2026-10-01", "ArrowRight")).toBe("2026-10-02");
    expect(nextDay(dates, "2026-10-02", "ArrowLeft")).toBe("2026-10-01");
    expect(nextDay(dates, "2026-10-01", "ArrowDown")).toBe("2026-10-08");
    expect(nextDay(dates, "2026-10-08", "ArrowUp")).toBe("2026-10-01");
    expect(nextDay(dates, "2026-10-02", "Home")).toBe("2026-10-01");
    expect(nextDay(dates, "2026-10-02", "End")).toBe("2026-10-31");
    expect(nextDay(dates, "2026-10-01", "ArrowLeft")).toBeNull();
    expect(nextDay(dates, "2026-10-01", "a")).toBeNull();
    expect(nextDay(dates, "2026-11-01", "ArrowRight")).toBeNull();
  });
});

describe("dayCell", () => {
  it("普通工作日:上班、不写来源", () => {
    expect(cellOf(day("2026-10-06"))).toMatchObject({ tone: "work", stateLabel: "上班", source: null, sourceLabel: null, manual: false, dayOfMonth: 6 });
  });

  it("每周休息日:休息、淡色;来源 weekly 不写", () => {
    const cell = cellOf(day("2026-10-11", { kind: "rest", source: "weekly" }));
    expect(cell).toMatchObject({ tone: "rest", stateLabel: "休息", source: null, sourceLabel: null });
  });

  it("法定放假:高亮,写节日名与来源,国家一致不提示", () => {
    const cell = cellOf(day("2026-10-01", { kind: "holiday", source: "statutory", name: "国庆节" }), { date: "2026-10-01", name: "国庆节", off: true });
    expect(cell).toMatchObject({ tone: "holiday", stateLabel: "放假", sourceNote: "法定", name: "国庆节", national: null });
    expect(cell.title.split("\n")).toEqual(["10 月 1 日 星期四", "国庆节", "放假", "来源：法定"]);
  });

  it("休息日上班(单休的周日)写「调休上班」;来源同样是调休时不再重复写", () => {
    const cell = cellOf(day("2026-10-04", { source: "swap" }));
    expect(cell).toMatchObject({ tone: "extra", sourceLabel: "调休", sourceNote: null, stateLabel: "调休上班" });
    expect(cell.title.split("\n")).toEqual(["10 月 4 日 星期日", "调休上班"]);
    expect(cellOf(day("2026-10-04", { source: "manual" })).sourceNote).toBe("手工");
    expect(cellOf(day("2026-10-02", { kind: "holiday", source: "swap" })).sourceNote).toBe("调休");
  });

  it("每周休息日没给时不乱标休息日上班", () => {
    expect(cellOf(day("2026-10-04", { source: "swap" }), undefined, undefined, []).tone).toBe("work");
  });

  it("手工指定:`manual` 或来源 manual 都标「手工」,公司写的说明优先于国家节日名", () => {
    const byFlag = cellOf(day("2026-06-12", { kind: "holiday", source: "statutory", manual: true, name: "公司旅游" }), { date: "2026-06-12", name: "端午节", off: true });
    expect(byFlag).toMatchObject({ manual: true, source: "manual", sourceLabel: "手工", name: "公司旅游" });
    expect(cellOf(day("2026-06-12", { kind: "holiday", source: "manual" }))).toMatchObject({ manual: true, sourceLabel: "手工" });
    expect(isManual({ source: "swap" })).toBe(false);
  });

  it("公司没写说明时取国家节日名", () => {
    expect(cellOf(day("2026-10-02"), { date: "2026-10-02", name: "国庆节", off: true }).name).toBe("国庆节");
  });

  it("未知来源照常渲染、没有小标,也不会误取 Object 原型上的键", () => {
    expect(cellOf(day("2026-06-12", { source: "mystery" }))).toMatchObject({ source: "mystery", sourceLabel: null });
    expect(sourceLabelOf("constructor", t)).toBeNull();
    expect(sourceLabelOf("toString", t)).toBeNull();
    expect(sourceLabelOf("weekly", t)).toBeNull();
    expect(sourceLabelOf(null, t)).toBeNull();
  });

  it("国家放假而公司上班 / 国家调休上班而公司休息,才提示国家的安排", () => {
    expect(nationalNoteOf("workday", { date: "x", name: "国庆节", off: true })).toBe("off");
    expect(nationalNoteOf("rest", { date: "x", name: "国庆节", off: false })).toBe("work");
    expect(nationalNoteOf("holiday", { date: "x", name: "国庆节", off: true })).toBeNull();
    expect(nationalNoteOf("workday", { date: "x", name: "调休", off: false })).toBeNull();
    expect(nationalNoteOf("workday", undefined)).toBeNull();
    const cell = cellOf(day("2026-10-02"), { date: "2026-10-02", name: "国庆节", off: true });
    expect(cell).toMatchObject({ national: "off", nationalText: "国家：放假" });
    expect(cell.title).toContain("国家：放假");
    expect(cellOf(day("2026-10-11", { kind: "rest" }), { date: "2026-10-11", name: "国庆节", off: false }).nationalText).toBe("国家：调休上班");
  });

  it("今天写进提示;英文界面星期写全称,不含中文", () => {
    expect(cellOf(day("2026-10-06"), undefined, "2026-10-06")).toMatchObject({ today: true, title: "10 月 6 日 星期二\n今天\n上班" });
    expect(cellOf(day("2026-10-06"), undefined, "2026-10-05").today).toBe(false);
    const thursday = dayCell(day("2026-10-01"), { restWeekdays: SUNDAY, labels: en });
    expect(thursday.dateLabel).toBe("Thursday, Oct 1");
    expect(thursday.title).not.toMatch(/[\u4e00-\u9fff]/);
  });

  it("toneOf / dayActions:只给相反的一项,手工的另给恢复", () => {
    expect(toneOf(day("2026-10-06"), SUNDAY)).toBe("work");
    expect(toneOf(day("2026-10-04"), SUNDAY)).toBe("extra");
    expect(toneOf(day("2026-10-04", { kind: "rest" }), SUNDAY)).toBe("rest");
    expect(dayActions(day("2026-10-06"))).toEqual({ set: "holiday", restore: false });
    expect(dayActions(day("2026-10-11", { kind: "rest" }))).toEqual({ set: "workday", restore: false });
    expect(dayActions(day("2026-10-01", { kind: "holiday", source: "manual" }))).toEqual({ set: "workday", restore: true });
  });
});

describe("monthsOf", () => {
  const input = (over: Partial<Parameters<typeof monthsOf>[0]> = {}) => ({ year: 2026, days: [] as CompanyCalendarDay[], restWeekdays: SUNDAY, labels: t, ...over });

  it("十二个月都在,每月按周一起排行:月初前补空、月末后补空,每行 7 格", () => {
    const months = monthsOf(input());
    expect(months).toHaveLength(12);
    const october = months[9]!;
    expect(october.every((week) => week.length === 7)).toBe(true);
    expect(october[0]!.map((cell) => cell?.dayOfMonth ?? null)).toEqual([null, null, null, 1, 2, 3, 4]);
    expect(october.at(-1)!.map((cell) => cell?.dayOfMonth ?? null)).toEqual([26, 27, 28, 29, 30, 31, null]);
  });

  it("稀疏的 days 由每周休息日补全:周日休息、其余上班,来源 weekly", () => {
    const cells = monthsOf(input()).flat(2).filter((cell) => cell !== null);
    expect(cells).toHaveLength(365);
    const sunday = cells.find((cell) => cell.date === "2026-10-11")!;
    expect(sunday).toMatchObject({ kind: "rest", tone: "rest", source: null });
    expect(sunday.day.source).toBe("weekly");
    expect(cells.find((cell) => cell.date === "2026-10-06")).toMatchObject({ kind: "workday", tone: "work" });
  });

  it("给了的日子压过推出的:周日对调上班是休息日上班;不在本年的日子忽略", () => {
    const days = [day("2026-10-04", { source: "swap" }), day("2025-12-31", { kind: "holiday" })];
    const cells = monthsOf(input({ days })).flat(2).filter((cell) => cell !== null);
    expect(cells.find((cell) => cell.date === "2026-10-04")?.tone).toBe("extra");
    expect(cells.some((cell) => cell.date === "2025-12-31")).toBe(false);
  });

  it("闰年二月 29 天;国家安排按日期对上", () => {
    const cells = monthsOf(input({ year: 2028 })).flat(2).filter((cell) => cell !== null);
    expect(cells).toHaveLength(366);
    expect(cells.some((cell) => cell.date === "2028-02-29")).toBe(true);
    const national = [{ date: "2026-10-02", name: "国庆节", off: true }];
    const october = monthsOf(input({ national })).flat(2).filter((cell) => cell !== null);
    expect(october.find((cell) => cell.date === "2026-10-02")?.national).toBe("off");
  });
});

const off = (date: string, name: string | null, source = "statutory") => day(date, { kind: "holiday", source, name });
const monthsFor = (days: CompanyCalendarDay[], year = 2026, national?: NationalCalendarDay[]) => monthsOf({ year, days, restWeekdays: SUNDAY, national, labels: t });
const cellsFor = (days: CompanyCalendarDay[]) => new Map(monthsFor(days).flat(2).flatMap((cell) => (cell ? [[cell.date, cell] as const] : [])));

describe("monthsOf:放假连成一条", () => {
  // 2026-02-21 是周六、22 是周日(行末)、23 是周一(行首)。
  const spring = ["21", "22", "23", "24"].map((date) => off(`2026-02-${date}`, "春节"));

  it("两端收圆角、换行处断开,单日两头都收", () => {
    const cells = cellsFor([...spring, off("2026-05-01", "劳动节")]);
    expect(["21", "22", "23", "24"].map((date) => cells.get(`2026-02-${date}`)?.band)).toEqual(["start", "end", "start", "end"]);
    expect(cells.get("2026-05-01")?.band).toBe("single");
    expect(cells.get("2026-02-20")?.band).toBeNull();
  });

  it("节日名只写在同名假期的第一天,可占到本周行末", () => {
    const cells = cellsFor(spring);
    expect(cells.get("2026-02-21")?.holidayName).toEqual({ text: "春节", span: 2 });
    for (const date of ["22", "23", "24"]) expect(cells.get(`2026-02-${date}`)?.holidayName).toBeNull();
  });

  it("相连的两段假期底色连着,各自写名字;没有名字的不写", () => {
    const cells = cellsFor([off("2026-10-01", "国庆节"), off("2026-10-02", "公司旅游", "manual"), off("2026-10-07", null, "manual")]);
    expect(cells.get("2026-10-01")).toMatchObject({ band: "start", holidayName: { text: "国庆节", span: 1 } });
    expect(cells.get("2026-10-02")).toMatchObject({ band: "end", holidayName: { text: "公司旅游", span: 1 } });
    expect(cells.get("2026-10-07")?.holidayName).toBeNull();
  });
});

describe("holidaysOf", () => {
  it("连续同名的放假日归成一段(可跨月、含厂休天数),名字不同或中间断开另起一段", () => {
    const list = holidaysOf(
      monthsFor([
        off("2026-01-30", "春节", "spring_closure"),
        off("2026-01-31", "春节", "spring_closure"),
        off("2026-02-01", "春节"),
        off("2026-02-03", "春节"),
        off("2026-02-04", "公司旅游", "manual"),
      ]),
    );
    expect(list.map(({ name, from, to, days, closureDays }) => [name, from, to, days, closureDays])).toEqual([
      ["春节", "2026-01-30", "2026-02-01", 3, 2],
      ["春节", "2026-02-03", "2026-02-03", 1, 0],
      ["公司旅游", "2026-02-04", "2026-02-04", 1, 0],
    ]);
  });

  it("同名假期之间只隔每周休息日时合成一段,天数含中间的休息日;隔着上班日不合", () => {
    const list = holidaysOf(monthsFor([off("2027-08-07", "示例节"), off("2027-08-09", "示例节", "shift"), off("2027-08-11", "示例节")], 2027));
    expect(list.map((item) => [item.from, item.to, item.days])).toEqual([
      ["2027-08-07", "2027-08-09", 3],
      ["2027-08-11", "2027-08-11", 1],
    ]);
  });

  it("同名且 14 天以内的调休上班归到最近的那段假期;超出、不同名、无名的不归", () => {
    const work = (date: string, name: string | null) => day(date, { source: "swap", name });
    const list = holidaysOf(
      monthsFor([
        off("2026-08-21", "示例节"),
        off("2026-08-22", "示例节", "swap"),
        work("2026-08-23", "示例节"),
        off("2026-10-01", "国庆节"),
        work("2026-09-20", "国庆节"),
        work("2026-09-13", "国庆节"),
        work("2026-10-18", "中秋节"),
        work("2026-10-04", null),
      ]),
    );
    expect(list.map((item) => [item.name, item.makeups])).toEqual([
      ["示例节", ["2026-08-23"]],
      ["国庆节", ["2026-09-20"]],
    ]);
    const twice = holidaysOf(monthsFor([off("2026-03-02", "春节"), off("2026-03-13", "春节"), work("2026-03-15", "春节")]));
    expect(twice.map((item) => item.makeups)).toEqual([[], ["2026-03-15"]]);
  });

  it("公司没写节日名时按国家节日名归并", () => {
    const national = [{ date: "2026-10-01", name: "国庆节", off: true }];
    expect(holidaysOf(monthsFor([off("2026-10-01", null)], 2026, national))[0]?.name).toBe("国庆节");
  });

  it("年末与闰年:只算本年的日子,跨年假期各归各年", () => {
    const days = [off("2027-12-31", "元旦"), off("2028-01-01", "元旦"), off("2028-02-28", "春节"), off("2028-02-29", "春节"), off("2028-03-01", "春节")];
    expect(holidaysOf(monthsFor(days, 2027)).map((item) => [item.from, item.to, item.days])).toEqual([["2027-12-31", "2027-12-31", 1]]);
    expect(holidaysOf(monthsFor(days, 2028)).map((item) => [item.from, item.to, item.days])).toEqual([
      ["2028-01-01", "2028-01-01", 1],
      ["2028-02-28", "2028-03-01", 3],
    ]);
  });
});

describe("summaryOf", () => {
  it("工作日含调休上班;休息日不算", () => {
    // 2026 年 365 天、52 个周日。
    expect(summaryOf(monthsFor([]))).toEqual({ work: 313, holiday: 0, extra: 0 });
    const days = [off("2026-10-01", "国庆节"), off("2026-10-04", "国庆节"), day("2026-10-11", { source: "swap" })];
    expect(summaryOf(monthsFor(days))).toEqual({ work: 313, holiday: 2, extra: 1 });
  });
});

describe("yearRange", () => {
  it("缺省今年 ±2;当前年在范围外时并入;可自定", () => {
    expect(yearRange(2026, 2026)).toEqual({ min: 2024, max: 2028 });
    expect(yearRange(2026, 2031)).toEqual({ min: 2024, max: 2031 });
    expect(yearRange(2026, 2020, 2022, 2025)).toEqual({ min: 2020, max: 2025 });
    expect(yearRange(2026, 2026, 2025, 2027)).toEqual({ min: 2025, max: 2027 });
  });
});

describe("companyCalendarMarker", () => {
  const days = [day("2026-10-01", { kind: "holiday" }), day("2026-10-04"), day("2026-10-02", { kind: "rest" })];
  const marker = companyCalendarMarker(days, { restWeekdays: SUNDAY });

  it("放假与调休上班有标记,其余没有", () => {
    expect(marker.markOf("2026-10-01")).toBe("holiday");
    expect(marker.markOf("2026-10-04")).toBe("extra");
    expect(marker.markOf("2026-10-02")).toBeNull();
    expect(marker.markOf("2026-10-06")).toBeNull();
    expect(marker("2026-10-01")).not.toBeNull();
    expect(marker("2026-10-06")).toBeNull();
    const dot = (date: string) => (marker(date) as { props: { className: string } }).props.className;
    expect(dot("2026-10-01")).toContain("--evergreen");
    expect(dot("2026-10-04")).toContain("--status-pending");
  });

  it("kindOf:给了的用给的,没给的按每周休息日推出;没给每周休息日则为 null", () => {
    expect(marker.kindOf("2026-10-01")).toBe("holiday");
    expect(marker.kindOf("2026-10-11")).toBe("rest");
    expect(marker.kindOf("2026-10-06")).toBe("workday");
    const bare = companyCalendarMarker(days);
    expect(bare.kindOf("2026-10-06")).toBeNull();
    expect(bare.markOf("2026-10-04")).toBeNull();
    expect(bare.markOf("2026-10-01")).toBe("holiday");
  });
});
