import { describe, expect, it } from "vitest";

import { ENTERPRISE_CALENDAR_LABEL_CATALOG as CATALOG } from "./calendar-labels";
import { ENTERPRISE_CALENDAR_LABEL_CATALOG as FROM_LABELS_ENTRY } from "./labels";

/** 用户风险:状态与来源词汇与宿主约定不一致、周序错位、英文星期缩写重复。 */
describe("公司日历文案", () => {
  const zh = CATALOG["zh-CN"];
  const en = CATALOG.en;

  it("轻入口 `./labels` 与组件入口是同一份目录", () => {
    expect(FROM_LABELS_ENTRY).toBe(CATALOG);
  });

  it("状态与来源的用词", () => {
    expect(zh.kinds).toEqual({ workday: "上班", rest: "休息", holiday: "放假" });
    expect(zh.restWork).toBe("调休上班");
    expect(zh.sources).toEqual({
      statutory: "法定",
      spring_closure: "厂休",
      shift: "补休",
      swap: "调休",
      national: "国家",
      makeup: "调休",
      imported: "原有",
      manual: "手工",
    });
    expect(Object.keys(en.sources)).toEqual(Object.keys(zh.sources));
  });

  it("每周休息日(weekly)是底色,不登记来源", () => {
    expect(zh.sources).not.toHaveProperty("weekly");
  });

  it("周一起:星期头与全称各 7 个,英文全称各不相同", () => {
    expect(zh.weekdays).toHaveLength(7);
    expect(zh.weekdayNames).toHaveLength(7);
    expect(zh.weekdayNames[0]).toBe("星期一");
    expect(zh.weekdayNames[6]).toBe("星期日");
    expect(new Set(en.weekdayNames).size).toBe(7);
    expect(en.weekdayNames[0]).toBe("Monday");
  });

  it("放假安排与全年天数", () => {
    expect(zh.holidayList.range(2, 14, 2, 23)).toBe("2 月 14 日 – 23 日");
    expect(zh.holidayList.range(9, 30, 10, 7)).toBe("9 月 30 日 – 10 月 7 日");
    expect(zh.holidayList.closure(5, 10)).toBe("含厂休 5 天");
    expect(zh.holidayList.closure(2, 2)).toBe("厂休");
    expect(zh.holidayList.makeup("6 月 21 日")).toBe("6 月 21 日 调休上班");
    expect(zh.summary(280, 30, 2)).toBe("工作日 280 天 · 放假 30 天 · 调休上班 2 天");
    expect(en.holidayList.range(9, 30, 10, 7)).toBe("Sep 30 – Oct 7");
    expect(en.holidayList.days(1)).toBe("1 day");
  });

  it("带参数的文案", () => {
    expect(zh.dateLabel(10, 1, "星期四")).toBe("10 月 1 日 星期四");
    expect(en.dateLabel(10, 1, "Thursday")).toBe("Thursday, Oct 1");
    expect(zh.monthTitle(3)).toBe("3 月");
    expect(en.monthTitle(3)).toBe("Mar");
    expect(zh.yearOption(2026)).toBe("2026 年");
    expect(zh.sourceLine("法定")).toBe("来源：法定");
    expect(zh.editor.auto("上班")).toBe("自动：上班");
  });
});
