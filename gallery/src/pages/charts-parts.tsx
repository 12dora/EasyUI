import { CardGrid, ChartCard, formatMoney, formatNumber } from "@easy-enterprise/ui";
import { CHART_TOKENS } from "@easy-enterprise/ui/chart-theme";
import { BarChart, ColumnChart, ComboChart, LineChart, barChartHeight, type ChartPoint } from "@easy-enterprise/ui/charts";

import { Demo } from "../demo";

/* 图表页的扩展图型:面积 + 未完成期、正负 / 堆叠、柱线双轴、色阶填充、空态与手机宽度。 */

const MONTHS = ["2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06"];
const AMOUNT = [1_180_000, 1_390_000, 1_870_000, 1_960_000, 2_210_000, 860_000];
const GROWTH = [-3.2, 4.1, 12.6, 8.8, 10.4, -1.5];
const PROFIT = [120_000, -60_000, 210_000, 180_000, -40_000, 90_000];

const moneyText = (value: number): string => formatMoney(value, { compact: true, decimals: 1 });
const percentText = (value: number): string => formatNumber(value, { maxDecimals: 1 });

const AMOUNT_DATA: ChartPoint[] = MONTHS.map((label, i) => ({ label, value: AMOUNT[i] ?? 0 }));
const INVOICED = [1_320_000, 1_250_000, 1_980_000, 1_740_000, 2_360_000, 940_000];
/** 多序列折线:每月开票 / 回款两点,同 label 不同 series。 */
const INVOICE_RECEIPT: ChartPoint[] = MONTHS.flatMap((label, i) => [
  { label, value: INVOICED[i] ?? 0, series: "开票" },
  { label, value: AMOUNT[i] ?? 0, series: "回款" },
]);
const GROWTH_DATA: ChartPoint[] = MONTHS.map((label, i) => ({ label, value: GROWTH[i] ?? 0 }));
const PROFIT_DATA: ChartPoint[] = MONTHS.map((label, i) => ({ label, value: PROFIT[i] ?? 0 }));

const CHANNEL_STACK: ChartPoint[] = MONTHS.flatMap((label, i) => [
  { label, value: [52, 61, 70, 74, 80, 33][i] ?? 0, series: "直销" },
  { label, value: [31, 28, 36, 40, 42, 18][i] ?? 0, series: "渠道代理" },
  { label, value: [12, 15, 19, 22, 25, 9][i] ?? 0, series: "线上商城" },
]);

const NET_FLOW: ChartPoint[] = [
  { label: "华东", value: 420, series: "新增" },
  { label: "华东", value: -130, series: "流失" },
  { label: "华南", value: 310, series: "新增" },
  { label: "华南", value: -180, series: "流失" },
  { label: "华北", value: 190, series: "新增" },
  { label: "华北", value: -220, series: "流失" },
];

const BACKLOG: ChartPoint[] = [
  { label: "待审批", value: 42 },
  { label: "待发货", value: 31 },
  { label: "待开票", value: 18 },
  { label: "待回款", value: 64 },
  { label: "待归档", value: 7 },
];

const AGING: ChartPoint[] = [
  { label: "0-30 天", value: 1_260_000 },
  { label: "31-60 天", value: 480_000 },
  { label: "61-90 天", value: 610_000 },
  { label: "91-180 天", value: 230_000 },
  { label: "180 天以上", value: 90_000 },
];

const PASS_RATE: ChartPoint[] = MONTHS.map((label, i) => ({ label, value: [72, 81, 87, 79, 84, 76][i] ?? 0 }));
const DURATION_BUCKETS: ChartPoint[] = [
  { label: "0-59 分", value: 6 },
  { label: "60-69 分", value: 14 },
  { label: "70-79 分", value: 23 },
  { label: "80-89 分", value: 17 },
  { label: "90-100 分", value: 8 },
];

const percentTick = (value: number): string => `${value}%`;

const VARIANCE: ChartPoint[] = [
  { label: "华东", value: 18 },
  { label: "华南", value: 6 },
  { label: "华北", value: -4 },
  { label: "西南", value: -12 },
  { label: "华中", value: 2 },
];

function TrendVariants() {
  return (
    <CardGrid columns={2}>
      <ChartCard title="回款(当月未完)" testId="charts-area">
        <LineChart data={AMOUNT_DATA} area incompleteFrom="2025-06" valueScale="money" unitLabel="元" formatValue={moneyText} aria-label="回款趋势" testId="charts-area-chart" />
      </ChartCard>
      <ChartCard title="开票与回款(多序列)" testId="charts-multi-line">
        <LineChart data={INVOICE_RECEIPT} incompleteFrom="2025-06" valueScale="money" unitLabel="元" formatValue={moneyText} aria-label="开票与回款" testId="charts-multi-line-chart" />
      </ChartCard>
      <ChartCard title="回款与增长率" testId="charts-combo">
        <ComboChart
          data={AMOUNT_DATA}
          seriesLabel="回款"
          valueScale="money"
          unitLabel="元"
          formatValue={moneyText}
          incompleteFrom="2025-06"
          line={{ data: GROWTH_DATA, label: "环比", formatValue: (value) => `${percentText(value)}%`, valueDomain: [-5, 15], formatTick: (value) => `${value}%` }}
          aria-label="回款与增长率"
          testId="charts-combo-chart"
        />
      </ChartCard>
    </CardGrid>
  );
}

