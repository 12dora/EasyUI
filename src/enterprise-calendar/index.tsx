"use client";

/**
 * 公司日历(每天上班 / 休息 / 放假,含来源与说明)的通用界面,EasyAuth(可编辑)与各应用(只读)渲染同一份。
 * 库内不取数、不带权限:数据与回调都经 props,宿主决定能不能点、点了做什么。
 */

export type {
  CalendarCellTone,
  CalendarDayKind,
  CalendarDaySource,
  CalendarI18nProps,
  CalendarNationalNote,
  CompanyCalendarDay,
  CompanyCalendarDayEditorProps,
  CompanyCalendarSurfaceProps,
  CompanyCalendarYearProps,
  EnterpriseCalendarLabels,
  NationalCalendarDay,
} from "./types";
export { ENTERPRISE_CALENDAR_LABEL_CATALOG } from "./calendar-labels";
export { CompanyCalendarYear } from "./calendar-year";
export { CompanyCalendarDayEditor, CALENDAR_NOTE_MAX } from "./calendar-day-editor";
export { CompanyCalendarSurface } from "./calendar-surface";
export { companyCalendarMarker, type CompanyCalendarMark, type CompanyCalendarMarker, type CompanyCalendarMarkerOptions } from "./calendar-marker";
