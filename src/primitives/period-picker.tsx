"use client";

import { ConfigProvider, DatePicker } from "antd";
import enUS from "antd/locale/en_US";
import dayjs, { type Dayjs } from "dayjs";
import { useContext, useMemo, useState } from "react";

import { useAppClock } from "../clock";
import { useStandardControlSize, type ControlSize, type StandardControlSize } from "../control-size";
import { ANTD_CONTROL_SIZE } from "../control-size-tokens";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { useContentSizedControls } from "./content-sized";
import { isoWeekOf, isoWeekRange } from "./iso-week";
import { PERIOD_PICKER_LABEL_CATALOG } from "./period-picker-labels";
import { DEFAULT_PERIOD_GRANULARITIES, periodOf, periodStartsAfter, switchPeriodGranularity, type PeriodGranularity, type PeriodValue } from "./period-picker-model";
import { controlContentWidth } from "./content-width";
import { SegmentedToggle } from "./segmented-toggle";
import { partId } from "./test-id";
import { usePopupEscape } from "./use-popup-escape";
import { isoPickerLocale } from "./iso-picker-locale";

export interface PeriodPickerLabels {
  /** 粒度切换的读屏名(「统计周期」)。 */
  label: string;
  year: string;
  quarter: string;
  month: string;
  week: string;
  range: string;
  /** 周的输入框文字,如 ("2026-W42","2026-10-12","2026-10-18") → 「2026 第42周 · 10/12–10/18」。 */
  formatWeek(isoWeek: string, start: string, end: string): string;
}

export interface PeriodPickerProps {
  /** `{ granularity, from, to }`(闭区间 ISO 日期);`null` = 未选。URL 里用 `formatPeriodToken` / `parsePeriodToken`。 */
  value: PeriodValue | null;
  onChange(value: PeriodValue | null): void;
  /** 可选粒度(顺序即切换的顺序),缺省年 / 季 / 月 / 周;只有一个时不显示切换。 */
  granularities?: readonly PeriodGranularity[];
  /** 缺省跟随 `ControlSizeProvider`(FilterBar 里是 sm),再缺省 md。 */
  size?: ControlSize;
  /** 可清空(回传 `null`);缺省 false。 */
  allowClear?: boolean;
  /** 可选上限 `YYYY-MM-DD`:首日晚于它的期间不可选(当月 / 当周没过完照样可选)。 */
  max?: string;
  /** 「今天」`YYYY-MM-DD`,换粒度时以它为锚点;缺省取应用时钟的今天。统计日历日与应用时钟不在同一时区的页面(如运营数据按报表时区)传入。 */
  today?: string;
  /** 额外的不可选日期(按 antd 面板的日期格判断)。 */
  disabledDate?: (date: Dayjs) => boolean;
  disabled?: boolean;
  /** 日期框的读屏名(如「入职期间」);区间档落在两个日期框所在的组上。粒度切换的读屏名是 `labels.label`。 */
  "aria-label"?: string;
  /** 年 / 季 / 月 / 周日期框的占位文字;缺省用 antd 面板语言的占位(区间档始终用 antd 缺省)。 */
  placeholder?: string;
  /** 缺省取 `PERIOD_PICKER_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<PeriodPickerLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文(面板语言仍跟 antd ConfigProvider)。 */
  locale?: UiLocale;
  className?: string;
  /** 根节点;粒度切换 `${testId}-granularity`。 */
  testId?: string;
}

type SingleGranularity = Exclude<PeriodGranularity, "range">;

const DAY = "YYYY-MM-DD";

interface PickerProps {
  value: PeriodValue | null;
  onChange(value: PeriodValue | null): void;
  size: StandardControlSize;
  allowClear: boolean;
  disabled?: boolean;
  disabledDate?: (date: Dayjs) => boolean;
  "aria-label"?: string;
}

