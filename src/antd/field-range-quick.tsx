"use client";

/**
 * `FieldRangePicker` 的快捷区间(本月 / 上月 / 近 12 个月 …):按 `DatePresetId` 声明,区间由 `useAppClock()`
 * (Asia/Shanghai)算,文案取 `DATE_RANGE_LABEL_CATALOG` 的预设文案(与表头区间筛选同一份)。
 *
 *   panel  —— antd RangePicker 的 `presets` 侧栏(宿主自己的 `presets` 排在后面);
 *   inline —— 选择器后面同一行一排小按钮(手机宽度折行),与当前值相同的那个标为按下,
 *             点击经正常的 `onChange([Dayjs, Dayjs], [文本, 文本])` 写值,Form / URL 绑定照常工作。
 *
 * 不给 `quickRanges` 时与原来的 `FieldRangePicker` 完全一致。
 */

import type { DatePickerProps, GetProps, DatePicker } from "antd";
import type { Dayjs } from "dayjs";
import { createElement, useState, type ComponentType } from "react";

import type { ControlSize } from "../control-size";
import { DatePresetButtons, datePresetDayjs, rangePickerPresetsOf, useDatePresetItems, type DatePresetItem, type DatePresetLabels } from "../date-presets";
import type { DatePresetId } from "../format-date";
import { mergeLabels, type UiLocale } from "../label-locale";
import { DATE_RANGE_LABEL_CATALOG } from "../table/table-labels";
import { useDefaultLabels } from "../use-default-labels";

type RangePickerProps = GetProps<typeof DatePicker.RangePicker>;
type PickerLocale = NonNullable<DatePickerProps["locale"]>;
type RangeValue = RangePickerProps["value"];
type RangeChange = NonNullable<RangePickerProps["onChange"]>;

/** 区间值的日格式(antd 缺省 `format`)。 */
const DAY_FORMAT = "YYYY-MM-DD";

/** `FieldRangePicker` 在 antd RangePicker 之外多出的属性。 */
export interface FieldRangeQuickProps {
  /**
   * 快捷区间(顺序即显示顺序;没有文案的跳过)。缺省不显示,外观同旧版。推荐 `FILTER_DATE_RANGE_PRESETS`。
   * 两端超出 `minDate` / `maxDate` 或被 `disabledDate` 禁用的预设不显示;选择器 `disabled` 时行内按钮一并禁用;
   * `showTime` 时结束端取当天 23:59:59。
   */
  quickRanges?: readonly DatePresetId[];
  /** `panel`(缺省)= 面板左侧的预设栏;`inline` = 选择器后面的一排按钮。 */
  quickRangesPlacement?: "panel" | "inline";
  /** 覆盖预设文案(逐键;`""` 隐藏该预设)与按钮组读屏名(`quickRanges`,缺省「快捷区间」)。 */
  labels?: { presets?: DatePresetLabels; quickRanges?: string };
  /**
   * 预设文案的语言(`zh-CN` / `en`),缺省跟随 `UiLocaleProvider`;也可照旧传 antd 的面板语言对象,
   * 此时面板用它,预设文案按它的语言取。
   */
  locale?: UiLocale | PickerLocale;
}

/** 由 Field 接线后的区间选择器的 props(antd RangePicker + `testId`)。 */
type WiredRangeProps = Omit<RangePickerProps, "locale" | "size"> & { locale?: PickerLocale; testId?: string; size?: ControlSize };
/** `fieldControl(DatePicker.RangePicker, …)` 的结果。 */
export type WiredRangePicker = ComponentType<WiredRangeProps>;

export type FieldRangePickerProps = Omit<WiredRangeProps, "locale"> & FieldRangeQuickProps;

/** 字符串 = 文案语言;对象 = antd 面板语言(文案语言取它的 `lang.locale`,如 `en_US`)。 */
function splitLocale(locale: FieldRangeQuickProps["locale"]): { picker?: PickerLocale; ui?: string } {
  if (typeof locale === "string") return { ui: locale };
  return locale ? { picker: locale, ui: locale.lang.locale } : {};
}

/** 预设文案(宿主逐键覆盖缺省)与按钮组读屏名。 */
function useQuickRangeCopy(labels: FieldRangeQuickProps["labels"], locale?: string) {
  const defaults = useDefaultLabels(DATE_RANGE_LABEL_CATALOG, undefined, locale);
  return { presets: mergeLabels(defaults.presets ?? {}, labels?.presets), group: labels?.quickRanges ?? defaults.quickRanges };
}

