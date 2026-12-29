"use client";

import { useMemo, useState } from "react";
import { CHART_HEIGHT } from "../chart-theme";
import { ColumnChart, HeatmapChart, PieChart, type HeatmapCell } from "../charts";
import type { UiLocale } from "../label-locale";
import { ChartCard } from "../primitives/chart-card";
import { SegmentedToggle } from "../primitives/segmented-toggle";
import type { EnterpriseUsageLabels, UsageClientRow, UsageDay, UsageHeatCell } from "./types";
import { countText, durationText, hoursText } from "./usage-format";
import { USAGE_TREND_METRICS, dailyPoints, heatCells, heatLookup, heatPeak, hourText, type UsageTrendMetric } from "./usage-model";

interface Common {
  labels: EnterpriseUsageLabels;
  locale: UiLocale;
  testId: string;
}

function metricLabel(metric: UsageTrendMetric, labels: EnterpriseUsageLabels): string {
  if (metric === "people") return labels.people;
  return metric === "pageViews" ? labels.pageViews : labels.visibleTime;
}

function metricUnit(metric: UsageTrendMetric, labels: EnterpriseUsageLabels): string {
  if (metric === "people") return labels.unitPeople;
  return metric === "pageViews" ? labels.unitViews : labels.unitHours;
}

/** 每日柱图:人数 / 次数 / 小时;`daily` 已零值补齐,今天(区间末日 = 数据时间那天)标未完成期。 */
export function UsageDailyChart({ daily, metric, incompleteFrom, height, title, labels, locale, testId }: Common & {
  daily: readonly UsageDay[];
  metric: UsageTrendMetric;
  incompleteFrom?: string;
  height?: number;
  title: string;
}) {
  const data = useMemo(() => dailyPoints(daily, metric), [daily, metric]);
  const hours = metric === "visibleSeconds";
  return (
    <ColumnChart
      data={data}
      metricKey={metric}
      height={height}
      unitLabel={metricUnit(metric, labels)}
      valueScale={hours ? "number" : "integer"}
      formatValue={hours ? (n) => hoursText(n, locale) : (n) => countText(n, locale)}
      incompleteFrom={incompleteFrom}
      locale={locale}
      aria-label={title}
      testId={testId}
    />
  );
}

/** 每日趋势:缺省活跃人数,卡片标题行可切到访问次数 / 使用时长。 */
export function UsageTrendCard({ daily, incompleteFrom, labels, locale, testId }: Common & { daily: readonly UsageDay[]; incompleteFrom?: string }) {
  const [metric, setMetric] = useState<UsageTrendMetric>("people");
  const options = USAGE_TREND_METRICS.map((value) => ({ value, label: metricLabel(value, labels) }));
  return (
    <ChartCard
      title={labels.trend}
      testId={`${testId}-trend`}
      locale={locale}
      actions={<SegmentedToggle<UsageTrendMetric> value={metric} options={options} onChange={setMetric} aria-label={labels.trendMetric} testId={`${testId}-trend-metric`} />}
    >
      <UsageDailyChart daily={daily} metric={metric} incompleteFrom={incompleteFrom} title={metricLabel(metric, labels)} labels={labels} locale={locale} testId={`${testId}-trend-chart`} />
    </ChartCard>
  );
}

/**
 * 星期 × 小时的使用时长热力格;提示框「周二 09:00」/「2.5 小时 · 6 人」。
 * `height` 是含列标签与图例的总高(卡片里给 `CHART_HEIGHT` 撑满图区);抽屉里紧凑模式不给,按行数自适应。
 */
export function UsageHeatmap({ heatmap, compact = false, height, labels, locale, testId }: Common & {
  heatmap: readonly UsageHeatCell[];
  compact?: boolean;
  height?: number;
}) {
  const cells = useMemo(() => heatCells(heatmap), [heatmap]);
  const find = useMemo(() => heatLookup(heatmap), [heatmap]);
  const peak = useMemo(() => heatPeak(heatmap), [heatmap]);
  const slot = (row: number, col: number) => labels.heatSlot(labels.weekdays[row] ?? "", hourText(col));
  const summary = peak ? labels.heatSummary(slot(peak.weekday - 1, peak.hour), durationText(peak.visibleSeconds, locale)) : labels.heatSummaryEmpty;
  return (
    <HeatmapChart
      cells={cells}
      rowLabels={labels.weekdays}
      compact={compact}
      height={height}
      summary={summary}
      locale={locale}
      legend={compact ? false : { less: labels.less, more: labels.more }}
      formatTooltip={(cell: HeatmapCell) => ({
        title: slot(cell.row, cell.col),
        value: labels.heatValue(durationText(cell.value, locale), countText(find(cell.row, cell.col)?.people ?? 0, locale)),
      })}
      testId={testId}
    />
  );
}

export function UsageHeatmapCard({ heatmap, labels, locale, testId }: Common & { heatmap: readonly UsageHeatCell[] }) {
  return (
    <ChartCard title={labels.heatmap} testId={`${testId}-heatmap-card`} locale={locale}>
      <UsageHeatmap heatmap={heatmap} height={CHART_HEIGHT} labels={labels} locale={locale} testId={`${testId}-heatmap`} />
    </ChartCard>
  );
}

/** 终端:访问次数占比(只有一种终端时不画,见调用处)。 */
export function UsageClientsCard({ clients, labels, locale, testId }: Common & { clients: readonly UsageClientRow[] }) {
  const data = useMemo(() => clients.map((row) => ({ label: labels.clientNames[row.client], value: row.pageViews })), [clients, labels]);
  return (
    <ChartCard title={labels.clients} testId={`${testId}-clients`} locale={locale}>
      <PieChart data={data} unitLabel={labels.unitViews} formatValue={(n) => countText(n, locale)} locale={locale} aria-label={labels.clients} testId={`${testId}-clients-chart`} />
    </ChartCard>
  );
}
