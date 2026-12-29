/**
 * ProgressList 的纯逻辑:列集合、网格模板、每行的显示文字与读屏名、轨道分段。
 * 不依赖 React,单测直接调用。
 */
import type { ReactNode } from "react";

import { formatNumber } from "../format";
import { formatApproxDuration } from "../format-duration";
import type { BadgeTone } from "./badge";
import type { ProgressSegment, ProgressTone } from "./progress-bar";
import type { ProgressListLabels, ProgressListStatus } from "./progress-list-labels";
import { formatProgressPercent } from "./progress-percent";

/** 行内数值槽显示什么:`counts` = 「done / total」(缺省);`percent` = 只显示百分比(总数未知时留空)。 */
export type ProgressListValueDisplay = "counts" | "percent";

export interface ProgressListRate {
  value: number;
  /** 单位(「篇/小时」「条/分钟」),宿主给译好的文字。 */
  unit: string;
}

export interface ProgressListItem {
  key: string;
  /** 行名(「全文·OCR」);也是读屏名的开头。 */
  label: string;
  done: number;
  /** 总数;`null` = 未知(如清单还在翻页),轨道留空、不估剩余时间;运行中(`status="running"`)时轨道自动画不确定态游动条。 */
  total: number | null;
  /** 进度未知(排队 / 扫描 / 等待外部系统):轨道画不确定态游动条,读屏不报数值。不传时,总数未知且运行中的行自动按不确定处理;传 `false` 强制关闭。 */
  indeterminate?: boolean;
  /** 分段(复用 `ProgressBar` 分段模型,如 完成 / 跳过 / 失败);不给时按 `done` 画单段。 */
  segments?: readonly ProgressSegment[];
  rate?: ProgressListRate | null;
  /** 预计剩余秒数;显示为约数(「剩余约 3 小时」),已完成时不显示。 */
  etaSeconds?: number | null;
  status?: ProgressListStatus;
  /** 状态的简短原因(「每日配额已用完」),跟在状态词后。 */
  reason?: string;
  /** 行下方的说明(读屏经 aria-describedby 关联)。 */
  hint?: ReactNode;
  /** 行尾操作槽(宿主的开关 / 按钮);在进度条语义之外,键盘可达。 */
  action?: ReactNode;
}

export interface ProgressListColumns {
  rate: boolean;
  eta: boolean;
  status: boolean;
  action: boolean;
}

export interface ProgressRowText {
  counts: string;
  percent: string | null;
  rate: string | null;
  eta: string | null;
  status: string | null;
  /** 完整读屏名(行名 + 计数 + 速率 + 剩余时间 + 状态)。 */
  name: string;
  /** progressbar 的 aria-valuetext。 */
  valueText: string;
}

/** 状态 → 圆点色调(与 `Badge` / `ListRow` 圆点同一套语义词)。 */
export const STATUS_DOT_TONE: Record<ProgressListStatus, BadgeTone> = {
  running: "progress",
  paused: "warning",
  waiting: "neutral",
  blocked: "danger",
  done: "success",
};

/** 单段轨道的色调:暂停 / 排队转灰,受阻转警示,完成转绿。 */
const STATUS_BAR_TONE: Record<ProgressListStatus, ProgressTone> = {
  running: "accent",
  paused: "neutral",
  waiting: "neutral",
  blocked: "warning",
  done: "success",
};

export function isComplete(item: Pick<ProgressListItem, "done" | "total" | "status">): boolean {
  if (item.status === "done") return true;
  return item.total !== null && item.total > 0 && item.done >= item.total;
}

function showsEta(item: ProgressListItem): boolean {
  return typeof item.etaSeconds === "number" && Number.isFinite(item.etaSeconds) && item.etaSeconds >= 0 && item.total !== null && !isComplete(item);
}

/** 只有至少一行用到的列才占位,没有速率的列表不留空列。 */
export function progressListColumns(rows: readonly ProgressListItem[]): ProgressListColumns {
  return {
    rate: rows.some((row) => Boolean(row.rate)),
    eta: rows.some(showsEta),
    status: rows.some((row) => row.status !== undefined),
    action: rows.some((row) => row.action !== undefined && row.action !== null),
  };
}

