import { ChartCard, formatDuration } from "@easy-enterprise/ui";
import { HeatmapChart, type HeatmapCell } from "@easy-enterprise/ui/charts";

import { Demo, StateGrid, Variant } from "../demo";

/* 热力格陈列页:周几 × 小时的在线时长(办公时段)。数据确定性生成,不依赖随机数。 */

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const HOURS = Array.from({ length: 24 }, (_, hour) => `${hour}`);

/** 每个小时占满一小时的比例(工作日上午、下午各一个峰,午休回落;周末只有零星在线)。 */
function workdayShare(hour: number): number {
  if (hour >= 9 && hour < 12) return 0.9;
  if (hour >= 14 && hour < 18) return 0.75;
  if (hour === 13 || hour === 12 || hour === 18) return 0.3;
  if (hour >= 8 && hour < 21) return 0.1;
  return 0;
}

function weekendShare(hour: number): number {
  return hour >= 10 && hour < 17 ? 0.06 : 0;
}

function officeHours(people: number): HeatmapCell[] {
  return WEEKDAYS.flatMap((_, row) =>
    HOURS.flatMap((_hour, col) => {
      const share = row < 5 ? workdayShare(col) : weekendShare(col);
      const wobble = 0.8 + ((row * 31 + col * 17) % 7) / 17;
      const value = Math.round(share * wobble * people * 3600);
      return value > 0 ? [{ row, col, value }] : [];
    }),
  );
}

const CELLS = officeHours(18);
const EMPTY_CELLS: HeatmapCell[] = [];

const tooltip = (cell: HeatmapCell): { title: string; value: string } => ({
  title: `周${WEEKDAYS[cell.row] ?? ""} ${cell.col}:00–${cell.col + 1}:00`,
  value: `在线 ${formatDuration(cell.value)}`,
});

export default function HeatmapPage() {
  return (
    <div data-gallery-page="heatmap" className="flex flex-col gap-8">
      <Demo title="使用时段" description="周几 × 小时的在线时长;0 值是中性底色,正值取 7 档顺序色阶。悬停 / 点按 / 方向键查看,Esc 收起。">
        <ChartCard title="使用时段" testId="heatmap-card">
          <HeatmapChart cells={CELLS} rowLabels={WEEKDAYS} colLabels={HOURS} height={240} formatTooltip={tooltip} summary="周一至周日各小时的在线时长" testId="heatmap-default" />
        </ChartCard>
      </Demo>
      <Demo title="紧凑与图例" description="compact 用于抽屉:格子更小、缺省不画图例;legend 可自定两端文案或关闭。">
        <StateGrid columns={2}>
          <Variant label="compact">
            <HeatmapChart cells={CELLS} rowLabels={WEEKDAYS} colLabels={HOURS} compact formatTooltip={tooltip} testId="heatmap-compact" />
          </Variant>
          <Variant label="compact + legend">
            <HeatmapChart cells={CELLS} rowLabels={WEEKDAYS} colLabels={HOURS} compact legend={{ less: "低", more: "高" }} formatTooltip={tooltip} testId="heatmap-compact-legend" />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="列数与列标签" description="cols / colLabels / colTickStep:班次 × 日期等任意行列;缺省提示框为「行标签 列标签」+ 数值。">
        <StateGrid columns={2}>
          <Variant label="5 行 × 7 列">
            <HeatmapChart
              cells={[
                { row: 0, col: 0, value: 12 },
                { row: 0, col: 3, value: 40 },
                { row: 1, col: 3, value: 25 },
                { row: 2, col: 6, value: 3 },
                { row: 4, col: 5, value: 33 },
              ]}
              rowLabels={["早班", "中班", "晚班", "夜班", "值守"]}
              colLabels={["周一", "周二", "周三", "周四", "周五", "周六", "周日"]}
              cols={7}
              colTickStep={1}
              testId="heatmap-shifts"
            />
          </Variant>
          <Variant label="全 0">
            <HeatmapChart cells={EMPTY_CELLS} rowLabels={WEEKDAYS} colLabels={HOURS} testId="heatmap-empty" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