/** 上限与宿主的不可选日期合成一个判断;都没有时不挂。 */
function disabledFor(granularity: PeriodGranularity, max: string | undefined, extra: ((date: Dayjs) => boolean) | undefined) {
  if (!max && !extra) return undefined;
  return (date: Dayjs) => Boolean((max && periodStartsAfter(granularity, date.format(DAY), max)) || extra?.(date));
}

function weekText(labels: PeriodPickerLabels, day: string): string {
  const week = isoWeekOf(day);
  const { start, end } = isoWeekRange(week);
  return labels.formatWeek(week, start, end);
}

/** 两位周号、跨月的最宽周(`formatWeek` 的三个参数):周框按它与占位定宽,选值前后、第 1 周与第 52 周之间都不改宽度。 */
export const WIDEST_WEEK = ["2026-W52", "2026-12-21", "2026-12-27"] as const;

// rc-picker 的输入框格式(语言包没给 `fieldXxxFormat` 时的缺省)。
const FIELD_FORMAT = { year: ["fieldYearFormat", "YYYY"], quarter: ["fieldQuarterFormat", "YYYY-[Q]Q"], month: ["fieldMonthFormat", "YYYY-MM"] } as const;

/**
 * 日期框按内容定宽(见 `content-width`):最宽样本(两位月份、第 4 季度、两位周号跨月的周)与占位(宿主给的,或 antd 语言包的
 * 「请选择季度」)取宽者 —— 选值前后、换期间都不改宽度,筛选行不重排。
 */
function singleFieldWidth(granularity: SingleGranularity, labels: PeriodPickerLabels, locale: { lang: object } | undefined, placeholder: string | undefined, size: StandardControlSize): string {
  // 没有 ConfigProvider 语言时 antd 用英文语言包(「Select quarter」)。
  const lang: Readonly<Record<string, unknown>> = { ...(locale ?? enUS.DatePicker)?.lang };
  const fallback = lang[`${granularity}Placeholder`];
  const texts = [placeholder ?? (typeof fallback === "string" ? fallback : "")];
  if (granularity === "week") texts.push(labels.formatWeek(...WIDEST_WEEK));
  else {
    const [key, format] = FIELD_FORMAT[granularity];
    const own = lang[key];
    texts.push(dayjs("2026-12-28").format(typeof own === "string" ? own : format));
  }
  return controlContentWidth(texts, size);
}

/** 年 / 季 / 月 / 周:antd DatePicker 对应的 picker;周的面板换成周一起的 ISO 副本,文字由 `formatWeek` 给。 */
function SinglePicker({ granularity, labels, value, onChange, size, allowClear, disabled, disabledDate, placeholder, ...aria }: PickerProps & { granularity: SingleGranularity; labels: PeriodPickerLabels; placeholder?: string }) {
  const contextLocale = useContext(ConfigProvider.ConfigContext).locale?.DatePicker;
  const weekLocale = useMemo(() => isoPickerLocale(contextLocale), [contextLocale]);
  const opener = usePopupEscape({});
  const week = granularity === "week";
  // 周的文字(「2026 年第 3 周 · 07-13 ~ 07-19」)比 antd 缺省宽度长,任何位置都按最宽样本定宽;年 / 季 / 月只在按内容定宽的控件区里定宽。
  const contentSized = useContentSizedControls() || week;
  const current = value?.granularity === granularity ? dayjs(value.from) : null;
  return (
    <DatePicker
      {...opener}
      picker={granularity}
      locale={week ? weekLocale : undefined}
      size={ANTD_CONTROL_SIZE[size]}
      allowClear={allowClear}
      value={current}
      format={week ? (date: Dayjs) => weekText(labels, date.format(DAY)) : undefined}
      placeholder={placeholder}
      aria-label={aria["aria-label"]}
      disabled={disabled}
      disabledDate={disabledDate}
      onChange={(date: Dayjs | null) => onChange(date ? periodOf(granularity, date.format(DAY)) : null)}
      style={contentSized ? { width: singleFieldWidth(granularity, labels, contextLocale, placeholder, size), maxWidth: "100%" } : undefined}
    />
  );
}

