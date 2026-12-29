"use client";

import { useId, useMemo, type PointerEvent as ReactPointerEvent, type PointerEventHandler, type ReactNode } from "react";

import { CHART_TOKENS } from "../chart-theme";
import { formatNumber } from "../format";
import { KeyedCrossfade } from "../primitives/keyed-crossfade";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { CHART_LABEL_CATALOG, type ChartLabels } from "./chart-labels";
import { chartTransitionKey } from "./geometry";
import { LEGEND_BAND } from "./legend";
import { useChartWidth, useMergedChartRefs, type ChartRef } from "./measure";
import { isTouchPointer, useChartKeyboard, type ChartInteractionModel, type ChartKeyboardHandlers } from "./interaction";
import { ChartTooltip, ChartUnitCaption, tooltipAnnouncement, useChartTooltip, type ChartTooltipApi, type ChartTooltipContent } from "./tooltip";
import type { MotionProp } from "../motion-policy";
import type { ChartBaseProps, ChartPoint } from "./types";

/** 悬停时非当前标记的不透明度。 */
export const DIMMED_OPACITY = 0.4;
/** 未完成期:虚线线型;柱 / 条改成浅填充 + 同色虚线描边。 */
export const INCOMPLETE_DASH = "4 3";
export const INCOMPLETE_FILL_OPACITY = 0.4;
/** 有单位标注时图区顶部多留的空间(px)。 */
export const UNIT_CAPTION_SPACE = 14;

export type ChartKind = "line" | "column" | "bar" | "pie" | "combo";

/** 各图共用的运行时状态:宽度、语言、文案、过渡键、悬停。 */
export interface ChartShell {
  width: number;
  locale: string;
  labels: ChartLabels;
  transitionKey: string;
  tip: ChartTooltipApi;
  containerRef: ChartRef;
  /** 提示框 / 摘要用的数值格式。 */
  format: (value: number) => string;
  /** 面积档主色(柱 / 条 / 面积填充):`color` → 色板第一色。 */
  primary: string;
  /** 线条档主色(折线描边 / 数据点 / 端点标记):`color` → 线条档第一色。 */
  strongPrimary: string;
  /** 宿主显式给的单色(`color`):条图有它时全部同色;饼图扇区必须可区分,只认 `colors`。 */
  color: string | undefined;
  /** 面积档色板:柱、扇区、堆叠、面积填充。 */
  palette: readonly string[];
  /** 线条档色板:折线、点、小标记、序列色文字;宿主传 `colors` 时与 `palette` 同一数组(两档共用宿主色)。 */
  strongPalette: readonly string[];
}

/** 两档色板:宿主给了 `colors` 就两档都用它(宿主自己负责细线对比度),否则面积档 / 线条档各取令牌。 */
export function chartPalettes(colors: readonly string[] | undefined): { palette: readonly string[]; strongPalette: readonly string[] } {
  if (colors && colors.length > 0) return { palette: colors, strongPalette: colors };
  return { palette: CHART_TOKENS.series, strongPalette: CHART_TOKENS.seriesStrong };
}

export function useChartShell(props: ChartBaseProps): ChartShell {
  const { data, metricKey, formatValue } = props;
  const [measureRef, width] = useChartWidth();
  const uiLocale = useUiLocale();
  const locale = props.locale ?? uiLocale ?? "zh-CN";
  const labels = useDefaultLabels(CHART_LABEL_CATALOG, props.labels, locale);
  const transitionKey = useMemo(() => chartTransitionKey(metricKey, data), [data, metricKey]);
  const tip = useChartTooltip(transitionKey);
  const containerRef = useMergedChartRefs(measureRef, tip.bindContainer);
  const format = useMemo(() => formatValue ?? ((value: number) => formatNumber(value, { locale })), [formatValue, locale]);
  const { palette, strongPalette } = chartPalettes(props.colors);
  const color = props.color;
  const primary = color ?? palette[0] ?? "currentColor";
  const strongPrimary = color ?? strongPalette[0] ?? "currentColor";
  return useMemo(
    () => ({ width, locale, labels, transitionKey, tip, containerRef, format, primary, strongPrimary, color, palette, strongPalette }),
    [width, locale, labels, transitionKey, tip, containerRef, format, primary, strongPrimary, color, palette, strongPalette],
  );
}

