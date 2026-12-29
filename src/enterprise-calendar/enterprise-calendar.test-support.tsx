/**
 * 公司日历行为测试共用夹具:样例日期、挂载与查询。只给测试用,不进任何导出入口。
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { CompanyCalendarDay, NationalCalendarDay } from "./types";

export const TODAY = "2026-10-06";
/** 单休公司:周日休息。 */
export const REST = [7] as const;

/** 2026-10-01 是周四、10-04 与 10-11 是周日、10-06 是周二。 */
export const DAYS: CompanyCalendarDay[] = [
  { date: "2026-10-01", kind: "holiday", source: "statutory", name: "国庆节" },
  { date: "2026-10-02", kind: "workday", source: "swap" },
  { date: "2026-10-04", kind: "workday", source: "swap", name: "国庆调班" },
  { date: "2026-06-12", kind: "holiday", source: "manual", name: "公司旅游", manual: true, autoKind: "workday", autoSource: "weekly", autoName: null },
  { date: "2026-09-01", kind: "workday", source: "mystery" },
  { date: "2025-12-31", kind: "holiday", source: "statutory", name: "去年的日子" },
];

/** 10-01 一致;10-02 国家放假而公司上班;10-11 国家调休上班而公司休息(周日)。 */
export const NATIONAL: NationalCalendarDay[] = [
  { date: "2026-10-01", name: "国庆节", off: true },
  { date: "2026-10-02", name: "国庆节", off: true },
  { date: "2026-10-11", name: "国庆节", off: false },
];

let view: MountedView | null = null;

/** 每个用例:减少动态(主体直接替换,不走淡入淡出计时器);结束卸载。 */
export function installCalendarHooks(): void {
  beforeEach(() => {
    installReducedMotion(true);
  });
  afterEach(async () => {
    await view?.unmount();
    view = null;
  });
}

export async function mountCalendar(node: ReactNode): Promise<MountedView> {
  view = await mount(node);
  await settle(30);
  return view;
}

export const q = (selector: string): HTMLElement | null => document.body.querySelector<HTMLElement>(selector);
export const qa = (selector: string): HTMLElement[] => Array.from(document.body.querySelectorAll<HTMLElement>(selector));

export function must(element: HTMLElement | null, what: string): HTMLElement {
  if (!element) throw new Error(`missing ${what}`);
  return element;
}

/** 年历里某一天的格子。 */
export const dayCellOf = (date: string): HTMLElement => must(q(`[data-part='calendar-day'][data-date='${date}']`), `day ${date}`);
