/**
 * 时间线的双语默认文案(纯数据, 服务端也可 import)。
 *
 * `Timeline` 按 组件 `locale` → `UiLocaleProvider` → 中文 取值,`labels` 逐键覆盖;
 * 某键传 `""` 即不用该文案(分组退回 `formatDay`,当前步 / 受阻步不念)。
 * 折叠步骤与明细用到的键是带参数的函数(`foldedDone` 等):只能整函数覆盖,不能用 `""` 关掉;英文按数量区分单复数。
 */
import type { BilingualLabels } from "../label-locale";

export interface TimelineLabels {
  today: string;
  yesterday: string;
  /** 当前步的读屏文案。 */
  current: string;
  /** 受阻步的读屏文案。 */
  blocked: string;
  /** 折叠行:连续已完成的步骤;`latest` = 该段最后一步的「名称 日期」,没有时为 `""`。 */
  foldedDone: (count: number, latest: string) => string;
  /** 折叠行:连续未开始的步骤;`names` = 前几步名称,已按 `nameSeparator` 连好。 */
  foldedUpcoming: (count: number, names: string) => string;
  /** 折叠行:已完成与未开始混在一段(并行时夹在在办步骤之间)。 */
  foldedMixed: (count: number) => string;
  /** 折叠行里步骤名称的分隔符。 */
  nameSeparator: string;
  /** 底部「展开全部」。 */
  expandAll: (total: number) => string;
  /** 底部「收起」。 */
  collapseAll: string;
  /** 在办(当前 + 受阻)≥ 2 个时的顶部提示。 */
  activeCount: (count: number) => string;
  /** 步骤明细的缺省汇总(宿主没给 `partsSummary` 时)。 */
  partsSummary: (count: number) => string;
  /** 明细展开后没列出的项数。 */
  partsHidden: (count: number) => string;
}

export const TIMELINE_LABEL_CATALOG: BilingualLabels<TimelineLabels> = {
  name: "timeline",
  "zh-CN": {
    today: "今天",
    yesterday: "昨天",
    current: "当前步骤",
    blocked: "受阻",
    foldedDone: (count, latest) => (latest ? `已完成 ${count} 步 · 最近：${latest}` : `已完成 ${count} 步`),
    foldedUpcoming: (count, names) => (names ? `后续 ${count} 步：${names}` : `后续 ${count} 步`),
    foldedMixed: (count) => `另有 ${count} 步`,
    nameSeparator: "、",
    expandAll: (total) => `展开全部 ${total} 步`,
    collapseAll: "收起",
    activeCount: (count) => `当前 ${count} 个环节在办理`,
    partsSummary: (count) => `共 ${count} 项`,
    partsHidden: (count) => `还有 ${count} 项`,
  },
  en: {
    today: "Today",
    yesterday: "Yesterday",
    current: "Current step",
    blocked: "Blocked",
    foldedDone: (count, latest) => {
      const head = count === 1 ? "1 step done" : `${count} steps done`;
      return latest ? `${head} · latest: ${latest}` : head;
    },
    foldedUpcoming: (count, names) => {
      const head = count === 1 ? "1 more step" : `${count} more steps`;
      return names ? `${head}: ${names}` : head;
    },
    foldedMixed: (count) => (count === 1 ? "1 other step" : `${count} other steps`),
    nameSeparator: ", ",
    expandAll: (total) => (total === 1 ? "Show 1 step" : `Show all ${total} steps`),
    collapseAll: "Collapse",
    activeCount: (count) => `${count} steps in progress`,
    partsSummary: (count) => (count === 1 ? "1 item" : `${count} items`),
    partsHidden: (count) => `${count} more`,
  },
};