/** 图区顶边:基础边距 + 单位标注带 + 图例带;`legendY` = 图例色块的顶边。 */
export function plotTop(pad: number, captioned: boolean, legend: boolean): { top: number; legendY: number } {
  const caption = captioned ? UNIT_CAPTION_SPACE : 0;
  return { top: pad + caption + (legend ? LEGEND_BAND : 0), legendY: caption + 4 };
}

/** 悬停调暗:有高亮且不是自己 → 0.4。 */
export function dimOpacity(activeIndex: number | null, index: number): number {
  return activeIndex !== null && activeIndex !== index ? DIMMED_OPACITY : 1;
}

export interface PointTooltipExtra {
  /** 该分类在未完成期:副标题行拼上「未完成期」。 */
  incomplete?: boolean;
  /** 次要数值行(堆叠合计、组合图的折线值)。 */
  detail?: string;
}

/** 数据点 → 提示框内容。 */
export function pointTooltip(point: ChartPoint, value: number, shell: ChartShell, unitLabel?: string, extra: PointTooltipExtra = {}): ChartTooltipContent {
  const series = extra.incomplete ? [point.series, shell.labels.incomplete].filter(Boolean).join(" · ") : point.series;
  return { label: point.label, series: series || undefined, valueText: shell.format(value), unitLabel, detailText: extra.detail };
}

/** 读屏摘要的一项:标签 + 值(null = 缺失,不参与最高 / 最低)。 */
export interface SummaryItem {
  label: string;
  value: number | null;
}

interface Extremes {
  highest: SummaryItem & { value: number };
  lowest: SummaryItem & { value: number };
  negatives: number;
}

function extremesOf(items: readonly SummaryItem[]): Extremes | null {
  let highest: (SummaryItem & { value: number }) | null = null;
  let lowest: (SummaryItem & { value: number }) | null = null;
  let negatives = 0;
  for (const item of items) {
    const value = item.value;
    if (value === null) continue;
    if (value < 0) negatives += 1;
    if (!highest || value > highest.value) highest = { label: item.label, value };
    if (!lowest || value < lowest.value) lowest = { label: item.label, value };
  }
  return highest && lowest ? { highest, lowest, negatives } : null;
}

function describeItem(item: SummaryItem & { value: number }, format: (value: number) => string): string {
  return `${item.label} ${format(item.value)}`;
}

/** 某一序列的「最高 / 最低」分句(组合图的折线);没有有效值返回 null。 */
export function seriesRangeSummary(series: string, items: readonly SummaryItem[], format: (value: number) => string, shell: ChartShell): string | null {
  const extremes = extremesOf(items);
  if (!extremes) return null;
  return shell.labels.seriesRange({ series, highest: describeItem(extremes.highest, format), lowest: describeItem(extremes.lowest, format) });
}

/**
 * 读屏摘要:项数 + 最高 / 最低项,有负值时报负值项数;`extras` 里的非空分句依次拼在后面(未完成期、副序列等)。
 * 没有有效值返回 null。
 */
export function chartSummary(items: readonly SummaryItem[], shell: ChartShell, extras: readonly (string | null)[] = []): string | null {
  const extremes = extremesOf(items);
  if (!extremes) return null;
  const { labels, format } = shell;
  const head = labels.summary({ count: items.length, highest: describeItem(extremes.highest, format), lowest: describeItem(extremes.lowest, format) });
  const negative = extremes.negatives > 0 ? labels.negativeSummary(extremes.negatives) : null;
  return [head, negative, ...extras].filter((part): part is string => Boolean(part)).join(labels.clauseJoiner);
}

/** 数据点 → 摘要项。 */
export function summaryItems(data: readonly ChartPoint[], valueOf: (point: ChartPoint) => number | null): SummaryItem[] {
  return data.map((point) => ({ label: point.label, value: valueOf(point) }));
}

