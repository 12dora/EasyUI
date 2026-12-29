/**
 * StarRating 的双语默认文案(纯数据, 服务端也可 import)。带数字的文案是函数,英文按数量取单复数。
 */
import type { BilingualLabels } from "../label-locale";

export interface StarRatingLabels {
  /** 展示态读屏名,如「4.5 / 5」;`value` 是已格式化的分值。 */
  summary: (value: string, max: number) => string;
  /** 展示态带评价数的读屏名,如「4.5 / 5,128 条评价」。 */
  summaryWithCount: (value: string, max: number, count: number) => string;
  /** 展示态评价数(可见),如「(128)」。 */
  count: (count: number) => string;
  /** 输入态每颗星的读屏名,如「4 星」(无分档文案时)。 */
  star: (value: number) => string;
  /** 输入态每颗星带分档文案的读屏名,如「4 星,满意」。 */
  starWithLevel: (value: number, level: string) => string;
  /** 分档文案,第 i 项对应 i+1 星;长度与 `max` 不等时不显示分档文案(传 `[]` 关闭)。 */
  levels: readonly string[];
}

const zhCN = {
  summary: (value: string, max: number) => `${value} / ${max}`,
  summaryWithCount: (value: string, max: number, count: number) => `${value} / ${max}，${count} 条评价`,
  count: (count: number) => `(${count})`,
  star: (value: number) => `${value} 星`,
  starWithLevel: (value: number, level: string) => `${value} 星，${level}`,
  levels: ["很差", "较差", "一般", "满意", "非常满意"],
} satisfies StarRatingLabels;

const stars = (value: number) => (value === 1 ? "1 star" : `${value} stars`);

const en = {
  summary: (value: string, max: number) => `${value} / ${max}`,
  summaryWithCount: (value: string, max: number, count: number) => `${value} / ${max}, ${count === 1 ? "1 rating" : `${count} ratings`}`,
  count: (count: number) => `(${count})`,
  star: stars,
  starWithLevel: (value: number, level: string) => `${stars(value)}, ${level}`,
  levels: ["Very poor", "Poor", "Fair", "Good", "Excellent"],
} satisfies StarRatingLabels;

export const STAR_RATING_LABEL_CATALOG: BilingualLabels<StarRatingLabels> = { name: "starRating", "zh-CN": zhCN, en };