/** 两端都在 `minDate` / `maxDate` 内、且不被 `disabledDate` 禁用的预设才显示。 */
function presetFits(item: DatePresetItem, props: WiredRangeProps): boolean {
  const [from, to] = datePresetDayjs(item);
  if (props.minDate && from.isBefore(props.minDate, "day")) return false;
  if (props.maxDate && to.isAfter(props.maxDate, "day")) return false;
  const disabledDate = props.disabledDate;
  return !disabledDate || (!disabledDate(from, { type: "date" }) && !disabledDate(to, { type: "date", from }));
}

/** 任一端禁用即整组禁用。 */
function isDisabled(disabled: RangePickerProps["disabled"]): boolean {
  return Array.isArray(disabled) ? disabled.some(Boolean) : Boolean(disabled);
}

/** 宿主 `format` 的第一种字符串格式;函数 / 对象形式时退回 `YYYY-MM-DD`。 */
function dayFormatOf(format: RangePickerProps["format"]): string {
  const first: unknown = Array.isArray(format) ? format[0] : format;
  return typeof first === "string" ? first : DAY_FORMAT;
}

/** 受控(宿主 / Form 给了 `value`)照用;非受控时自己记值,点快捷按钮后选择器才显示新区间。 */
function useRangeValue(props: WiredRangeProps): [RangeValue, RangeChange] {
  const controlled = "value" in props;
  const [own, setOwn] = useState<RangeValue>(props.defaultValue ?? null);
  const change: RangeChange = (dates, strings) => {
    if (!controlled) setOwn(dates);
    props.onChange?.(dates, strings);
  };
  return [controlled ? props.value : own, change];
}

function dayOf(value: Dayjs | null | undefined): string {
  return value ? value.format(DAY_FORMAT) : "";
}

interface InlineProps {
  Picker: WiredRangePicker;
  props: WiredRangeProps;
  items: readonly DatePresetItem[];
  group?: string;
}

/** 宿主没给 `testId` 时按钮的缺省锚点前缀。 */
const DEFAULT_QUICK_TEST_ID = "range-quick";

function InlineQuickRanges({ Picker, props, items, group }: InlineProps) {
  const [value, change] = useRangeValue(props);
  const pick = (item: DatePresetItem) => {
    const range = datePresetDayjs(item, Boolean(props.showTime));
    const format = dayFormatOf(props.format);
    change(range, [range[0].format(format), range[1].format(format)]);
  };
  return (
    <div className="flex flex-wrap items-center gap-1" data-part="range-quick">
      {createElement(Picker, { ...props, value, onChange: change })}
      <div className="flex flex-wrap gap-1" role="group" aria-label={group}>
        <DatePresetButtons
          items={items}
          from={dayOf(value?.[0])}
          to={dayOf(value?.[1])}
          testId={props.testId ?? DEFAULT_QUICK_TEST_ID}
          disabled={isDisabled(props.disabled)}
          onPick={pick}
        />
      </div>
    </div>
  );
}

/**
 * 在 Field 接线后的区间选择器外面加快捷区间(`FieldRangePicker` 与 `FieldDatePicker.RangePicker` 同一处,见 `wrapComponent`);
 * 按钮 testId 为 `${testId}-preset-<id>`(没给 testId 时前缀 `range-quick`)。
 */
export function withQuickRanges(Picker: WiredRangePicker): ComponentType<FieldRangePickerProps> {
  function FieldRangePicker({ quickRanges, quickRangesPlacement = "panel", labels, locale, ...rest }: FieldRangePickerProps) {
    const { picker, ui } = splitLocale(locale);
    const copy = useQuickRangeCopy(labels, ui);
    const props: WiredRangeProps = picker ? { ...rest, locale: picker } : rest;
    const items = useDatePresetItems(quickRanges, copy.presets).filter((item) => presetFits(item, props));
    if (items.length === 0) return createElement(Picker, props);
    if (quickRangesPlacement === "inline") return <InlineQuickRanges Picker={Picker} props={props} items={items} group={copy.group} />;
    const presets = rangePickerPresetsOf(items, Boolean(props.showTime));
    return createElement(Picker, { ...props, presets: [...presets, ...(props.presets ?? [])] });
  }
  FieldRangePicker.displayName = Picker.displayName;
  return FieldRangePicker;
}
