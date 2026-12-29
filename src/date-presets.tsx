"use client";

/**
 * 日期区间预设(今天 / 本月 / 近 12 个月 …)的共用部分:表头区间筛选(`dateRangeColumn`,`./table`)与
 * `FieldRangePicker` 的快捷区间(`./antd`)用同一套 id → 区间 → 文案 → 按钮 / antd `presets`。
 * 不依赖 antd(只用 dayjs 与库的 Button),也不进主入口。
 */

import dayjs, { type Dayjs } from "dayjs";

import { useAppClock } from "./clock";
import type { AppClock } from "./clock-core";
import { datePresetRange, type DatePresetId } from "./format-date";
import { Button } from "./primitives/button";

/** 常用预设组合;宿主按需传 `presets: DEFAULT_DATE_RANGE_PRESETS`。 */
export const DEFAULT_DATE_RANGE_PRESETS: readonly DatePresetId[] = [
  "today",
  "last7Days",
  "thisWeek",
  "thisMonth",
  "lastMonth",
  "thisQuarter",
  "thisYear",
];

/** 业务期间筛选(台账、运杂费等按月 / 季 / 年对账的列表)推荐的预设组合。 */
export const FILTER_DATE_RANGE_PRESETS: readonly DatePresetId[] = [
  "thisMonth",
  "lastMonth",
  "thisQuarter",
  "thisYear",
  "lastYear",
  "last12Months",
];

/** 预设文案;缺文案(或为空串)的预设不显示。 */
export type DatePresetLabels = Partial<Record<DatePresetId, string>>;

/** 一个可显示的预设:id、文案、闭区间(`YYYY-MM-DD`)。 */
export interface DatePresetItem {
  id: DatePresetId;
  label: string;
  from: string;
  to: string;
}

/** 预设 id → 带文案和区间的条目(顺序即显示顺序);没有文案的预设跳过。 */
export function datePresetItems(
  ids: readonly DatePresetId[] | undefined,
  labels: DatePresetLabels | undefined,
  clock: AppClock,
): DatePresetItem[] {
  return (ids ?? []).flatMap((id) => {
    const label = labels?.[id];
    return label ? [{ id, label, ...datePresetRange(id, clock) }] : [];
  });
}

/** 组件内取预设条目:显式 `clock` 优先,缺省读 `useAppClock()`(Asia/Shanghai)。 */
export function useDatePresetItems(
  ids: readonly DatePresetId[] | undefined,
  labels: DatePresetLabels | undefined,
  clock?: AppClock,
): DatePresetItem[] {
  const contextClock = useAppClock();
  return datePresetItems(ids, labels, clock ?? contextClock);
}

/** antd RangePicker `presets` 的一项。 */
export interface RangePickerPreset {
  label: string;
  value: [Dayjs, Dayjs];
}

/**
 * 预设条目 → 一对 dayjs。dayjs 把裸 `YYYY-MM-DD` 读成本地日历日,与面板显示一致;
 * `endOfDay`(带时间的区间)时结束端取当天 23:59:59.999,不漏最后一天。
 */
export function datePresetDayjs(item: DatePresetItem, endOfDay = false): [Dayjs, Dayjs] {
  const end = dayjs(item.to);
  return [dayjs(item.from), endOfDay ? end.endOf("day") : end];
}

/** 预设条目 → antd RangePicker `presets`。 */
export function rangePickerPresetsOf(items: readonly DatePresetItem[], endOfDay = false): RangePickerPreset[] {
  return items.map((item) => ({ label: item.label, value: datePresetDayjs(item, endOfDay) }));
}

interface DatePresetButtonsProps {
  items: readonly DatePresetItem[];
  /** 已生效区间;与之相同的第一个预设标为按下(年末「本年」与「近 12 个月」区间相同,只标前者)。 */
  from: string;
  to: string;
  /** 按钮 testId 为 `${testId}-preset-<id>`。 */
  testId: string;
  /** 整组禁用(选择器禁用时)。 */
  disabled?: boolean;
  onPick: (item: DatePresetItem) => void;
}

/** 一组小号描边的预设按钮(不含外层布局,由调用方决定折行 / 横排)。 */
export function DatePresetButtons({ items, from, to, testId, disabled, onPick }: DatePresetButtonsProps) {
  const activeId = items.find((item) => item.from === from && item.to === to)?.id;
  return items.map((item) => {
    const active = item.id === activeId;
    return (
      <Button
        key={item.id}
        type="button"
        size="xs"
        variant="outline"
        testId={`${testId}-preset-${item.id}`}
        disabled={disabled}
        aria-pressed={active}
        data-active={active ? "true" : "false"}
        onClick={() => onPick(item)}
      >
        {item.label}
      </Button>
    );
  });
}