/** 未完成期分句;`from` 不在分类里时为 null。 */
export function incompleteSummary(labels: readonly string[], from: number, shell: ChartShell): string | null {
  const label = from >= 0 ? labels[from] : undefined;
  return label === undefined ? null : shell.labels.incompleteSummary(label);
}

export interface ChartSurfaceProps {
  shell: ChartShell;
  kind: ChartKind;
  /** 容器高度(px)。 */
  height: number;
  /** SVG 实际高度;大于 `height` 时图区在容器内纵向滚动(`data-part="chart-scroll"`),不会压到下方内容。 */
  contentHeight?: number;
  /** true → 只画一张空 SVG(`data-part="chart-empty"`,读屏摘要「暂无数据」);卡片的空态由 `ChartCard empty` 负责。 */
  empty: boolean;
  summary: string | null;
  /** 键盘浏览用的交互模型(与指针共用内容来源)。 */
  model: ChartInteractionModel;
  /** 读屏名称;缺省 `unitLabel` → 图类型文案。 */
  "aria-label"?: string;
  /** 右上角单位标注。 */
  unitLabel?: string;
  /** 左上角单位标注(组合图的主轴单位)。 */
  startUnitLabel?: string;
  motion?: MotionProp;
  testId?: string;
  className?: string;
  /** 折线:整张 SVG 按 x 吸附(移动 / 按下都触发),并设 `touch-action: pan-y` 让横向拖动留给图、纵向仍滚页面。 */
  onScrub?: PointerEventHandler<SVGSVGElement>;
  children: ReactNode;
}

const SVG_CLASS = "block overflow-visible outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))]";

interface SurfaceOverlayProps {
  shell: ChartShell;
  height: number;
  unitLabel?: string;
  startUnitLabel?: string;
  summaryId: string;
  summary: string | null;
  hintId: string;
  hint: string | null;
  testId?: string;
}

/** 不参与淡入淡出的浮层:单位标注、提示框、读屏摘要 / 键盘提示、键盘浏览的播报区。 */
function SurfaceOverlay({ shell, height, unitLabel, startUnitLabel, summaryId, summary, hintId, hint, testId }: SurfaceOverlayProps) {
  const { tip } = shell;
  return (
    <>
      {startUnitLabel ? (
        <div className="pointer-events-none absolute left-0 top-0 text-caption leading-none text-ink-faint" data-part="chart-unit-start" data-test-id={testId ? `${testId}-unit-start` : undefined}>
          {startUnitLabel}
        </div>
      ) : null}
      <ChartUnitCaption unitLabel={unitLabel} testId={testId ? `${testId}-unit` : undefined} />
      <ChartTooltip content={tip.content} position={tip.position} containerWidth={shell.width} containerHeight={height} testId={testId ? `${testId}-tooltip` : undefined} />
      {summary ? (
        <p id={summaryId} className="sr-only" data-part="chart-summary">
          {summary}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="sr-only" data-part="chart-hint">
          {hint}
        </p>
      ) : null}
      <p className="sr-only" aria-live="polite" data-part="chart-announce">
        {tip.source === "keyboard" ? tooltipAnnouncement(tip.content) : ""}
      </p>
    </>
  );
}

/** 鼠标离开 / 取消收起提示;触屏不收(点按后手指抬起就会 leave),改由点图外收起。 */
function useLeaveHandler(tip: ChartTooltipApi): (event: ReactPointerEvent<SVGSVGElement>) => void {
  const { hide } = tip;
  return useMemo(
    () => (event: ReactPointerEvent<SVGSVGElement>) => {
      if (!isTouchPointer(event)) hide();
    },
    [hide],
  );
}

function describedBy(entries: readonly (readonly [string, string | null])[]): string | undefined {
  const ids = entries.flatMap(([id, text]) => (text ? [id] : []));
  return ids.length > 0 ? ids.join(" ") : undefined;
}

interface SurfaceSvgProps {
  kind: ChartKind;
  empty: boolean;
  name: string;
  describedBy: string | undefined;
  width: number;
  height: number;
  onScrub?: PointerEventHandler<SVGSVGElement>;
  keyboard: ChartKeyboardHandlers;
  onLeave: (event: ReactPointerEvent<SVGSVGElement>) => void;
  children: ReactNode;
}

