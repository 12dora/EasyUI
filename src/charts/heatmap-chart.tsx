"use client";

import { useCallback, useId, useMemo, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

import { CHART_TOKENS } from "../chart-theme";
import { resolveUiLocale, type UiLocale } from "../label-locale";
import { useEscapeCapture } from "../primitives/escape-capture";
import { useElementSize, type ElementSize } from "../primitives/use-element-size";
import { useDefaultLabels } from "../use-default-labels";
import { useUiLocale } from "../ui-locale";
import { CHART_LABEL_CATALOG } from "./chart-labels";
import { DIMMED_OPACITY } from "./chart-shell";
import { HEATMAP_LABEL_CATALOG, type HeatmapChartLabels } from "./heatmap-labels";
import { heatmapCols, heatmapColLabel, heatmapLayout, type HeatmapLayout, heatmapLevel, heatmapNextIndex, heatmapTooltipText, heatmapValues, type HeatmapCell } from "./heatmap-model";
import { isTouchPointer, pointerSource } from "./interaction";
import { ChartTooltip, tooltipAnnouncement, useChartTooltip, type ChartInputSource, type ChartTooltipApi, type ChartTooltipContent } from "./tooltip";

export { heatmapLevel, type HeatmapCell, type HeatmapChartLabels };

export interface HeatmapChartProps {
  /** 有值的格子;缺的格子按 0 画(中性底色)。 */
  cells: readonly HeatmapCell[];
  /** 每行的标签,长度 = 行数(如 一…日)。 */
  rowLabels: readonly string[];
  /** 每列的标签;缺省 `"0"` … `"cols-1"`。 */
  colLabels?: readonly string[];
  /** 列数,缺省 24。 */
  cols?: number;
  /** 每隔几列写一个列标签,缺省 3。 */
  colTickStep?: number;
  /** 小格子 / 小字号,用于抽屉等窄处;缺省不画图例(显式给 `legend` 才画)。 */
  compact?: boolean;
  /** 固定总高度(px,含列标签与图例):行高按它撑满(18–40px;紧凑 12–24px);缺省按行数取固定行高。 */
  height?: number;
  /** 提示框:标题 + 数值;缺省 `行标签 列标签` / 千分位数值。 */
  formatTooltip?: (cell: HeatmapCell) => { title: string; value: string };
  /** 读屏摘要(`role="img"` 的名称);缺省「热力图」。 */
  summary?: string;
  /** 图例两端文案;`false` 不画;缺省按语言「少 / 多」(紧凑时缺省不画)。 */
  legend?: { less: string; more: string } | false;
  labels?: Partial<HeatmapChartLabels>;
  locale?: UiLocale;
  testId?: string;
  className?: string;
}

const DEFAULT_COLS = 24;
const DEFAULT_COL_TICK_STEP = 3;
const STEPS = CHART_TOKENS.sequential.length;
/** 焦点环用内缩(`-outline-offset-2`):外扩的环会被 `overflow-auto` 滚动区裁掉。 */
const SURFACE_CLASS = "grid rounded-sm outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--amber))]";
const ACTIVE_CELL_CLASS = "outline outline-2 -outline-offset-2 outline-[rgb(var(--amber))]";

type Activate = (index: number, event: ReactPointerEvent<HTMLElement>, source: ChartInputSource) => void;

interface CellProps {
  index: number;
  row: number;
  col: number;
  value: number;
  level: number;
  height: number;
  /** 提示框没开 = `idle`;开着时当前格 `active`,其余 `dimmed`。 */
  state: "idle" | "dimmed" | "active";
  keyboard: boolean;
  activate: Activate;
  testId?: string;
}

function HeatCell({ index, row, col, value, level, height, state, keyboard, activate, testId }: CellProps) {
  const open = (event: ReactPointerEvent<HTMLElement>): void => activate(index, event, pointerSource(event));
  const classes = ["rounded-sm", level === 0 ? "bg-paper-deep" : "", state === "active" && keyboard ? ACTIVE_CELL_CLASS : ""].filter(Boolean).join(" ");
  return (
    <div
      className={classes}
      style={{ height, opacity: state === "dimmed" ? DIMMED_OPACITY : 1, background: level === 0 ? undefined : CHART_TOKENS.sequential[level - 1] }}
      onPointerEnter={open}
      onPointerMove={open}
      onPointerDown={open}
      data-part="heatmap-cell"
      data-mark-index={index}
      data-row={row}
      data-col={col}
      data-value={value}
      data-level={level}
      data-test-id={testId}
    />
  );
}

interface LegendProps {
  less: string;
  more: string;
  testId?: string;
}

function Legend({ less, more, testId }: LegendProps) {
  return (
    <div className="mt-auto flex shrink-0 items-center justify-end gap-1 pt-2 text-caption text-ink-faint" aria-hidden="true" data-part="heatmap-legend" data-test-id={testId}>
      <span className="mr-1">{less}</span>
      <span className="h-2.5 w-3 rounded-sm bg-paper-deep" />
      {CHART_TOKENS.sequential.map((color, index) => (
        <span key={index} className="h-2.5 w-3 rounded-sm" style={{ background: color }} />
      ))}
      <span className="ml-1">{more}</span>
    </div>
  );
}

interface Interaction {
  activate: Activate;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  onBlur: () => void;
  onLeave: (event: ReactPointerEvent<HTMLDivElement>) => void;
}

/** 指针 / 触屏 / 键盘三条路径共用 `contentOf`;键盘把提示框放在格子中心。 */
function useHeatmapInteraction(tip: ChartTooltipApi, rows: number, cols: number, contentOf: (index: number) => ChartTooltipContent): Interaction {
  const { show, hide } = tip;
  useEscapeCapture(tip.activeIndex !== null, hide);
  const activate: Activate = (index, event, source) => show(event, contentOf(index), index, source);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next = heatmapNextIndex(event.key, tip.activeIndex, rows, cols);
    if (next === null) return;
    event.preventDefault();
    const target = event.currentTarget.querySelector(`[data-mark-index="${next}"]`);
    target?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    const rect = (target ?? event.currentTarget).getBoundingClientRect();
    show({ clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }, contentOf(next), next, "keyboard");
  };
  const onBlur = (): void => {
    if (tip.source === "keyboard") hide();
  };
  const onLeave = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!isTouchPointer(event)) hide();
  };
  return { activate, onKeyDown, onBlur, onLeave };
}

