import type { ReactNode } from "react";
import type { UiLocale } from "../label-locale";

/**
 * 公司日历(每天上班 / 休息 / 放假,含来源与说明)的通用载荷。
 * 日期一律是纯 `YYYY-MM-DD` 字符串,库内按日历日计算,不经本地时区解析。
 */

/** 一天的状态:上班 / 休息(每周休息日等)/ 放假(法定、厂休、手工放假等)。 */
export type CalendarDayKind = "workday" | "rest" | "holiday";

/** 一天状态的来源;未知字符串照常渲染,只是不写来源。 */
export type CalendarDaySource = "weekly" | "statutory" | "spring_closure" | "shift" | "swap" | "national" | "makeup" | "imported" | "manual";

/** 公司日历里的一天;`days` 可以只给与每周休息日不同的日子(稀疏)。 */
export interface CompanyCalendarDay {
  /** `YYYY-MM-DD`。 */
  date: string;
  kind: CalendarDayKind;
  /** 来源(取值见 `CalendarDaySource`,后端多出的字符串也照常渲染);缺省 / `weekly` / 未登记的都不写来源。 */
  source?: string | null;
  /** 节日名或手工说明。 */
  name?: string | null;
  /** 手工指定过(可恢复自动);`source === "manual"` 同样算手工。 */
  manual?: boolean;
  /** 手工指定前的自动结果,编辑浮层「恢复自动」时提示用。 */
  autoKind?: CalendarDayKind | null;
  autoSource?: string | null;
  autoName?: string | null;
}

/** 国家当天的安排,用来提示「与公司不同」。 */
export interface NationalCalendarDay {
  date: string;
  name: string;
  /** 国家放假为 `true`;国家调休上班为 `false`。 */
  off: boolean;
}

/** 国家安排与公司不同:国家放假而公司上班(`off`)/ 国家调休上班而公司休息(`work`)。 */
export type CalendarNationalNote = "off" | "work";

/** 格子的四种样子:上班、每周休息日(淡)、放假(绿)、休息日上班(琥珀)。 */
export type CalendarCellTone = "work" | "rest" | "holiday" | "extra";

/** 公司日历文案(含默认值的双语目录见 `ENTERPRISE_CALENDAR_LABEL_CATALOG`)。 */
export interface EnterpriseCalendarLabels {
  title: string;
  yearLabel: string;
  yearOption: (year: number) => string;
  prevYear: string;
  nextYear: string;
  loading: string;
  loadFailed: string;
  retry: string;
  empty: string;
  /** 周一起:格子上方的星期头与各天的星期全称(读屏 / 悬停用)。 */
  weekdays: readonly string[];
  weekdayNames: readonly string[];
  monthTitle: (month: number) => string;
  dateLabel: (month: number, day: number, weekday: string) => string;
  /** 读屏名里各段之间的分隔。 */
  separator: string;
  today: string;
  kinds: { workday: string; rest: string; holiday: string };
  /** 休息日上班(如单休公司的周日)的完整状态。 */
  restWork: string;
  legend: string;
  /** 0.114.0 起图例不再列来源,界面不用;保留给已经覆盖它的宿主。 */
  sourceLegend: string;
  /** 格子右上角的角标:放假、调休上班。 */
  marks: { holiday: string; extra: string };
  /** 年份切换旁的全年天数。 */
  summary: (work: number, holiday: number, extra: number) => string;
  /** 「放假安排」清单;日期一律传月、日。 */
  holidayList: {
    title: string;
    date: (month: number, day: number) => string;
    range: (fromMonth: number, fromDay: number, toMonth: number, toDay: number) => string;
    days: (count: number) => string;
    /** 假期里含厂休时的说明:`closure` 是厂休天数,`total` 是这段假期的天数。 */
    closure: (closure: number, total: number) => string;
    /** 归在这段假期名下的调休上班日,`dates` 是 `date` 排好、用 `dateSeparator` 连起来的文字。 */
    makeup: (dates: string) => string;
    dateSeparator: string;
  };
  /** 来源文字;键为来源值,缺的来源不写来源。 */
  sources: Readonly<Record<string, string>>;
  sourceLine: (source: string) => string;
  nationalOff: string;
  nationalWork: string;
  editor: {
    setRest: string;
    setWork: string;
    restore: string;
    note: string;
    notePlaceholder: string;
    auto: (state: string) => string;
    close: string;
  };
}

/** 文案与语言:所有部件通用。 */
export interface CalendarI18nProps {
  /** 逐键覆盖默认文案。 */
  labels?: Partial<EnterpriseCalendarLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
}

export interface CompanyCalendarYearProps extends CalendarI18nProps {
  year: number;
  /** 可以是稀疏的:缺的日期按 `restWeekdays` 推出(来源 `weekly`);不在 `year` 内的日期忽略。 */
  days: readonly CompanyCalendarDay[];
  /** 每周休息日,ISO 星期 1 = 周一 … 7 = 周日。 */
  restWeekdays: readonly number[];
  /** 国家安排;与公司当天不同的日子给出提示。 */
  national?: readonly NationalCalendarDay[];
  /** 今天(`YYYY-MM-DD`),画一圈标出;不给不标。 */
  today?: string;
  /** 点一天(只读宿主不传 `onDayClick` 与 `renderDayPopover`:格子不是按钮)。 */
  onDayClick?: (day: CompanyCalendarDay) => void;
  /** 点一天弹出的浮层内容(库提供锚定浮层,点外面 / Esc 收起);`close` 由宿主在保存后调用。 */
  renderDayPopover?: (day: CompanyCalendarDay, close: () => void) => ReactNode;
  testId?: string;
}

export interface CompanyCalendarDayEditorProps extends CalendarI18nProps {
  day: CompanyCalendarDay;
  /** 保存中:按钮转圈、不可再点。 */
  busy?: boolean;
  /** 设为与现状相反的一种:现在上班给 `holiday`,现在休息 / 放假给 `workday`;`note` 已去首尾空白,空为 `null`。 */
  onSet: (date: string, kind: CalendarDayKind, note: string | null) => void;
  /** 恢复自动,只在手工指定过的日子出现。 */
  onRestore: (date: string) => void;
  /** 每周休息日;给了才能写明「调休上班」。 */
  restWeekdays?: readonly number[];
  /** 国家当天的安排(与公司不同时才显示)。 */
  national?: NationalCalendarDay | null;
  testId?: string;
}

export interface CompanyCalendarSurfaceProps
  extends CalendarI18nProps,
    Pick<CompanyCalendarYearProps, "days" | "restWeekdays" | "national" | "today" | "onDayClick" | "renderDayPopover"> {
  /** 受控年份。 */
  year: number;
  onYearChange: (year: number) => void;
  /** 年份范围,缺省今年 ±2;当前 `year` 在范围外时自动并入。 */
  minYear?: number;
  maxYear?: number;
  title?: string;
  subtitle?: ReactNode;
  /** 页头页签行(与其他企业面一致)。 */
  headerTabs?: ReactNode;
  /** 页头下的提示位:国家安排取到情况、取数问题等。 */
  status?: ReactNode;
  /** 页头右侧操作:如「立即获取」「重新生成」或「在 EasyAuth 维护」链接。 */
  actions?: ReactNode;
  loading?: boolean;
  /** 加载失败;给字符串时作为提示文字。 */
  error?: boolean | string;
  onRetry?: () => void;
  testId?: string;
}