function SignedVariants() {
  return (
    <CardGrid columns={2}>
      <ChartCard title="月度利润(含亏损月)" testId="charts-negative">
        <ColumnChart data={PROFIT_DATA} ramp="diverging" valueScale="money" unitLabel="元" formatValue={moneyText} aria-label="月度利润" testId="charts-negative-chart" />
      </ChartCard>
      <ChartCard title="客户净增(新增 / 流失)" height={barChartHeight(3)} testId="charts-net">
        <BarChart data={NET_FLOW} stacked colors={[CHART_TOKENS.diverging.positive[2] ?? "", CHART_TOKENS.diverging.negative[2] ?? ""]} unitLabel="家" aria-label="客户净增" testId="charts-net-chart" />
      </ChartCard>
    </CardGrid>
  );
}

function StackAndRampVariants() {
  return (
    <CardGrid columns={2}>
      <ChartCard title="渠道构成(堆叠)" testId="charts-stacked">
        <ColumnChart data={CHANNEL_STACK} stacked incompleteFrom="2025-06" valueScale="integer" unitLabel="单" aria-label="渠道构成" testId="charts-stacked-chart" />
      </ChartCard>
      <ChartCard title="待办积压(顺序色阶)" height={barChartHeight(BACKLOG.length)} testId="charts-ramp">
        <BarChart data={BACKLOG} ramp="sequential" unitLabel="件" aria-label="待办积压" testId="charts-ramp-chart" />
      </ChartCard>
      <ChartCard title="应收账龄(按分档顺序)" testId="charts-ordinal">
        <ColumnChart data={AGING} ramp="ordinal" valueScale="money" unitLabel="元" formatValue={moneyText} aria-label="应收账龄" testId="charts-ordinal-chart" />
      </ChartCard>
    </CardGrid>
  );
}

function AxisVariants() {
  return (
    <CardGrid columns={2}>
      <ChartCard title="通过率(固定 0–100%)" testId="charts-domain">
        <LineChart
          data={PASS_RATE}
          valueDomain={[0, 100]}
          formatTick={percentTick}
          formatValue={percentTick}
          references={[{ value: 80, label: "目标 80%" }]}
          aria-label="通过率"
          testId="charts-domain-chart"
        />
      </ChartCard>
      <ChartCard title="成绩分布" testId="charts-references">
        <ColumnChart data={DURATION_BUCKETS} valueScale="integer" unitLabel="人" references={[{ category: "60-69 分", label: "及格" }, { value: 15, label: "均值 15" }]} aria-label="成绩分布" testId="charts-references-chart" />
      </ChartCard>
    </CardGrid>
  );
}

function EdgeVariants() {
  return (
    <CardGrid columns={2}>
      <ChartCard title="空数据(图本身)" testId="charts-empty">
        <ComboChart data={[]} seriesLabel="回款" line={{ data: [], label: "环比" }} testId="charts-empty-chart" />
      </ChartCard>
      <div className="max-w-[390px]" data-test-id="charts-phone">
        <ChartCard title="手机宽度 · 目标偏差">
          <ColumnChart data={VARIANCE} ramp="diverging" unitLabel="%" aria-label="目标偏差" />
        </ChartCard>
      </div>
    </CardGrid>
  );
}

export function ChartVariantDemos() {
  return (
    <>
      <Demo title="面积、多序列与组合" description="area 画面积;同 label 不同 series 的点各成一条折线,图例列出序列,提示框同时报各序列;incompleteFrom 起为未完成期:虚线、空心点,图例与提示框标注。柱线组合图右侧是折线自己的副轴与单位,网格与主轴对齐。">
        <TrendVariants />
      </Demo>
      <Demo title="正负值" description="负值从 0 线向下 / 向左真实绘制,0 线加深,读屏摘要报负值项数;ramp=diverging 正负分色。堆叠条正负各自成堆。">
        <SignedVariants />
      </Demo>
      <Demo title="堆叠与色阶" description="stacked:同分类按 series 叠成一根柱,图例列出序列,提示框带合计;ramp=sequential 按值由浅到深;ramp=ordinal 按分类先后由浅到深(账龄越久越深,与金额无关)。">
        <StackAndRampVariants />
      </Demo>
      <Demo title="参考线与数值轴" description="references 画参考线(数值 / 分类,可多条,读屏摘要逐条报出);valueDomain 固定数值轴范围(比率 0–100,折线可不含 0),formatTick 定刻度文字(%、mm:ss)。">
        <AxisVariants />
      </Demo>
      <Demo title="空态与手机宽度" description="没有数据只画一张空 SVG(卡片空态用 ChartCard empty);390 宽下刻度抽样、图例省略为「+N 项」。">
        <EdgeVariants />
      </Demo>
    </>
  );
}
