/**
 * `@easy-enterprise/ui/charts` 公共类型(纯类型,无运行时代码)。
 *
 * 约定:轴从 0 线起,负值真实绘制(柱向下、条向左、折线到 0 线以下)并进读屏摘要;饼图份额不能为负,按 0。
 * 选用扩展:面积(`LineChart area`)、未完成期虚线(`incompleteFrom`)、堆叠(`stacked`)、
 * 色阶填充(`ramp`)、柱线双轴(`ComboChart`)、热力格(`HeatmapChart`)。分组柱、散点仍留在宿主图表库(见 docs/CHARTS.md)。
 */
import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import type { ChartLabels } from "./chart-labels";

/** 一个数据点。 */
export interface ChartPoint {
  /** 分类标签(折线 / 柱 / 条的 x 或行名,饼图的扇区名)。 */
  label: string;
  /**
   * `null` / NaN / ±Infinity = 缺失:折线断开,柱 / 条 / 饼按 0。负值真实绘制、真实播报;
   * 只有饼图按 0(不画扇区,图例保留)。`data-point-value` 总是原值。
   */
  value: number | null;
  /**
   * 序列名。`LineChart` 同 `label`、不同 `series` 的点各成一条线(共用 x 轴);`ColumnChart` 不堆叠时按它给柱取色
   * (每个点仍是一根柱);`stacked` 时同 `label` 的点按它叠成一根柱 / 一行条。有两个及以上序列时图上方出图例。
   */
  series?: string;
}

/** y 轴刻度风格:金额(万 / 亿 · K / M)、整数计数、普通数值。 */
export type ChartValueScale = "money" | "integer" | "number";

/**
 * 色阶填充:`sequential` 按值由浅到深(`CHART_TOKENS.sequential`);`ordinal` 按分类在 `data` 里的先后由浅到深
 * (同一组顺序色阶,用于账龄 0-30 / 31-60 / … 这类有序分档,与值大小无关);
 * `diverging` 负值 / 正值各一组色、0 为中点色(`CHART_TOKENS.diverging`)。
 */
export type ChartRamp = "sequential" | "ordinal" | "diverging";

