"use client";

import type { ReactNode } from "react";
import { useAppClock } from "../clock";
import { resolveUiLocale, type UiLocale } from "../label-locale";
import { DataAsOf } from "../primitives/data-as-of";
import { FilterBar } from "../primitives/filter-bar";
import { PageHeader } from "../primitives/page-header";
import { PeriodPicker } from "../primitives/period-picker";
import type { PeriodValue } from "../primitives/period-picker-model";
import { SegmentedToggle } from "../primitives/segmented-toggle";
import { useCompactLayoutState } from "../primitives/use-compact-layout";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import type { EnterpriseUsageLabels } from "./types";
import { USAGE_PERIOD_GRANULARITIES, USAGE_RANGE_OPTIONS, reportDay, usageRangeEnding, type UsageRangeDays } from "./usage-model";
import { ENTERPRISE_USAGE_LABEL_CATALOG } from "./usage-labels";

/** 周期条里「自定义」一项的值(预设项的值是天数字符串,不会相撞)。 */
const CUSTOM = "custom";

export interface UsagePeriodHeaderProps {
  title: string;
  /** 页头下方的页签行(使用情况 / 人员参与 / …),由宿主渲染。 */
  headerTabs?: ReactNode;
  /** 数据时间(ISO 字符串);尚无数据时传 null。 */
  asOf: string | null;
  days: UsageRangeDays;
  onDays: (days: UsageRangeDays) => void;
  /** 自定义周期(`useUsagePeriod().period`);有值时周期条停在「自定义」。 */
  period?: PeriodValue | null;
  /** 选自定义周期(`useUsagePeriod().setPeriod`);给了才出现「自定义」。 */
  onPeriod?: (period: PeriodValue) => void;
  /**
   * 同一行的宿主筛选(角色 / 人员等):放在周期控件之前(UI-RULES 筛选条顺序:范围 → … → 周期),与周期条同在一个 `FilterBar`,
   * 不再另起一行。宿主自带 `key`;缺省不渲染。紧凑版式(手机 / 窄工作区,筛选条只露第一格)下周期控件改排最前,
   * 宿主筛选收进「筛选」,保证统计周期始终在眼前。
   */
  filters?: ReactNode;
  labels?: Partial<EnterpriseUsageLabels>;
  locale?: UiLocale;
  /** 缺省 `"enterprise-usage"`,派生 `-filters` / `-range` / `-as-of`。 */
  testId?: string;
}

/**
 * 标题 + 数据时间,下面一行统计周期。周期作用于下方全部区块,所以紧贴页头(UI-RULES §7 筛选控件归属 1),
 * 不进 PageHeader `actions`;放在模板页头里,换周期时主体变淡(`stale`)也不挡住它。
 * 宿主自渲染运营数据页的其他页签时,用它配 `useUsagePeriod()`,页头与周期条与 `EnterpriseUsageSurface` 完全一致。
 */
export function UsagePeriodHeader({ title, headerTabs, asOf, days, onDays, period = null, onPeriod, filters, labels: labelsProp, locale: localeProp, testId = "enterprise-usage" }: UsagePeriodHeaderProps) {
  const locale = resolveUiLocale(localeProp, useUiLocale());
  const labels = useDefaultLabels(ENTERPRISE_USAGE_LABEL_CATALOG, labelsProp, locale);
  const clock = useAppClock();
  const compact = useCompactLayoutState() === true;
  const today = reportDay(clock.now());
  const presets = USAGE_RANGE_OPTIONS.map((value) => ({ value, label: labels.rangeOption(Number(value)) }));
  const options: { value: UsageRangeDays | typeof CUSTOM; label: string }[] = onPeriod ? [...presets, { value: CUSTOM, label: labels.rangeCustom }] : presets;
  // 点「自定义」:以当前预设周期的起止日作为日期区间的初值,之后在选择器里改。
  const select = (next: UsageRangeDays | typeof CUSTOM) => {
    if (next !== CUSTOM) return onDays(next);
    if (onPeriod && !period) onPeriod({ granularity: "range", ...usageRangeEnding(Number(days), today) });
  };
  const periodControls = (
    <>
      <SegmentedToggle<UsageRangeDays | typeof CUSTOM>
        key="days"
        value={period && onPeriod ? CUSTOM : days}
        options={options}
        onChange={select}
        aria-label={labels.range}
        dataOptionAttribute="data-range"
        testId={`${testId}-range`}
      />
      {period && onPeriod ? (
        <PeriodPicker
          key="period"
          value={period}
          onChange={(next) => next && onPeriod(next)}
          granularities={USAGE_PERIOD_GRANULARITIES}
          max={today}
          today={today}
          locale={locale}
          testId={`${testId}-period`}
        />
      ) : null}
    </>
  );
  return (
    <div className="ui-stack-lg">
      <PageHeader
        title={title}
        tabs={headerTabs}
        dataAsOf={<DataAsOf at={asOf} locale={locale} clock={clock} testId={`${testId}-as-of`} />}
      />
      <FilterBar testId={`${testId}-filters`} locale={locale}>
        {compact ? periodControls : filters}
        {compact ? filters : periodControls}
      </FilterBar>
    </div>
  );
}
