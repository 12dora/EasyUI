/**
 * FreshnessBadge 的双语默认文案(纯数据,服务端也可 import)。
 * `about` 是 InfoTooltip 的对象名:按钮读屏为「说明：数据新鲜度」/ "About Data freshness"。
 */
import type { BilingualLabels } from "../label-locale";

export interface FreshnessBadgeLabels {
  live: string;
  cached: string;
  stale: string;
  partial: string;
  /** 说明浮层的对象名。 */
  about: string;
  /** 浮层里的绝对时间行,如 (t) => `更新于 ${t}`。 */
  fetched: (absolute: string) => string;
  /** 徽标旁的相对时间,relative 已含「前」/ "ago"。 */
  age: (relative: string) => string;
}

const zhCN = {
  live: "实时",
  cached: "缓存",
  stale: "过期",
  partial: "部分",
  about: "数据新鲜度",
  fetched: (absolute) => `更新于 ${absolute}`,
  age: (relative) => relative,
} satisfies FreshnessBadgeLabels;

const en = {
  live: "Live",
  cached: "Cached",
  stale: "Stale",
  partial: "Partial",
  about: "Data freshness",
  fetched: (absolute) => `Updated ${absolute}`,
  age: (relative) => relative,
} satisfies FreshnessBadgeLabels;

export const FRESHNESS_BADGE_LABEL_CATALOG: BilingualLabels<FreshnessBadgeLabels> = { name: "freshnessBadge", "zh-CN": zhCN, en };
