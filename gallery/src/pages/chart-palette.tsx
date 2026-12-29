import { ChartCard } from "@easy-enterprise/ui";
import { CHART_TOKENS } from "@easy-enterprise/ui/chart-theme";
import { ColumnChart, CompositionBar, LineChart, PieChart, type ChartPoint, type CompositionSegment } from "@easy-enterprise/ui/charts";
import { useEffect, useState } from "react";

import { Demo, StateGrid } from "../demo";

/* 图表色板陈列页:全部图表令牌 + 顺序 / 发散色阶 + 缺省配色的示例图。颜色随右上角的主题 / 主色 / 明暗切换实时变化。 */

const APPEARANCE_ATTRS = ["data-theme", "data-accent", "data-color-scheme"];

/** 自定义属性 → 当前计算值(`r g b`);外观属性变化后重读。 */
function useCssChannels(names: readonly string[]): string[] {
  const [values, setValues] = useState<string[]>(() => names.map(() => ""));
  useEffect(() => {
    const update = () => setValues(names.map((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()));
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: APPEARANCE_ATTRS });
    return () => observer.disconnect();
  }, [names]);
  return values;
}

const hexOf = (channels: string): string => {
  const parts = channels.split(/\s+/).map(Number);
  return parts.length === 3 && parts.every((n) => Number.isFinite(n)) ? `#${parts.map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase()}` : "";
};

const NAMES = {
  series: CHART_TOKENS.series.map((_, i) => `--chart-${i + 1}`),
  strong: CHART_TOKENS.seriesStrong.map((_, i) => `--chart-${i + 1}-strong`),
  soft: CHART_TOKENS.seriesSoft.map((_, i) => `--chart-${i + 1}-soft`),
  sequential: CHART_TOKENS.sequential.map((_, i) => `--chart-seq-${i + 1}`),
  diverging: ["--chart-div-neg-3", "--chart-div-neg-2", "--chart-div-neg-1", "--chart-div-mid", "--chart-div-pos-1", "--chart-div-pos-2", "--chart-div-pos-3"],
  semantic: ["--evergreen-ink", "--status-pending-ink", "--signal-ink"],
} as const;

/** 发散色阶从左到右:负向最强 → 中值 → 正向最强(令牌 `negative` / `positive` 是由弱到强)。 */
const DIVERGING_ORDER = [...CHART_TOKENS.diverging.negative].reverse().concat(CHART_TOKENS.diverging.mid, CHART_TOKENS.diverging.positive);

interface SwatchProps {
  name: string;
  color: string;
  channels: string;
  testId?: string;
}

function Swatch({ name, color, channels, testId }: SwatchProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-test-id={testId}>
      <span className="h-10 rounded-control border border-hairline" style={{ background: color }} aria-hidden="true" />
      <div className="min-w-0">
        <div className="truncate font-mono text-caption text-ink">{name}</div>
        <div className="truncate font-mono text-caption text-ink-faint">{hexOf(channels) || "—"}</div>
      </div>
    </div>
  );
}

function SwatchRow({ names, colors, testId }: { names: readonly string[]; colors: readonly string[]; testId: string }) {
  const channels = useCssChannels(names);
  return (
    <div className="grid grid-cols-2 gap-3 ws-md:grid-cols-5" data-test-id={testId}>
      {names.map((name, i) => (
        <Swatch key={name} name={name} color={colors[i] ?? "transparent"} channels={channels[i] ?? ""} testId={`${testId}-${i + 1}`} />
      ))}
    </div>
  );
}

const GROUPS = ["华东", "华南", "华北", "西南", "华中", "东北", "西北", "海外", "渠道", "其他"];
const VALUES = [86, 74, 68, 59, 52, 44, 37, 31, 24, 18];
const POINTS: ChartPoint[] = GROUPS.map((label, i) => ({ label, value: VALUES[i] ?? 0 }));
const COLUMN_POINTS: ChartPoint[] = GROUPS.map((label, i) => ({ label, value: VALUES[i] ?? 0, series: label }));
const TREND: ChartPoint[] = ["01", "02", "03", "04", "05", "06", "07", "08"].map((label, i) => ({ label: `2025-${label}`, value: [42, 55, 51, 68, 74, 70, 88, 96][i] ?? 0 }));
const SEGMENTS: CompositionSegment[] = GROUPS.map((label, i) => ({ key: label, label, value: VALUES[i] ?? 0 }));

/** 7 行 × 10 列的热力示例:值落在 0–6 档,取 `CHART_TOKENS.sequential`。 */
const HEAT = Array.from({ length: 7 }, (_, row) => Array.from({ length: 10 }, (_, col) => Math.min(6, Math.max(0, Math.round(3 + 3 * Math.sin(row * 1.3 + col * 0.7) * Math.cos(col * 0.4 - row * 0.5))))));