/** 各图共用的 props。 */
export interface ChartBaseProps {
  data: readonly ChartPoint[];
  /** 画布高度(px),默认 `CHART_HEIGHT`(240),与 `ChartCard` 对齐;`BarChart` 默认按行数自适应。 */
  height?: number;
  /** 读屏名称;缺省 `unitLabel` → 图类型文案(`labels.line` 等)。 */
  "aria-label"?: string;
  /** 单位 / 指标短标注:显示在图右上,并拼进提示框数值。 */
  unitLabel?: string;
  /** 提示框数值格式化;缺省 `formatNumber`。 */
  formatValue?: (value: number) => string;
  /** y 轴刻度风格,缺省 `number`。 */
  valueScale?: ChartValueScale;
  /** 文案 / 数字 / 刻度语言;缺省取 `UiLocaleProvider`。 */
  locale?: UiLocale;
  /** 指标标识:与数据一起决定淡入淡出的 key,切换指标时旧图淡出、新图淡入。 */
  metricKey?: string;
  /**
   * 序列色(CSS 颜色串,如 `rgb(var(--action))`)。缺省:柱 / 扇区 / 面积填充用面积档 `CHART_TOKENS.series`,
   * 折线 / 点 / 小标记用线条档 `CHART_TOKENS.seriesStrong`;传了本项则两档都用它(细线对比度由宿主负责)。
   */
  colors?: readonly string[];
  /** 单序列主色(折线 / 柱 / 条全部同色,两档共用);饼图不认,扇区按 `colors` 取色。 */
  color?: string;
  /** 换指标时的淡入淡出;"none" 直接替换。缺省跟随 `MotionPolicy`,系统减少动态总是优先。 */
  motion?: MotionProp;
  /** 量宽容器的 `data-test-id`;图例 `${testId}-legend`;数据点带 `data-point-label` / `data-point-value`。 */
  testId?: string;
  className?: string;
  /** 读屏名称 / 摘要文案,缺省取 `CHART_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<ChartLabels>;
}

/**
 * 参考线(目标、及格线、均值、事件):`value` = 数值轴上的一条线(折线 / 柱图水平、条图竖直),
 * `category` = 分类轴上某个分类处的一条线(取分类标签,找不到不画)。虚线、`CHART_TOKENS.reference` 色,
 * 可带标签;读屏摘要逐条报出。数值参考线总落在轴范围内(轴会为它延伸)。
 */
export type ChartReference = { value: number; label?: string } | { category: string; label?: string };

/** 有数值轴的图(折线 / 柱 / 条)共用:参考线与数值轴范围。 */
export interface ChartValueAxisProps {
  /** 参考线,可多条。 */
  references?: readonly ChartReference[];
  /**
   * 数值轴固定范围 `[下限, 上限]`(如比率 `[0, 100]`):刻度在范围内按「好看」步长取,不再按数据自动定上沿。
   * 数据或参考线超出时轴向外延伸,不裁数据。柱 / 条从 0 起画,下限高于 0 时按 0。
   */
  valueDomain?: readonly [number, number];
}

/** 有刻度文字的数值轴(折线 / 柱):刻度格式化。 */
export interface ChartTickFormatProps {
  /** 数值轴刻度文字(如 `mm:ss` 时长、`%`);缺省按 `valueScale`。左侧留白按格式化后的文字宽度算。提示框仍用 `formatValue`。 */
  formatTick?: (value: number) => string;
}

/** 时间序图的「未完成期」:从这个分类标签起(含)画成虚线 / 浅色,图例与提示框标注「未完成期」。 */
export interface ChartIncompleteProps {
  /** 第一个未完成期的分类标签(如当月 `"2025-06"`);找不到该标签时不标注。 */
  incompleteFrom?: string;
}

/**
 * 分类轴刻度文字:返回该分类显示的文字,`null` = 该分类不写(如日序列只在月初返回 `10月`)。
 * 只决定写什么;写出来的标签仍按宽度自动抽样,互相不重叠。提示框总给完整标签。
 */
export type ChartCategoryTick = (label: string, index: number, labels: readonly string[]) => string | null;

/** 有分类轴的图(折线 / 柱 / 组合图)。 */
export interface ChartCategoryAxisProps {
  /** 分类轴刻度文字;缺省:日 / 月 / 季标签紧凑书写(年初写年份),其余原样,按宽度自动抽样。 */
  categoryTick?: ChartCategoryTick;
}

/**
 * 折线图。`data` 里有两个及以上 `series` 时为多序列:按 `series` 首次出现顺序各画一条线、取线条档色板色
 * (不认 `color`),分类按 `label` 首次出现顺序,上方出图例,提示框列出该分类上各序列的值。
 */
export interface LineChartProps extends ChartBaseProps, ChartIncompleteProps, ChartValueAxisProps, ChartTickFormatProps, ChartCategoryAxisProps {
  /** `value: null` 时是否连线跨过去;缺省 false(断开)。 */
  connectNulls?: boolean;
  /** 面积图:折线下方到 0 线填浅色(同一套轴、提示框与键盘浏览);`valueDomain` 不含 0 时填到轴下沿。只用于单序列,多序列不填色。 */
  area?: boolean;
}

export interface ColumnChartProps extends ChartBaseProps, ChartIncompleteProps, ChartValueAxisProps, ChartTickFormatProps, ChartCategoryAxisProps {
  /** 同 `label` 的点按 `series` 叠成一根柱(正值向上、负值向下各自成堆),提示框带分类合计。 */
  stacked?: boolean;
  /** 按值(`sequential` / `diverging`)或按分类顺序(`ordinal`)取色阶色;`stacked` 时不认(各段按序列取色)。 */
  ramp?: ChartRamp;
}

/** 横向条图:`height` 缺省 `barChartHeight(分类数)`,自己撑高,不要塞进 240px 的卡片。 */
export interface BarChartProps extends ChartBaseProps, ChartValueAxisProps {
  /** 同 `label` 的点按 `series` 叠成一行(正值向右、负值向左),提示框带分类合计。 */
  stacked?: boolean;
  /** 按值(`sequential` / `diverging`)或按分类顺序(`ordinal`)取色阶色;`stacked` 时不认。 */
  ramp?: ChartRamp;
}

/** 柱线组合图的折线序列(右侧副轴)。 */
export interface ComboLineSeries {
  /** 折线数据,按 `label` 对到柱的分类上;缺的分类断开。分类只由柱 `data` 定义:对不上的点不画,柱为空时整张图为空。 */
  data: readonly ChartPoint[];
  /** 序列名:图例、提示框、读屏摘要。 */
  label: string;
  /** 副轴单位,显示在图右上。 */
  unitLabel?: string;
  valueScale?: ChartValueScale;
  formatValue?: (value: number) => string;
  /** 折线色;缺省色板第二色。 */
  color?: string;
  /**
   * 副轴固定范围(同 `LineChart`:可不含 0,数据超出时延伸)。给了就不再与主轴网格对齐;
   * 缺省按数据取含 0 的刻度并与主轴网格对齐。
   */
  valueDomain?: readonly [number, number];
  /** 副轴刻度文字(如 `%`);缺省按 `valueScale`。右侧留白按格式化后的文字宽度算。提示框仍用 `formatValue`。 */
  formatTick?: (value: number) => string;
}

/**
 * 柱线组合图:柱(`data`,左轴,`unitLabel` 显示在左上)+ 折线(`line`,右侧副轴,自己的单位)。
 * 副轴刻度缺省与主轴网格对齐(`line.valueDomain` 给了则按折线规则独立取刻度);提示框同时给出两个序列的值。
 */
export interface ComboChartProps extends ChartBaseProps, ChartIncompleteProps, ChartTickFormatProps, ChartCategoryAxisProps {
  /** 柱序列名(图例 / 提示框)。 */
  seriesLabel: string;
  line: ComboLineSeries;
  /** 主轴(柱)固定范围(同 `ColumnChart`:柱从 0 起画,范围总包含 0)。`formatTick` 定主轴刻度文字。 */
  valueDomain?: readonly [number, number];
}

export interface PieChartProps extends ChartBaseProps {
  /** 内半径占外半径的比例 0–1,缺省 0.5(环形);0 = 实心饼。 */
  innerRadius?: number;
}

/** 提示框里的一行序列值(多序列折线)。 */
export interface ChartTooltipRow {
  series: string;
  valueText: string;
  /** 序列色(行首线段色块)。 */
  color?: string;
}

/** 提示框内容(`x` / `y` 是相对图容器的 CSS 像素)。 */
export interface ChartTooltipState {
  x: number;
  y: number;
  /** 未截断的完整分类标签。 */
  label: string;
  /** 副标题行:序列名,未完成期时拼上「未完成期」。 */
  series?: string;
  valueText: string;
  unitLabel?: string;
  /** 次要数值行:饼图份额("42.5%")、堆叠合计("合计 300")、组合图的折线值。 */
  detailText?: string;
  /** 多序列折线:该分类上各序列的值(按序列顺序,缺失的序列不列);有它时取代单值行,`valueText` 为各行拼接。 */
  rows?: readonly ChartTooltipRow[];
}
