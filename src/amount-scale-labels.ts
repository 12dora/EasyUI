/**
 * 「万/亿换算显示」设置项的双语默认文案(纯数据,服务端也可 import)。
 */
import type { BilingualLabels } from "./label-locale";

export interface AmountScaleLabels {
  /** 设置项名称。 */
  label: string;
  /** 设置项说明。 */
  hint: string;
}

/** 「外观」页这一项的双语默认文案。 */
export const AMOUNT_SCALE_LABEL_CATALOG: BilingualLabels<AmountScaleLabels> = {
  name: "AmountScale",
  "zh-CN": { label: "万/亿换算显示", hint: "金额 ≥ 1 万时附注按万 / 亿换算的数值" },
  en: { label: "Amount scale hint", hint: "Adds an approximate figure in Chinese units (10k / 100M) to amounts of 10,000 or more" },
};