function Heat() {
  return (
    <div className="grid gap-1" style={{ gridTemplateColumns: "repeat(10, minmax(0, 1fr))" }} role="img" aria-label="顺序色阶热力示例" data-test-id="chart-palette-heat">
      {HEAT.flat().map((level, i) => (
        <span key={i} className="h-6 rounded-[2px]" style={{ background: CHART_TOKENS.sequential[level] }} />
      ))}
    </div>
  );
}

const DELTAS = [-42, -28, -15, -6, 4, 12, 25, 38];

function DivergingBars() {
  const strength = (value: number) => Math.min(2, Math.floor((Math.abs(value) / 45) * 3));
  return (
    <div className="flex flex-col gap-1.5" role="img" aria-label="发散色阶增减示例" data-test-id="chart-palette-diverging-bars">
      {DELTAS.map((value) => {
        const color = value < 0 ? CHART_TOKENS.diverging.negative[strength(value)] : CHART_TOKENS.diverging.positive[strength(value)];
        return (
          <div key={value} className="grid grid-cols-[1fr_1fr] items-center gap-0.5">
            <div className="flex justify-end">{value < 0 ? <span className="h-4 rounded-l-[2px]" style={{ width: `${Math.abs(value) * 2}%`, background: color }} /> : null}</div>
            <div className="flex">{value > 0 ? <span className="h-4 rounded-r-[2px]" style={{ width: `${value * 2}%`, background: color }} /> : null}</div>
          </div>
        );
      })}
    </div>
  );
}

export default function ChartPalettePage() {
  return (
    <div data-gallery-page="chart-palette" className="flex flex-col gap-8">
      <Demo title="分类色" description="--chart-1 … -10:第 1 色 = 主色链接档,其余按主色等距转色相;相邻序列在色弱下也可区分。无语义的类别按下标顺序取。" testId="chart-palette-categorical">
        <div className="flex flex-col gap-4">
          <p className="text-caption text-ink-soft">面积档 · 柱、扇区、面积、堆叠</p>
          <SwatchRow names={NAMES.series} colors={CHART_TOKENS.series} testId="chart-palette-series" />
          <p className="text-caption text-ink-soft">线条档 · 折线、数据点、小标记、序列色文字</p>
          <SwatchRow names={NAMES.strong} colors={CHART_TOKENS.seriesStrong} testId="chart-palette-strong" />
          <SwatchRow names={NAMES.soft} colors={CHART_TOKENS.seriesSoft} testId="chart-palette-soft" />
        </div>
      </Demo>
      <Demo title="顺序色阶" description="--chart-seq-1 … -7:主色单色相,下标越大越醒目(浅色下越深,深色下越亮)。用于热力、分级。">
        <div className="flex flex-col gap-4">
          <SwatchRow names={NAMES.sequential} colors={CHART_TOKENS.sequential} testId="chart-palette-sequential" />
          <Heat />
        </div>
      </Demo>
      <Demo title="发散色阶" description="负向暖色 → 中值 → 正向(主色 / 冷色),从左到右 = 数值从小到大。用于增减、超欠。">
        <div className="flex flex-col gap-4">
          <SwatchRow names={NAMES.diverging} colors={DIVERGING_ORDER} testId="chart-palette-diverging" />
          <DivergingBars />
        </div>
      </Demo>
      <Demo title="语义色" description="只给有好坏含义的序列(达成 / 预警 / 逾期),沿用状态色文字档,不进分类色。">
        <SwatchRow names={NAMES.semantic} colors={[CHART_TOKENS.semantic.success, CHART_TOKENS.semantic.warning, CHART_TOKENS.semantic.danger]} testId="chart-palette-semantic" />
      </Demo>
      <Demo title="缺省配色示例" description="图表不传 colors / color 时面积取 CHART_TOKENS.series、线 / 点取 CHART_TOKENS.seriesStrong;切换右上角的主题、主色、明暗实时跟随。">
        <StateGrid columns={2}>
          <ChartCard title="折线" testId="chart-palette-line">
            <LineChart data={TREND} valueScale="integer" aria-label="折线" />
          </ChartCard>
          <ChartCard title="柱状(按序列取色)" testId="chart-palette-column">
            <ColumnChart data={COLUMN_POINTS} valueScale="integer" aria-label="柱状" />
          </ChartCard>
          <ChartCard title="饼图(10 片)" testId="chart-palette-pie">
            <PieChart data={POINTS} valueScale="integer" aria-label="饼图" />
          </ChartCard>
          <ChartCard title="构成条(10 段)" testId="chart-palette-composition">
            <CompositionBar segments={SEGMENTS} legend aria-label="构成条" testId="chart-palette-composition-bar" />
          </ChartCard>
        </StateGrid>
      </Demo>
    </div>
  );
}