/** 日期区间:antd RangePicker,两端都有才回传。 */
function RangePicker({ value, onChange, size, allowClear, disabled, disabledDate, ...aria }: PickerProps) {
  const opener = usePopupEscape({});
  const current: [Dayjs, Dayjs] | null = value?.granularity === "range" ? [dayjs(value.from), dayjs(value.to)] : null;
  return (
    <DatePicker.RangePicker
      {...opener}
      size={ANTD_CONTROL_SIZE[size]}
      allowClear={allowClear}
      value={current}
      aria-label={aria["aria-label"]}
      disabled={disabled}
      disabledDate={disabledDate}
      onChange={(dates) => {
        const [from, to] = dates ?? [];
        onChange(from && to ? { granularity: "range", from: from.format(DAY), to: to.format(DAY) } : null);
      }}
    />
  );
}

/**
 * 当前粒度:有值看值;没值(未选 / 已清空)停在最后一次的粒度 —— 最后一次点的切换,或最后一个值的粒度。
 * 外部给的值(URL 里的 `2026-10`)被清空(× 或筛选胶囊)后仍是月,不跳回第一档。
 */
function useGranularity(value: PeriodValue | null, granularities: readonly PeriodGranularity[]) {
  const [pending, setPending] = useState<PeriodGranularity>(value?.granularity ?? granularities[0] ?? "month");
  if (value && value.granularity !== pending) setPending(value.granularity);
  return [value?.granularity ?? pending, setPending] as const;
}

/** 换粒度时的锚点上限:今天(应用时钟的时区),有 `max` 且更早时取 `max`。 */
function latestDay(today: string, max: string | undefined): string {
  return max && max < today ? max : today;
}

/**
 * 期间选择:一个控件选年 / 季 / 月 / 周 / 日期区间(`granularities` 配置)。多于一个粒度时前面是分段切换,
 * 后面是对应模式的 antd DatePicker(区间是 RangePicker)。换粒度沿用当前期间里最近的一天(2026 年 → 当月),
 * 值始终是闭区间日期,后端不用分粒度解析。筛选行里随 FilterBar 变 sm。从 `@easy-enterprise/ui/antd` 导入。
 */
export function PeriodPicker(props: PeriodPickerProps) {
  const { value, onChange, granularities = DEFAULT_PERIOD_GRANULARITIES, allowClear = false, max, today, disabled, testId } = props;
  const labels = useDefaultLabels(PERIOD_PICKER_LABEL_CATALOG, props.labels, props.locale);
  const size = useStandardControlSize(props.size);
  const clock = useAppClock();
  const [granularity, setPending] = useGranularity(value, granularities);
  const select = (next: PeriodGranularity) => {
    setPending(next);
    if (value) onChange(switchPeriodGranularity(value, next, latestDay(today ?? clock.today(), max), max));
  };
  const picker: PickerProps = { value, onChange, size, allowClear, disabled, disabledDate: disabledFor(granularity, max, props.disabledDate), "aria-label": props["aria-label"] };
  return (
    <span className={["inline-flex max-w-full flex-wrap items-center gap-2", props.className].filter(Boolean).join(" ")} data-part="period-picker" data-granularity={granularity} data-test-id={testId}>
      {granularities.length > 1 ? (
        <SegmentedToggle
          aria-label={labels.label}
          size={size}
          value={granularity}
          options={granularities.map((key) => ({ value: key, label: labels[key] }))}
          onChange={select}
          disabled={disabled}
          testId={partId(testId, "granularity")}
        />
      ) : null}
      {granularity === "range" ? <RangePicker {...picker} /> : <SinglePicker {...picker} granularity={granularity} labels={labels} placeholder={props.placeholder} />}
    </span>
  );
}
