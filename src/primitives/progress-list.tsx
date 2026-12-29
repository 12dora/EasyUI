"use client";

import { useId, type CSSProperties, type ReactNode } from "react";

import { resolveUiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { DOT_TONE } from "./list-row-leading";
import { StackBar, type ProgressBarSize, type ProgressBarTween } from "./progress-bar";
import { PROGRESS_LIST_LABEL_CATALOG, type ProgressListLabels, type ProgressListStatus } from "./progress-list-labels";
import {
  STATUS_DOT_TONE,
  progressListActive,
  progressListColumns,
  progressListIndeterminate,
  progressListMax,
  progressListSegments,
  progressListTemplate,
  progressRowText,
  type ProgressListColumns,
  type ProgressListItem,
  type ProgressListValueDisplay,
  type ProgressRowText,
} from "./progress-list-model";

export type { ProgressListLabels, ProgressListStatus } from "./progress-list-labels";
export type { ProgressListColumns, ProgressListItem, ProgressListRate, ProgressListValueDisplay, ProgressRowText } from "./progress-list-model";

export type ProgressListSize = "md" | "sm";

export interface ProgressListProps {
  /** 各阶段 / 各项,一项一行。 */
  items: readonly ProgressListItem[];
  /** 总体行,排在最前、字重加粗、下面一条分隔线;与各行同一套列。 */
  summary?: Omit<ProgressListItem, "key"> & { key?: string };
  /** md(缺省,卡片 / 页面)/ sm(侧栏、表格展开行):行距、字号、轨道高度一起变。 */
  size?: ProgressListSize;
  labels?: Partial<ProgressListLabels>;
  /** 文案语言;缺省跟随 `UiLocaleProvider`。 */
  locale?: string;
  /** 首次出现时轨道的生长动效覆盖;"none" 关闭。 */
  motion?: MotionProp;
  /** 行内数值槽:`"counts"`(缺省)显示「done / total」;`"percent"` 只显示百分比(向下取整、等宽数字,总数未知时留空;读屏名同步改成百分比)。宿主不必再改写 `labels.counts`。 */
  valueDisplay?: ProgressListValueDisplay;
  /** 轨道数值变化的补间:`"state"`(缺省)短缓出;`"stream"` 线性长补间,给 1–2 s 轮询来的进度(传输 / 导入)用,画面连续前进。 */
  tween?: ProgressBarTween;
  /** 运行中(`status="running"`、进度已知、未完成)的行,已填部分上扫一道淡色光带;缺省开,传 `false` 关闭。无动效时本来就不画。 */
  animateRunning?: boolean;
  /** 列表读屏名,缺省 `labels.list`(「处理进度」)。 */
  "aria-label"?: string;
  className?: string;
  testId?: string;
}

/** 桌面网格在容器宽 ≥ 42rem 时启用;更窄时每行堆叠(行名 + 计数 / 轨道 / 速率 · 剩余 · 状态)。 */
const SIZE_CLASS: Record<ProgressListSize, { row: string; text: string; meta: string; bar: ProgressBarSize }> = {
  md: { row: "py-2.5", text: "text-body", meta: "text-caption @2xl:text-body", bar: "md" },
  sm: { row: "py-1.5", text: "text-caption", meta: "text-caption", bar: "xs" },
};

/** 窄宽时的次序(flex-wrap):行名、计数一行,轨道整行,其余一行;桌面网格按 DOM 次序。 */
const CELL = {
  label: "order-1 min-w-0 flex-1 truncate @2xl:order-none",
  counts: "order-2 shrink-0 tabular-nums text-ink @2xl:order-none @2xl:text-right",
  bar: "order-3 basis-full @2xl:order-none",
  meta: "order-4 tabular-nums text-ink-soft @2xl:order-none",
} as const;

interface RowProps {
  item: ProgressListItem;
  text: ProgressRowText;
  columns: ProgressListColumns;
  size: ProgressListSize;
  summary: boolean;
  hintId: string;
  motion?: MotionProp;
  tween?: ProgressBarTween;
  animateRunning: boolean;
  testId?: string;
}

function StatusCell({ status, text, size }: { status: ProgressListStatus | undefined; text: string | null; size: ProgressListSize }) {
  if (!status || !text) return <span data-part="status" className="hidden @2xl:block" />;
  const tone = STATUS_DOT_TONE[status];
  return (
    <span data-part="status" data-status={status} className={`${CELL.meta} ${SIZE_CLASS[size].meta} inline-flex min-w-0 items-center gap-1.5`} title={text}>
      <span aria-hidden="true" data-part="status-dot" data-tone={tone} className={`size-2 shrink-0 rounded-full ${DOT_TONE[tone]}`} />
      <span className="min-w-0 truncate">{text}</span>
    </span>
  );
}

/** 有这一列、但本行没有值时留一个空格子(桌面网格对齐),窄宽时隐藏。 */
function MetaCell({ part, value, show, size }: { part: string; value: string | null; show: boolean; size: ProgressListSize }) {
  if (!show) return null;
  if (!value) return <span data-part={part} className="hidden @2xl:block" />;
  return (
    <span data-part={part} className={`${CELL.meta} ${SIZE_CLASS[size].meta} @2xl:text-right`}>
      {value}
    </span>
  );
}

function rowAria(item: ProgressListItem, text: ProgressRowText, hintId: string | undefined) {
  const known = item.total !== null && item.total > 0 && !progressListIndeterminate(item);
  return {
    role: "progressbar",
    "aria-label": text.name,
    "aria-valuemin": known ? 0 : undefined,
    "aria-valuemax": known ? item.total ?? undefined : undefined,
    "aria-valuenow": known ? Math.min(item.done, item.total ?? item.done) : undefined,
    "aria-valuetext": text.valueText || undefined,
    "aria-describedby": hintId,
  } as const;
}

function RowMain({ item, text, columns, size, summary, hintId, motion, tween, animateRunning, testId }: RowProps) {
  const span = columns.action ? "@2xl:col-[1/-2]" : "@2xl:col-[1/-1]";
  return (
    <div
      {...rowAria(item, text, item.hint ? hintId : undefined)}
      data-part="progress-list-main"
      data-test-id={testId ? `${testId}-bar` : undefined}
      className={`flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1 @2xl:grid @2xl:grid-cols-subgrid @2xl:items-center ${span}`}
    >
      <span data-part="label" title={item.label} className={`${CELL.label} ${summary ? "font-medium text-ink" : "text-ink"}`}>
        {item.label}
      </span>
      <span data-part="bar" aria-hidden="true" className={CELL.bar}>
        <StackBar
          segments={progressListSegments(item)}
          max={progressListMax(item)}
          size={SIZE_CLASS[size].bar}
          motion={motion}
          tween={tween}
          indeterminate={progressListIndeterminate(item)}
          active={animateRunning && progressListActive(item)}
        />
      </span>
      <span data-part="counts" className={`${CELL.counts} ${summary ? "font-medium" : ""}`}>
        {text.counts}
      </span>
      <MetaCell part="rate" value={text.rate} show={columns.rate} size={size} />
      <MetaCell part="eta" value={text.eta} show={columns.eta} size={size} />
      {columns.status && <StatusCell status={item.status} text={text.status} size={size} />}
    </div>
  );
}

function ProgressListRow(props: RowProps) {
  const { item, columns, size, summary, hintId, testId } = props;
  const border = summary ? "border-b border-hairline" : "";
  return (
    <li
      data-part={summary ? "progress-list-summary" : "progress-list-row"}
      data-status={item.status}
      data-test-id={testId}
      className={`flex flex-wrap items-start gap-x-3 gap-y-1 ${SIZE_CLASS[size].row} ${SIZE_CLASS[size].text} ${border} @2xl:col-span-full @2xl:grid @2xl:grid-cols-subgrid @2xl:items-center`}
    >
      <RowMain {...props} />
      {columns.action && (
        <div data-part="action" data-test-id={testId ? `${testId}-action` : undefined} className="flex shrink-0 items-center justify-end">
          {item.action}
        </div>
      )}
      {item.hint ? <RowHint id={hintId} hint={item.hint} action={columns.action} /> : null}
    </li>
  );
}

function RowHint({ id, hint, action }: { id: string; hint: ReactNode; action: boolean }) {
  return (
    <p id={id} data-part="hint" className={`basis-full text-caption text-ink-soft ${action ? "@2xl:col-[1/-2]" : "@2xl:col-[1/-1]"}`}>
      {hint}
    </p>
  );
}

function useProgressListText(props: ProgressListProps): { labels: ProgressListLabels; locale: string } {
  const locale = resolveUiLocale(props.locale, useUiLocale());
  return { labels: useDefaultLabels(PROGRESS_LIST_LABEL_CATALOG, props.labels, locale), locale };
}

/**
 * 多阶段 / 多项进度清单(采集、翻译、导入、考试完成率 …):一项一行,
 * 桌面一行内 行名 · 轨道 · 计数 · 速率 · 剩余时间 · 状态 · 操作,各行列对齐;容器窄于 42rem 时每行堆叠。
 * 每行是一个 `progressbar`(aria-valuenow / max + 含计数与剩余时间的读屏名);行尾操作槽在进度条之外。
 * 状态是圆点 + 纯文字(不是徽标),剩余时间是约数(「剩余约 3 小时」)。
 */
export function ProgressList(props: ProgressListProps) {
  const { items, summary, size = "md", motion, tween, valueDisplay = "counts", animateRunning = true, testId } = props;
  const { labels, locale } = useProgressListText(props);
  const baseId = useId();
  const summaryItem: ProgressListItem | null = summary ? { ...summary, key: summary.key ?? "summary" } : null;
  const all = summaryItem ? [summaryItem, ...items] : items;
  const columns = progressListColumns(all);
  const style = { "--progress-list-cols": progressListTemplate(columns) } as CSSProperties;
  const row = (item: ProgressListItem, isSummary: boolean) => (
    <ProgressListRow
      key={isSummary ? "__summary" : item.key}
      item={item}
      text={progressRowText(item, labels, locale, valueDisplay)}
      columns={columns}
      size={size}
      summary={isSummary}
      hintId={`${baseId}-${isSummary ? "summary" : item.key}-hint`}
      motion={motion}
      tween={tween}
      animateRunning={animateRunning}
      testId={testId ? (isSummary ? `${testId}-summary` : `${testId}-row-${item.key}`) : undefined}
    />
  );
  return (
    <div data-part="progress-list" data-size={size} data-test-id={testId} className={`@container ${props.className ?? ""}`.trim()}>
      <ul aria-label={props["aria-label"] ?? labels.list} style={style} className="flex flex-col @2xl:grid @2xl:grid-cols-[var(--progress-list-cols)] @2xl:gap-x-4">
        {summaryItem && row(summaryItem, true)}
        {items.map((item) => row(item, false))}
      </ul>
    </div>
  );
}
