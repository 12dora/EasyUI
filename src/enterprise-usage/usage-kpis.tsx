"use client";

import { durationParts } from "../format-duration";
import type { UiLocale } from "../label-locale";
import { Delta, StatCard } from "../primitives/stat-card";
import { StatGrid } from "../primitives/stat-grid";
import type { EnterpriseUsageLabels, UsageKpi, UsageKpis } from "./types";
import { countText, hoursText } from "./usage-format";
import { kpiDelta } from "./usage-model";

interface KpiCardProps {
  label: string;
  kpi: UsageKpi;
  days: number;
  labels: EnterpriseUsageLabels;
  locale: UiLocale;
  testId: string;
  /** 使用时长按大小选单位(分钟 / 小时)。 */
  duration?: boolean;
  unit: string;
}

function KpiCard({ label, kpi, days, labels, locale, testId, duration = false, unit }: KpiCardProps) {
  const delta = kpiDelta(kpi);
  const shown = duration ? durationParts(kpi.value) : null;
  return (
    <StatCard
      label={label}
      value={shown ? shown.value : kpi.value}
      format={shown?.unit === "hour" ? (n) => hoursText(n, locale) : (n) => countText(n, locale)}
      unit={shown ? (shown.unit === "hour" ? labels.unitHours : labels.unitMinutes) : unit}
      delta={delta === null ? undefined : <Delta value={delta} caption={labels.versus(days)} locale={locale} />}
      testId={testId}
    />
  );
}

/** 活跃人数 · 访问次数 · 使用时长,各自对比上一个同长周期。 */
export function UsageKpiRow({ kpis, days, labels, locale, testId }: { kpis: UsageKpis; days: number; labels: EnterpriseUsageLabels; locale: UiLocale; testId: string }) {
  const common = { days, labels, locale };
  return (
    <StatGrid columns={3} testId={`${testId}-kpis`}>
      <KpiCard {...common} label={labels.people} kpi={kpis.people} unit={labels.unitPeople} testId={`${testId}-kpi-people`} />
      <KpiCard {...common} label={labels.pageViews} kpi={kpis.pageViews} unit={labels.unitViews} testId={`${testId}-kpi-page-views`} />
      <KpiCard {...common} label={labels.visibleTime} kpi={kpis.visibleSeconds} unit={labels.unitHours} duration testId={`${testId}-kpi-visible`} />
    </StatGrid>
  );
}
