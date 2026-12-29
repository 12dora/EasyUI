// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface RemovablePillLabels {
  /** × 按钮的读屏名,参数为胶囊文字。 */
  remove: (label: string) => string;
}

/** `RemovablePill` 默认文案(zh-CN / en);宿主 `removeLabel` / `labels` 优先。 */
export const REMOVABLE_PILL_LABEL_CATALOG: BilingualLabels<RemovablePillLabels> = {
  name: "removablePill",
  "zh-CN": { remove: (label) => `删除：${label}` },
  en: { remove: (label) => `Remove ${label}` },
};
