import {
  axisMoneyTicks,
  formatAxisMoney,
  isPartialMonth,
  shortMonth,
  splitPartialSeries,
  type PartialMonthMode,
} from "@easy-enterprise/ui/chart-theme";
import { formatNumber } from "@easy-enterprise/ui/format";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * 图表格式化陈列页(纯函数,不依赖图表库):坐标轴金额刻度、整轴统一单位、不完整月份拆线。
 */

const SAMPLES = [0, 8600, 15000, 1286000, 99996000, 120000000, -25000] as const;

const COLUMNS = [
  { key: "compact-zh", label: "自动简写（中文）", format: (v: number) => formatAxisMoney(v) },
  { key: "compact-en", label: "自动简写（英文）", format: (v: number) => formatAxisMoney(v, { locale: "en" }) },
  { key: "wan-zh", label: "固定万元（中文）", format: (v: number) => formatAxisMoney(v, { mode: "wan" }) },
  { key: "wan-en", label: "固定万元（英文）", format: (v: number) => formatAxisMoney(v, { mode: "wan", locale: "en" }) },
] as const;

const CELL = "whitespace-nowrap px-3 py-2 text-right tabular-nums";

function AxisMoneyTable() {
  return (
    <div className="overflow-x-auto rounded-[var(--radius-surface,0.5rem)] border border-hairline" data-part="axis-money-table">
      <table className="w-full border-collapse text-body">
        <thead className="bg-paper-deep text-caption text-ink-faint">
          <tr>
            <th className={`${CELL} font-medium`}>原值</th>
            {COLUMNS.map((column) => (
              <th key={column.key} className={`${CELL} font-medium`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SAMPLES.map((value) => (
            <tr key={value} className="border-t border-hairline">
              <td className={`${CELL} text-ink-soft`}>{formatNumber(value, { maxDecimals: 1 })}</td>
              {COLUMNS.map((column) => (
                <td key={column.key} className={`${CELL} text-ink`}>
                  {column.format(value)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const DOMAIN = [0, 62500, 125000, 187500, 250000] as const;
const LARGE_DOMAIN = [0, 25000000, 50000000, 75000000, 100000000] as const;

function TickRow({ label, values, locale }: { label: string; values: readonly number[]; locale?: string }) {
  const format = axisMoneyTicks(values, { locale });
  return (
    <Variant label={label}>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => (
          <span key={value} className="rounded-[var(--radius-surface,0.5rem)] bg-paper-deep px-2 py-1 text-caption tabular-nums text-ink">
            {format(value)}
          </span>
        ))}
      </div>
    </Variant>
  );
}

interface MonthPoint {
  month: string;
  amount: number;
}

const AS_OF = "2026-10-17";
const SERIES: readonly MonthPoint[] = [
  { month: "2026-06", amount: 860000 },
  { month: "2026-07", amount: 915000 },
  { month: "2026-08", amount: 1040000 },
  { month: "2026-09", amount: 978000 },
  { month: "2026-10", amount: 412000 },
];

const MODES: ReadonlyArray<{ mode: PartialMonthMode; label: string }> = [
  { mode: "dash", label: "当月虚线" },
  { mode: "drop", label: "剔除当月" },
  { mode: "keep", label: "保持实线" },
];

function cellText(value: number | null): string {
  return value === null ? "—" : formatAxisMoney(value);
}

function SplitList({ mode }: { mode: PartialMonthMode }) {
  const { points } = splitPartialSeries(SERIES, {
    value: (row) => row.amount,
    isPartial: (row) => isPartialMonth(row.month, AS_OF),
    mode,
  });
  return (
    <div className="flex flex-col gap-1 text-caption" data-part="partial-series">
      <div className="grid grid-cols-3 gap-2 text-ink-faint">
        <span>月份</span>
        <span className="text-right">实线</span>
        <span className="text-right">虚线</span>
      </div>
      {points.map((point) => (
        <div key={point.source.month} className="grid grid-cols-3 gap-2 tabular-nums text-ink">
          <span>{shortMonth(point.source.month)}</span>
          <span className="text-right">{cellText(point.solid)}</span>
          <span className="text-right">{cellText(point.partial)}</span>
        </div>
      ))}
    </div>
  );
}

export default function ChartFormatPage() {
  return (
    <div data-gallery-page="chart-format" className="flex flex-col gap-8">
      <Demo title="坐标轴金额">
        <AxisMoneyTable />
      </Demo>
      <Demo title="整轴统一单位" description="同一坐标轴使用统一单位。">
        <StateGrid columns={2}>
          <TickRow label="0–25万" values={DOMAIN} />
          <TickRow label="0–1亿 英文" values={LARGE_DOMAIN} locale="en" />
        </StateGrid>
      </Demo>
      <Demo title="不完整月份">
        <StateGrid columns={3}>
          {MODES.map((item) => (
            <Variant key={item.mode} label={item.label}>
              <SplitList mode={item.mode} />
            </Variant>
          ))}
        </StateGrid>
      </Demo>
    </div>
  );
}
