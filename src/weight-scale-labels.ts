/**
 * 「重量换算显示」设置项的双语默认文案(纯数据,服务端也可 import)。
 */
import type { BilingualLabels } from "./label-locale";

export interface WeightScaleLabels {
  /** 设置项名称。 */
  label: string;
  /** 设置项说明。 */
  hint: string;
}

/** 「外观」页这一项的双语默认文案。 */
export const WEIGHT_SCALE_LABEL_CATALOG: BilingualLabels<WeightScaleLabels> = {
  name: "WeightScale",
  "zh-CN": { label: "重量换算显示", hint: "重量较大时附注按吨 / 万吨换算的近似值" },
  en: { label: "Weight scale hint", hint: "Adds an approximate figure in tonnes or 10k tonnes to large weights" },
};
