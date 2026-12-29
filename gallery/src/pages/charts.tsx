import { CardGrid, ChartCard, SegmentedToggle, formatMoney, formatNumber } from "@easy-enterprise/ui";
import { BarChart, ColumnChart, barChartHeight, LineChart, PieChart, type ChartPoint, type ChartValueScale } from "@easy-enterprise/ui/charts";
import { useState } from "react";

import { Demo } from "../demo";
import { ChartVariantDemos } from "./charts-parts";

/* 自绘 SVG 图表陈列页:各图都放在 ChartCard 里;右上角切换指标时旧图淡出、新图淡入。扩展图型见 charts-parts.tsx。 */

const MONTHS = ["2024-07", "2024-08", "2024-09", "2024-10", "2024-11", "2024-12", "2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06"];
const AMOUNT = [1_260_000, 1_480_000, 1_310_000, 1_720_000, 1_650_000, 2_040_000, 1_180_000, 1_390_000, 1_870_000, 1_960_000, 2_210_000, 2_380_000];
const ORDERS = [86, 102, 91, 118, 109, 131, 74, 88, 120, 127, 139, 152];

type Metric = "amount" | "orders";
const METRICS = [
  { value: "amount", label: "金额" },
  { value: "orders", label: "单量" },
] as const;

interface MetricSpec {
  data: ChartPoint[];
  valueScale: ChartValueScale;
  unitLabel: string;
  formatValue: (value: number) => string;
}

const moneyText = (value: number): string => formatMoney(value, { compact: true, decimals: 1 });
const countText = (value: number): string => formatNumber(value);

const SPECS: Record<Metric, MetricSpec> = {
  amount: { data: MONTHS.map((label, i) => ({ label, value: AMOUNT[i] ?? 0 })), valueScale: "money", unitLabel: "元", formatValue: moneyText },
  orders: { data: MONTHS.map((label, i) => ({ label, value: ORDERS[i] ?? 0 })), valueScale: "integer", unitLabel: "单", formatValue: countText },
};

const REGIONS: ChartPoint[] = [
  { label: "华东", value: 4_820_000 },
  { label: "华南", value: 3_160_000 },
  { label: "华北", value: 2_470_000 },
  { label: "西南", value: 1_380_000 },
  { label: "华中", value: 1_120_000 },
  { label: "东北", value: 640_000 },
  { label: "西北", value: 410_000 },
];
const REGION_ORDERS: ChartPoint[] = REGIONS.map((point, i) => ({ label: point.label, value: [312, 228, 196, 104, 97, 51, 33][i] ?? 0 }));

const CHANNELS: ChartPoint[] = [
  { label: "直销", value: 46 },
  { label: "渠道代理", value: 28 },
  { label: "线上商城", value: 17 },
  { label: "其他", value: 9 },
];

const WITH_GAP: ChartPoint[] = MONTHS.map((label, i) => ({ label, value: i === 5 || i === 6 ? null : (ORDERS[i] ?? 0) }));

function MetricToggle({ value, onChange }: { value: Metric; onChange: (next: Metric) => void }) {
  return <SegmentedToggle value={value} options={METRICS} onChange={onChange} aria-label="指标" />;
}

function TrendCards() {
  const [metric, setMetric] = useState<Metric>("amount");
  const spec = SPECS[metric];
  return (
    <CardGrid columns={2}>
      <ChartCard title="月度趋势" actions={<MetricToggle value={metric} onChange={setMetric} />} testId="charts-line">
        <LineChart {...spec} metricKey={metric} aria-label="月度趋势" />
      </ChartCard>
      <ChartCard title="月度对比" actions={<MetricToggle value={metric} onChange={setMetric} />} testId="charts-column">
        <ColumnChart {...spec} metricKey={metric} aria-label="月度对比" />
      </ChartCard>
    </CardGrid>
  );
}

function RankingCard() {
  const [metric, setMetric] = useState<Metric>("amount");
  const amount = metric === "amount";
  return (
    <ChartCard title="地区排名" actions={<MetricToggle value={metric} onChange={setMetric} />} height={barChartHeight(REGIONS.length)} testId="charts-bar">
      <BarChart
        data={amount ? REGIONS : REGION_ORDERS}
        metricKey={metric}
        unitLabel={amount ? "元" : "单"}
        formatValue={amount ? moneyText : countText}
        aria-label="地区排名"
      />
    </ChartCard>
  );
}

export default function ChartsPage() {
  return (
    <div data-gallery-page="charts" className="flex flex-col gap-8">
      <Demo title="趋势" description="折线 / 柱状共用一套指标切换:旧图淡出、新图淡入,高度不变;悬停看完整标签与数值。">
        <TrendCards />
      </Demo>
      <Demo title="排名与占比" description="条形图按行数自适应高度(卡片 height 取 barChartHeight);环形图悬停扇区或图例看占比。">
        <CardGrid columns={2}>
          <RankingCard />
          <ChartCard title="渠道占比" testId="charts-pie">
            <PieChart data={CHANNELS} unitLabel="%" formatValue={countText} aria-label="渠道占比" />
          </ChartCard>
        </CardGrid>
      </Demo>
      <Demo title="缺失值与参考线" description="value 为 null 时折线断开;reference 画一条目标线。">
        <CardGrid columns={2}>
          <ChartCard title="单量(含缺失月)">
            <LineChart data={WITH_GAP} valueScale="integer" references={[{ value: 120, label: "目标 120" }]} aria-label="单量" />
          </ChartCard>
          <ChartCard title="单量(连线跨过缺失)">
            <LineChart data={WITH_GAP} valueScale="integer" connectNulls aria-label="单量" />
          </ChartCard>
        </CardGrid>
      </Demo>
      <ChartVariantDemos />
    </div>
  );
}
