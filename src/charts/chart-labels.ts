/**
 * 自绘图表(LineChart / ColumnChart / BarChart / PieChart / ComboChart)的双语默认文案(纯数据, 服务端也可 import)。
 * 读屏名称 / 摘要 / 键盘提示、图例「+N」、未完成期与堆叠合计;加载 / 空 / 错误三态的可见文案归 `ChartCard`。
 * 按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface ChartSummaryParts {
  count: number;
  /** 最高项,如「3月 1,200」。 */
  highest: string;
  /** 最低项。 */
  lowest: string;
}

/** 一条参考线:标签(可无)+ 位置(格式化后的数值或分类名)。 */
export interface ChartReferenceParts {
  label?: string;
  value: string;
}

/** 某一序列的取值范围(双轴图的折线、多序列折线的摘要)。 */
export interface ChartSeriesRangeParts {
  series: string;
  highest: string;
  lowest: string;
}

export interface ChartLabels {
  /** 未给 `aria-label` / `unitLabel` 时的读屏名称。 */
  line: string;
  column: string;
  bar: string;
  pie: string;
  combo: string;
  /** 空图的读屏说明。 */
  empty: string;
  /** 读屏摘要。 */
  summary: (parts: ChartSummaryParts) => string;
  /** 键盘浏览提示(读屏读出,图本身可聚焦)。 */
  navigate: string;
  /** 图例放不下时的末项:还有 N 项。 */
  legendMore: (count: number) => string;
  /** 多序列折线的摘要开头:分类数 + 序列数(各序列最高 / 最低随后用 `seriesRange` 逐条拼)。 */
  seriesSummary: (parts: { count: number; series: number }) => string;
  /** 负值项数,拼在摘要后。 */
  negativeSummary: (count: number) => string;
  /** 序列取值范围,拼在摘要后(双轴图的折线、多序列折线逐条)。 */
  seriesRange: (parts: ChartSeriesRangeParts) => string;
  /** 未完成期:图例项、提示框标注。 */
  incomplete: string;
  /** 未完成期起点,拼在摘要后。 */
  incompleteSummary: (label: string) => string;
  /** 参考线,逐条拼在摘要后。 */
  referenceSummary: (parts: ChartReferenceParts) => string;
  /** 摘要分句之间的连接符。 */
  clauseJoiner: string;
  /** 堆叠图提示框里的分类合计。 */
  total: (valueText: string) => string;
}

export const CHART_LABEL_CATALOG: BilingualLabels<ChartLabels> = {
  name: "charts",
  "zh-CN": {
    line: "折线图",
    column: "柱状图",
    bar: "条形图",
    pie: "饼图",
    combo: "柱线组合图",
    empty: "暂无数据",
    summary: ({ count, highest, lowest }) => `共 ${count} 项，最高 ${highest}，最低 ${lowest}`,
    navigate: "按方向键逐项查看",
    legendMore: (count) => `+${count} 项`,
    seriesSummary: ({ count, series }) => `共 ${count} 项，${series} 条折线`,
    negativeSummary: (count) => `${count} 项为负值`,
    seriesRange: ({ series, highest, lowest }) => `${series}最高 ${highest}，最低 ${lowest}`,
    incomplete: "未完成期",
    incompleteSummary: (label) => `${label} 起为未完成期`,
    referenceSummary: ({ label, value }) => (label ? `${label} ${value}` : `参考线 ${value}`),
    clauseJoiner: "，",
    total: (valueText) => `合计 ${valueText}`,
  },
  en: {
    line: "Line chart",
    column: "Column chart",
    bar: "Bar chart",
    pie: "Pie chart",
    combo: "Column and line chart",
    empty: "No data",
    summary: ({ count, highest, lowest }) => `${count} items, highest ${highest}, lowest ${lowest}`,
    navigate: "Use arrow keys to browse items",
    legendMore: (count) => `+${count} more`,
    seriesSummary: ({ count, series }) => `${count} items, ${series} lines`,
    negativeSummary: (count) => `${count} negative`,
    seriesRange: ({ series, highest, lowest }) => `${series} highest ${highest}, lowest ${lowest}`,
    incomplete: "Incomplete period",
    incompleteSummary: (label) => `incomplete from ${label}`,
    referenceSummary: ({ label, value }) => (label ? `${label} ${value}` : `reference ${value}`),
    clauseJoiner: ", ",
    total: (valueText) => `Total ${valueText}`,
  },
};