function stateOf(tip: ChartTooltipApi, index: number): CellProps["state"] {
  if (tip.activeIndex === null) return "idle";
  return tip.activeIndex === index ? "active" : "dimmed";
}

interface GridProps {
  rowLabels: readonly string[];
  colLabels?: readonly string[];
  cols: number;
  colTickStep: number;
  values: readonly number[];
  max: number;
  layout: HeatmapLayout;
  tip: ChartTooltipApi;
  interaction: Interaction;
  name: string;
  hintId: string;
  testId?: string;
}

/** 可聚焦的网格(`role="img"`,与 SVG 图同一套读屏约定):列标签行 + 每行的行标签与格子。 */
function HeatGrid({ rowLabels, colLabels, cols, colTickStep, values, max, layout, tip, interaction, name, hintId, testId }: GridProps) {
  const rows = rowLabels.length;
  return (
    <div
      role="img"
      tabIndex={rows > 0 ? 0 : undefined}
      aria-label={name}
      aria-describedby={rows > 0 ? hintId : undefined}
      className={SURFACE_CLASS}
      style={layout.gridStyle}
      onKeyDown={interaction.onKeyDown}
      onBlur={interaction.onBlur}
      onPointerLeave={interaction.onLeave}
      data-part="heatmap-grid"
      data-rows={rows}
      data-cols={cols}
      data-test-id={testId ? `${testId}-grid` : undefined}
    >
      <span aria-hidden="true" />
      {Array.from({ length: cols }, (_, col) => (
        <span key={col} aria-hidden="true" className="whitespace-nowrap text-caption leading-4 text-ink-faint" data-part="heatmap-col-label" data-col={col}>
          {heatmapColLabel(col, colTickStep, colLabels)}
        </span>
      ))}
      {rowLabels.map((rowLabel, row) => (
        <div key={row} className="contents">
          <span aria-hidden="true" className="self-center whitespace-nowrap text-caption text-ink-soft" data-part="heatmap-row-label" data-row={row}>
            {rowLabel}
          </span>
          {Array.from({ length: cols }, (_, col) => {
            const index = row * cols + col;
            const value = values[index] ?? 0;
            return (
              <HeatCell
                key={col}
                index={index}
                row={row}
                col={col}
                value={value}
                level={heatmapLevel(value, max, STEPS)}
                height={layout.rowPx}
                state={stateOf(tip, index)}
                keyboard={tip.source === "keyboard"}
                activate={interaction.activate}
                testId={testId ? `${testId}-cell` : undefined}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

interface AnnounceProps {
  hint: string | null;
  hintId: string;
  tip: ChartTooltipApi;
}

/** 读屏用:键盘提示(`hint` 为 null 时不写)与键盘浏览的播报区。 */
function Announce({ hint, hintId, tip }: AnnounceProps) {
  return (
    <>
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

interface GridData {
  rows: number;
  cols: number;
  values: number[];
  max: number;
}

/** 行 × 列的值与最大值;`cols` 非有限数(NaN / Infinity)按缺省列数。 */
function useGridData(props: HeatmapChartProps): GridData {
  const { cells, rowLabels } = props;
  const cols = heatmapCols(props.cols, DEFAULT_COLS);
  const rows = rowLabels.length;
  const values = useMemo(() => heatmapValues(cells, rows, cols), [cells, rows, cols]);
  const max = useMemo(() => Math.max(0, ...values), [values]);
  return { rows, cols, values, max };
}

/** 量宽 + 提示框容器共用一个 ref。 */
function useHostRef(tip: ChartTooltipApi): { ref: (element: HTMLDivElement | null) => void; size: ElementSize } {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const size = useElementSize(node);
  const { bindContainer } = tip;
  const ref = useCallback(
    (element: HTMLDivElement | null) => {
      setNode(element);
      bindContainer(element);
    },
    [bindContainer],
  );
  return { ref, size };
}

/** 图例:`false` 不画;缺省按语言文案(紧凑时缺省不画)。 */
function resolveLegend(legend: HeatmapChartProps["legend"], compact: boolean, labels: HeatmapChartLabels): { less: string; more: string } | null {
  if (legend === false) return null;
  return legend ?? (compact ? null : labels);
}

interface CellContentInput {
  index: number;
  cols: number;
  values: readonly number[];
  rowLabels: readonly string[];
  colLabels?: readonly string[];
  locale: UiLocale;
  formatTooltip?: HeatmapChartProps["formatTooltip"];
}

/** 某一格的提示框内容(标题 + 数值)。 */
function cellContent({ index, cols, values, rowLabels, colLabels, locale, formatTooltip }: CellContentInput): ChartTooltipContent {
  const cell: HeatmapCell = { row: Math.floor(index / cols), col: index % cols, value: values[index] ?? 0 };
  const text = heatmapTooltipText({ cell, rowLabels, colLabels, locale, formatTooltip });
  return { label: text.title, valueText: text.value };
}

/** `testId` 存在时追加后缀(子部件的 testId)。 */
function suffixed(testId: string | undefined, suffix: string): string | undefined {
  return testId ? `${testId}-${suffix}` : undefined;
}

function rootClass(className: string | undefined): string {
  return `relative flex min-w-0 flex-col ${className ?? ""}`.trim();
}

function rootStyle(height: number | undefined): { height: number } | undefined {
  return height === undefined ? undefined : { height };
}

/**
 * 热力格:行 × 列的网格(周几 × 小时等),色深 = 值占最大值的比例,取 `CHART_TOKENS.sequential` 的 7 档色阶,
 * 0 值是中性底色(不是最浅一档)。格子随容器宽度伸缩,窄于每格 14px(紧凑 10px)时横向滚动;
 * 给了 `height` 而行放不下时,网格在框内纵向滚动(图例留在框底),不溢出到下方内容。
 * 指针 / 触屏 / 键盘(方向键、Home / End,Esc 收起)都走同一个 `ChartTooltip`;悬停时其余格子调暗。
 */
export function HeatmapChart(props: HeatmapChartProps) {
  const { rowLabels, colLabels, compact = false, height, testId } = props;
  const { rows, cols, values, max } = useGridData(props);
  const labels = useDefaultLabels(HEATMAP_LABEL_CATALOG, props.labels, props.locale);
  const hint = useDefaultLabels(CHART_LABEL_CATALOG, undefined, props.locale).navigate;
  const locale = resolveUiLocale(props.locale, useUiLocale());
  const tip = useChartTooltip(`heat:${rows}x${cols}:${max}:${values.join(",")}`);
  const { ref, size } = useHostRef(tip);
  const legend = resolveLegend(props.legend, compact, labels);
  const layout = heatmapLayout({ rowLabels, cols, compact, height, legend: legend !== null });
  const contentOf = (index: number): ChartTooltipContent => cellContent({ index, cols, values, rowLabels, colLabels, locale, formatTooltip: props.formatTooltip });
  const interaction = useHeatmapInteraction(tip, rows, cols, contentOf);
  const hintId = useId();
  return (
    <div ref={ref} className={rootClass(props.className)} style={rootStyle(height)} data-part="heatmap-chart" data-compact={compact ? "true" : undefined} data-test-id={testId}>
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain" data-part="heatmap-scroll">
        <HeatGrid
          rowLabels={rowLabels}
          colLabels={colLabels}
          cols={cols}
          colTickStep={props.colTickStep ?? DEFAULT_COL_TICK_STEP}
          values={values}
          max={max}
          layout={layout}
          tip={tip}
          interaction={interaction}
          name={props.summary ?? labels.heatmap}
          hintId={hintId}
          testId={testId}
        />
      </div>
      {legend ? <Legend less={legend.less} more={legend.more} testId={suffixed(testId, "legend")} /> : null}
      <ChartTooltip content={tip.content} position={tip.position} containerWidth={size.width} containerHeight={size.height} testId={suffixed(testId, "tooltip")} />
      <Announce hint={rows > 0 ? hint : null} hintId={hintId} tip={tip} />
    </div>
  );
}
