/**
 * MetricValue(指标值)读屏与悬停说明的双语默认文案(纯数据, 服务端也可 import)。
 * `MetricValue` 按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface MetricValueLabels {
  /** 越高越好 / 越低越好:读屏用,仅在显式传了 `sense` 时念出。 */
  higherBetter: string;
  lowerBetter: string;
  /** 样本量,参数是已格式化的数字。 */
  sample: (n: string) => string;
  /** 强调态的读屏名(最优、当前选用)。 */
  best: string;
  current: string;
  /** 各段说明之间的分隔。 */
  separator: string;
}

export const METRIC_VALUE_LABEL_CATALOG: BilingualLabels<MetricValueLabels> = {
  name: "metricValue",
  "zh-CN": {
    higherBetter: "越高越好",
    lowerBetter: "越低越好",
    sample: (n) => `样本 ${n}`,
    best: "最优",
    current: "当前选用",
    separator: "，",
  },
  en: {
    higherBetter: "Higher is better",
    lowerBetter: "Lower is better",
    sample: (n) => `n = ${n}`,
    best: "Best",
    current: "Selected",
    separator: ", ",
  },
};
