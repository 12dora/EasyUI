/**
 * HeatmapChart 的双语默认文案(纯数据, 服务端也可 import)。
 * 按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface HeatmapChartLabels {
  /** 图例左端(最弱)。 */
  less: string;
  /** 图例右端(最强)。 */
  more: string;
  /** 未给 `summary` 时的读屏名称。 */
  heatmap: string;
}

export const HEATMAP_LABEL_CATALOG: BilingualLabels<HeatmapChartLabels> = {
  name: "heatmapChart",
  "zh-CN": { less: "少", more: "多", heatmap: "热力图" },
  en: { less: "Less", more: "More", heatmap: "Heatmap" },
};
