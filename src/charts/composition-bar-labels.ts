/**
 * CompositionBar 的双语默认文案(纯数据, 服务端也可 import)。
 * 按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";
import type { CompositionBarLabels } from "./composition-bar";

export const COMPOSITION_BAR_LABEL_CATALOG: BilingualLabels<CompositionBarLabels> = {
  name: "compositionBar",
  "zh-CN": { empty: "暂无数据" },
  en: { empty: "No data" },
};
