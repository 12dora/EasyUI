"use client";

import type { ReactNode } from "react";

import { formatNumber, toFiniteNumber, type NumericInput } from "../format";
import { formatDate, type DateInput } from "../format-date";
import { useDefaultLabels } from "../use-default-labels";
import { Icon } from "../icons/icon";
import { HoverCard } from "./hover-card";
import { METRIC_VALUE_LABEL_CATALOG, type MetricValueLabels } from "./metric-value-labels";
import { barMax, formatMetric, metricTone, type MetricFormat, type MetricSense, type MetricThresholds } from "./metric-value-model";
import { ProgressBar } from "./progress-bar";

export type { MetricSense, MetricThresholds } from "./metric-value-model";

export { METRIC_VALUE_LABEL_CATALOG, type MetricValueLabels } from "./metric-value-labels";

/** `percent` 输入是比值(`0.123` → `12.3%`);`number` 固定小数位(缺省 2);`integer` 0 位。 */
export type { MetricFormat } from "./metric-value-model";

export interface MetricValueProps {
  /** 指标值;缺失或无法解析时显示 `fallback`。 */
  value: NumericInput;
  format?: MetricFormat;
  /** 小数位:percent 1、number 2、integer 0。 */
  decimals?: number;
  /** 单位,淡色小字接在数字后。 */
  unit?: ReactNode;
  /**
   * 指标方向,缺省 `higher`。影响好坏色调(见 `thresholds`);显式传入时读屏会念出「越高 / 越低越好」。
   * 色调永远是第二通道:数字始终可见,条长表达大小。
   */
  sense?: MetricSense;
  /** 数字下方的 2px 细条;percent 以 1 为满值,其余格式必须给 `max`。 */
  bar?: boolean | { max?: number };
  /** 好坏分界;不传则细条只有中性色,`best` 时为 evergreen。 */
  thresholds?: MetricThresholds;
  /** 同组里最优:数字加粗、细条 evergreen、数字后一枚勾(不是徽标)。 */
  best?: boolean;
  /** 当前选用:数字前一枚实心点;读屏念「当前选用」。 */
  current?: boolean;
  /** 样本量。 */
  sample?: number | null;
  /** 统计日期(按业务时区取日)。 */
  asOf?: DateInput;
  /** 来源 / 口径补充,只在说明里出现。 */
  source?: ReactNode;
  /**
   * 样本量 / 日期 / 来源的呈现:`hover`(缺省,悬停或聚焦出浮层,读屏经 aria-describedby 念出)/ `caption`(数字下方一行小字)。
   * hover 只在有样本 / 日期 / 来源时才给触发点 Tab 停靠:一张表里只在主指标列传这些,其余列不传,避免每格一个 Tab 停靠。
   * 放进 `FieldSelect` 的选项 `meta` 时不要传样本 / 日期 / 来源(或用 `caption`):选项是 listbox 项,里面不能再有可聚焦触发点和浮层。
   */
  meta?: "hover" | "caption";
  /** 对齐:`end`(缺省,表格数值列右对齐)/ `start`。 */
  align?: "start" | "end";
  /** 业务时区,缺省 Asia/Shanghai。 */
  timeZone?: string;
  /** 空值占位,缺省「—」。 */
  fallback?: string;
  /** 缺省取 `METRIC_VALUE_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<MetricValueLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: string;
  className?: string;
  testId?: string;
}

/** 样本量 + 日期(读屏与说明共用)。 */
function detailFacts(props: MetricValueProps, labels: MetricValueLabels): string[] {
  const facts: string[] = [];
  const sample = toFiniteNumber(props.sample);
  if (sample !== null) facts.push(labels.sample(formatNumber(sample, { decimals: 0 })));
  const date = formatDate(props.asOf, { timeZone: props.timeZone, fallback: "" });
  if (date) facts.push(date);
  return facts;
}

/**
 * 读屏补充:强调态与方向(仅显式传 `sense`)。样本 / 日期不在这里重复:hover 模式由 HoverCard 的
 * `aria-describedby` 念出,caption 模式本来就是可见文字。
 */
function speech(props: MetricValueProps, labels: MetricValueLabels): string {
  const parts: string[] = [];
  if (props.current) parts.push(labels.current);
  if (props.best) parts.push(labels.best);
  if (props.sense) parts.push(props.sense === "lower" ? labels.lowerBetter : labels.higherBetter);
  return parts.length ? `${labels.separator}${parts.join(labels.separator)}` : "";
}

function CheckGlyph() {
  return (
    <span data-part="metric-best-glyph" className="inline-flex text-evergreen-ink">
      <Icon glyph="check" size={14} />
    </span>
  );
}

function CurrentDot() {
  return <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-action" data-part="metric-current-dot" />;
}

interface MainProps {
  text: string;
  props: MetricValueProps;
  speech: string;
}

/** 数字行的内容(当前点、数字、单位、最优勾、读屏补充);外层 span 由调用方给,好让 HoverCard 直接挂 ref。 */
function MetricMainContent({ text, props, speech: sr }: MainProps) {
  return (
    <>
      {props.current ? <CurrentDot /> : null}
      <span data-part="metric-number" className={props.best || props.current ? "font-semibold text-ink" : "text-ink"}>
        {text}
      </span>
      {props.unit ? (
        <span data-part="metric-unit" className="text-caption text-ink-faint">
          {props.unit}
        </span>
      ) : null}
      {props.best ? <CheckGlyph /> : null}
      {sr ? (
        <span className="sr-only" data-part="metric-sr">
          {sr}
        </span>
      ) : null}
    </>
  );
}

function detailNode(facts: string[], source: ReactNode): ReactNode {
  const hasSource = source !== undefined && source !== null && source !== false && source !== "";
  if (facts.length === 0 && !hasSource) return null;
  return (
    <span data-part="metric-detail" className="tabular-nums">
      {facts.join(" · ")}
      {facts.length > 0 && hasSource ? " · " : null}
      {hasSource ? source : null}
    </span>
  );
}

/**
 * 指标值:数字(比值 / 数值 + 单位)+ 可选 2px 细条 + 样本量与日期。
 * 用于「同一指标在多个对象间比较」(模型正确率、完成率、重大错误率),表格里经 `metricColumn` 使用。
 * `sense` 区分越高越好 / 越低越好;`best` / `current` 是强调态,没有徽标;数字等宽、表格里右对齐。
 */
export function MetricValue(props: MetricValueProps) {
  const labels = useDefaultLabels(METRIC_VALUE_LABEL_CATALOG, props.labels, props.locale);
  const number = toFiniteNumber(props.value);
  if (number === null) return <MetricEmpty text={props.fallback} testId={props.testId} />;
  const format = props.format ?? "percent";
  const facts = detailFacts(props, labels);
  const detail = detailNode(facts, props.source);
  const main = (
    <span data-part="metric-main" className="inline-flex items-center gap-1">
      <MetricMainContent text={formatMetric(number, format, props.decimals)} props={props} speech={speech(props, labels)} />
    </span>
  );
  return (
    <span {...rootAttributes(props)}>
      {props.meta === "caption" ? main : <HoverCard content={detail} openDelay={300}>{main}</HoverCard>}
      <MetricBar number={number} max={barMax(props.bar, format)} props={props} />
      {props.meta === "caption" && detail ? <MetricCaption>{detail}</MetricCaption> : null}
    </span>
  );
}

function MetricEmpty({ text, testId }: { text: string | undefined; testId: string | undefined }) {
  return (
    <span data-part="metric-empty" className="text-ink-faint" data-test-id={testId}>
      {text ?? "—"}
    </span>
  );
}

function MetricCaption({ children }: { children: ReactNode }) {
  return (
    <span data-part="metric-caption" className="text-caption text-ink-faint">
      {children}
    </span>
  );
}

/** 根节点属性:data-* 状态位与布局类。 */
function rootAttributes(props: MetricValueProps) {
  const alignClass = (props.align ?? "end") === "end" ? "items-end" : "items-start";
  return {
    "data-part": "metric-value",
    "data-sense": props.sense ?? "higher",
    "data-best": props.best ? "" : undefined,
    "data-current": props.current ? "" : undefined,
    "data-test-id": props.testId,
    className: `inline-flex min-w-0 flex-col gap-1 whitespace-nowrap tabular-nums ${alignClass} ${props.className ?? ""}`.trim(),
  };
}

function MetricBar({ number, max, props }: { number: number; max: number | null; props: MetricValueProps }) {
  if (max === null) return null;
  const tone = metricTone(number, props.sense ?? "higher", props.thresholds, Boolean(props.best));
  return (
    // 轨道定长(不随数字宽度伸缩):同一列 / 同一表里的条一样长、端点对齐，长短只表示数值。宿主可用 --easy-metric-bar-width 统一改。
    <span data-part="metric-bar" aria-hidden="true" className="block w-[var(--easy-metric-bar-width,4rem)] max-w-full">
      <ProgressBar value={number} max={max} size="xs" tone={tone} motion="none" />
    </span>
  );
}
