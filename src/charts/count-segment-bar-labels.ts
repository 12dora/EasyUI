/**
 * CountSegmentBar 的双语默认文案(纯数据, 服务端也可 import)。
 * 按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";
import type { CountSegmentBarLabels } from "./count-segment-bar";

export const COUNT_SEGMENT_BAR_LABEL_CATALOG: BilingualLabels<CountSegmentBarLabels> = {
  name: "countSegmentBar",
  "zh-CN": { empty: "暂无" },
  en: { empty: "None" },
};
