// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

/** 进度行的运行状态。 */
export type ProgressListStatus = "running" | "paused" | "waiting" | "blocked" | "done";

export interface ProgressListLabels {
  /** 列表(`<ul>`)的读屏名。 */
  list: string;
  /** 状态词(圆点旁的纯文字,约 4 个汉字以内)。 */
  status: Record<ProgressListStatus, string>;
  /** 计数:已格式化的完成数 / 总数。 */
  counts: (done: string, total: string) => string;
  /** 总数未知时的计数(如清单还在翻页)。 */
  countsOpen: (done: string) => string;
  /** 速率:已格式化的数值 + 宿主给的单位(「篇/小时」)。 */
  rate: (value: string, unit: string) => string;
  /** 剩余时间:收到的是约数时长(「约 3 小时」)。 */
  eta: (duration: string) => string;
  /** 读屏用的完成情况:计数 + 百分比。 */
  completed: (counts: string, percent: string) => string;
  /** 百分比显示模式(`valueDisplay="percent"`)下读屏用的完成情况:只有百分比。 */
  completedPercent: (percent: string) => string;
  /** 读屏名:行名 + 已用 `detailSeparator` 连好的说明(计数、速率、剩余时间、状态)。 */
  name: (label: string, details: string) => string;
  /** 读屏名里各项说明之间的分隔。 */
  detailSeparator: string;
  /** 状态与原因之间的连接(「已暂停 · 每日配额已用完」)。 */
  reason: (status: string, reason: string) => string;
}

const zhCN = {
  list: "处理进度",
  status: { running: "进行中", paused: "已暂停", waiting: "排队中", blocked: "受阻", done: "已完成" },
  counts: (done, total) => `${done} / ${total}`,
  countsOpen: (done) => `已处理 ${done}`,
  rate: (value, unit) => `${value} ${unit}`,
  eta: (duration) => `剩余${duration}`,
  completed: (counts, percent) => `已完成 ${counts}（${percent}）`,
  completedPercent: (percent) => `已完成 ${percent}`,
  name: (label, details) => (details ? `${label}：${details}` : label),
  detailSeparator: "，",
  reason: (status, reason) => `${status} · ${reason}`,
} satisfies ProgressListLabels;

const en = {
  list: "Progress",
  status: { running: "Running", paused: "Paused", waiting: "Queued", blocked: "Blocked", done: "Done" },
  counts: (done, total) => `${done} / ${total}`,
  countsOpen: (done) => `${done} processed`,
  rate: (value, unit) => `${value} ${unit}`,
  eta: (duration) => `${duration} left`,
  completed: (counts, percent) => `${counts} done (${percent})`,
  completedPercent: (percent) => `${percent} done`,
  name: (label, details) => (details ? `${label}: ${details}` : label),
  detailSeparator: ", ",
  reason: (status, reason) => `${status} · ${reason}`,
} satisfies ProgressListLabels;

/** `ProgressList` 默认文案(zh-CN / en);宿主 `labels` 逐键覆盖。 */
export const PROGRESS_LIST_LABEL_CATALOG: BilingualLabels<ProgressListLabels> = { name: "progressList", "zh-CN": zhCN, en };