/**
 * 桌面网格的列模板:行名(最宽 14rem)/ 轨道(8–24rem,不吃光剩余空白)/ 计数 / 速率 / 剩余 / 状态(最宽 16rem)/ 操作。
 * 各行是子网格,所以计数、速率等列在所有行之间对齐。
 */
export function progressListTemplate(columns: ProgressListColumns): string {
  const parts = ["fit-content(14rem)", "minmax(8rem, 24rem)", "max-content"];
  if (columns.rate) parts.push("max-content");
  if (columns.eta) parts.push("max-content");
  if (columns.status) parts.push("fit-content(16rem)");
  if (columns.action) parts.push("max-content");
  return parts.join(" ");
}

/** 轨道分段:宿主给了就原样用,否则按 `done` 画一段,色调随状态。 */
export function progressListSegments(item: ProgressListItem): readonly ProgressSegment[] {
  if (item.segments) return item.segments;
  const tone: ProgressTone = isComplete(item) ? "success" : item.status ? STATUS_BAR_TONE[item.status] : "accent";
  return [{ key: "done", value: item.total === null ? 0 : item.done, tone }];
}

/** 这一行的轨道是否按「进度未知」画:显式 `indeterminate` 优先,否则总数未知且运行中。 */
export function progressListIndeterminate(item: ProgressListItem): boolean {
  return item.indeterminate ?? (item.total === null && item.status === "running");
}

/** 轨道上是否扫柔光:运行中、未完成、进度已知(不确定态由游动条表达)。 */
export function progressListActive(item: ProgressListItem): boolean {
  return item.status === "running" && !isComplete(item) && !progressListIndeterminate(item);
}

/** 轨道满值:总数未知时给 1(轨道为空)。 */
export function progressListMax(item: ProgressListItem): number {
  return item.total !== null && item.total > 0 ? item.total : 1;
}

function percentText(item: ProgressListItem, locale: string): string | null {
  if (item.total === null || item.total <= 0) return null;
  // 向下取整:差一点没完成时不显示「100%」。
  return formatProgressPercent((item.done / item.total) * 100, locale);
}

function rateText(item: ProgressListItem, labels: ProgressListLabels, locale: string): string | null {
  if (!item.rate) return null;
  const maxDecimals = Math.abs(item.rate.value) < 10 ? 1 : 0;
  return labels.rate(formatNumber(item.rate.value, { maxDecimals, locale }), item.rate.unit);
}

function statusText(item: ProgressListItem, labels: ProgressListLabels): string | null {
  if (!item.status) return null;
  const word = labels.status[item.status];
  return item.reason ? labels.reason(word, item.reason) : word;
}

function countsText(item: ProgressListItem, labels: ProgressListLabels, locale: string): string {
  const done = formatNumber(item.done, { decimals: 0, locale });
  if (item.total === null) return labels.countsOpen(done);
  return labels.counts(done, formatNumber(item.total, { decimals: 0, locale }));
}

/** 数值槽文字:百分比模式只显示百分比(未知时留空),否则是计数。 */
function valueSlot(item: ProgressListItem, labels: ProgressListLabels, locale: string, display: ProgressListValueDisplay, percent: string | null) {
  const counts = countsText(item, labels, locale);
  if (display === "percent") return { counts: percent ?? "", valueText: percent ? labels.completedPercent(percent) : "" };
  return { counts, valueText: percent ? labels.completed(counts, percent) : counts };
}

/** 一行的全部显示文字与读屏名。 */
export function progressRowText(item: ProgressListItem, labels: ProgressListLabels, locale: string, display: ProgressListValueDisplay = "counts"): ProgressRowText {
  // 进度未知的行(游动条)不报百分比:轨道没有数值,文字与读屏名也不给。
  const percent = progressListIndeterminate(item) ? null : percentText(item, locale);
  const { counts, valueText } = valueSlot(item, labels, locale, display, percent);
  const rate = rateText(item, labels, locale);
  const eta = showsEta(item) ? labels.eta(formatApproxDuration(item.etaSeconds, { locale })) : null;
  const status = statusText(item, labels);
  const details = [valueText, rate, eta, status].filter((part): part is string => Boolean(part));
  return { counts, percent, rate, eta, status, valueText, name: labels.name(item.label, details.join(labels.detailSeparator)) };
}