function SurfaceSvg({ kind, empty, name, width, height, onScrub, keyboard, onLeave, children, ...rest }: SurfaceSvgProps) {
  const interactive = empty ? {} : { tabIndex: 0, onPointerMove: onScrub, onPointerDown: onScrub, onKeyDown: keyboard.onKeyDown };
  return (
    <svg
      role="img"
      aria-label={name}
      aria-describedby={rest.describedBy}
      data-part={empty ? "chart-empty" : `chart-${kind}`}
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height={height}
      className={onScrub ? `${SVG_CLASS} touch-pan-y` : SVG_CLASS}
      onPointerLeave={onLeave}
      onPointerCancel={onLeave}
      onBlur={keyboard.onBlur}
      {...interactive}
    >
      {empty ? null : children}
    </svg>
  );
}

/** 读屏名称:`aria-label` → `unitLabel` → 图类型文案。 */
function surfaceName(props: ChartSurfaceProps): string {
  return props["aria-label"] ?? props.unitLabel ?? props.shell.labels[props.kind];
}

/** 定高画框;SVG 比容器高时包一层纵向滚动区。 */
function SurfaceFrame({ height, scroll, svg }: { height: number; scroll: boolean; svg: ReactNode }) {
  return (
    <div data-part="chart-frame" className="w-full" style={{ height }}>
      {scroll ? (
        <div data-part="chart-scroll" className="h-full overflow-y-auto overscroll-contain">
          {svg}
        </div>
      ) : (
        svg
      )}
    </div>
  );
}

/**
 * 图的外壳:量宽容器 + 交叉淡入淡出 + 不淡入淡出的浮层(单位标注、提示框、读屏摘要、播报区)。
 * SVG 与容器 1:1(`viewBox="0 0 宽 高"`),`role="img"`,名称取 `aria-label` → `unitLabel` → 图类型。
 * 有数据时 SVG 可聚焦(`tabIndex=0`):方向键逐项高亮,提示框落在标记中心,内容经 `aria-live` 播报。
 */
export function ChartSurface(props: ChartSurfaceProps) {
  const { shell, height, empty } = props;
  const summaryId = useId();
  const hintId = useId();
  const keyboard = useChartKeyboard(shell.tip, props.model);
  const onLeave = useLeaveHandler(shell.tip);
  const summary = empty ? shell.labels.empty : props.summary;
  const hint = empty ? null : shell.labels.navigate;
  const svgHeight = Math.max(height, props.contentHeight ?? height);
  const svg = (
    <SurfaceSvg
      kind={props.kind}
      empty={empty}
      name={surfaceName(props)}
      describedBy={describedBy([[summaryId, summary], [hintId, hint]])}
      width={shell.width}
      height={empty ? height : svgHeight}
      onScrub={props.onScrub}
      keyboard={keyboard}
      onLeave={onLeave}
    >
      {props.children}
    </SurfaceSvg>
  );
  const overlay = (
    <SurfaceOverlay shell={shell} height={height} unitLabel={props.unitLabel} startUnitLabel={props.startUnitLabel} summaryId={summaryId} summary={summary} hintId={hintId} hint={hint} testId={props.testId} />
  );
  const frame = <SurfaceFrame height={height} scroll={!empty && svgHeight > height} svg={svg} />;
  return (
    <div
      ref={shell.containerRef}
      data-test-id={props.testId}
      data-part="chart-surface"
      className={`relative w-full min-w-0 ${props.className ?? ""}`.trim()}
    >
      {/* 换指标 / 换数据代次:旧图定格淡出、新图淡入,锁高不跳;浮层不参与淡入淡出。 */}
      <KeyedCrossfade activeKey={shell.transitionKey} lockHeight motion={props.motion} testId={props.testId ? `${props.testId}-frames` : undefined}>
        {() => frame}
      </KeyedCrossfade>
      {overlay}
    </div>
  );
}
