/**
 * Dialog 的双语默认文案(纯数据, 服务端也可 import)。
 * 关闭按钮的可访问名称按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface DialogLabels {
  /** 右上角关闭按钮的可访问名称。 */
  close: string;
}

export const DIALOG_LABEL_CATALOG: BilingualLabels<DialogLabels> = {
  name: "dialog",
  "zh-CN": { close: "关闭" },
  en: { close: "Close" },
};
