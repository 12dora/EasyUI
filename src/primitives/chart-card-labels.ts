/**
 * ChartCard 的双语默认文案(纯数据, 服务端也可 import)。
 * `ChartCard` 按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";
import type { ChartCardLabels } from "./chart-card";

export const CHART_CARD_LABEL_CATALOG: BilingualLabels<ChartCardLabels> = {
  name: "chartCard",
  "zh-CN": { empty: "暂无数据", error: "加载失败", retry: "重试" },
  en: { empty: "No data", error: "Failed to load", retry: "Retry" },
};
