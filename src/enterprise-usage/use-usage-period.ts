"use client";

import { useCallback, useMemo } from "react";
import { useAppClock } from "../clock";
import type { PeriodValue } from "../primitives/period-picker-model";
import { useUrlState } from "../url/use-url-state";
import type { UsageRangeQuery } from "./types";
import { clampUsagePeriod, reportDay, usagePeriodRange, usageRangeEnding, usageUrlState, type UsageRangeDays } from "./usage-model";

export interface UsagePeriod {
  /** 当前预设周期(近 N 天),取自地址栏 `?days=`;缺省 30(或宿主给的 `defaultDays`)。选了自定义周期时仍是最近一次的预设。 */
  days: UsageRangeDays;
  /** 选预设周期,同时清掉自定义周期。 */
  setDays: (days: UsageRangeDays) => void;
  /** 自定义周期(月 / 周 / 日期区间),取自地址栏 `?period=`;没选或链接里读不出来为 null。有值时 `range` 以它为准。 */
  period: PeriodValue | null;
  /** 选自定义周期(首日晚于今天的按没选;日期区间末日晚于今天收到今天、超过 366 天收到 366 天);null 回到预设周期。 */
  setPeriod: (period: PeriodValue | null) => void;
  /** 周期对应的查询区间:自定义周期的首末日,否则截至报表时区的今天(取自应用时钟)的近 N 天。 */
  range: UsageRangeQuery;
}

export interface UsagePeriodOptions {
  /**
   * 地址栏没有 `?days=` 时的预设周期(只能是 `"7" | "30" | "90"`,别的值按 `"30"`),缺省 `"30"`。等于它的预设不写地址栏(选回缺省即去掉参数);其他页签不受影响。
   * 按页签固定写死:挂载后再改值不会重读地址栏(页签切换是换一个组件实例,不受影响)。
   */
  defaultDays?: UsageRangeDays;
}

/**
 * 运营数据页的统计周期:地址栏 `?days=7|30|90`(缺省 30 天不写,宿主可用 `defaultDays` 换缺省)或自定义 `?period=`(优先)+ 对应的查询区间。
 * `EnterpriseUsageSurface` 与宿主自渲染的页签(与 `UsagePeriodHeader` 搭配)共用同一份地址栏状态,
 * 所以切页签时周期不丢。
 */
export function useUsagePeriod({ defaultDays }: UsagePeriodOptions = {}): UsagePeriod {
  const [filters, setFilters] = useUrlState(usageUrlState(defaultDays));
  const today = reportDay(useAppClock().now());
  const days = filters.days;
  const period = useMemo(() => clampUsagePeriod(filters.period, today), [filters.period, today]);
  const range = useMemo(() => (period ? usagePeriodRange(period, today) : usageRangeEnding(Number(days), today)), [period, days, today]);
  const setDays = useCallback((next: UsageRangeDays) => setFilters({ days: next, period: null }), [setFilters]);
  const setPeriod = useCallback((next: PeriodValue | null) => setFilters({ period: clampUsagePeriod(next, today) }), [setFilters, today]);
  return { days, setDays, period, setPeriod, range };
}
