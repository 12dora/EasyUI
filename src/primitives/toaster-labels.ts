/**
 * Toaster 的双语默认文案(纯数据, 服务端也可 import)。
 * 关闭按钮的可访问名称按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface ToasterLabels {
  /** 每条通知关闭按钮的可访问名称。 */
  dismiss: string;
}

export const TOASTER_LABEL_CATALOG: BilingualLabels<ToasterLabels> = {
  name: "toaster",
  "zh-CN": { dismiss: "关闭通知" },
  en: { dismiss: "Dismiss notification" },
};
