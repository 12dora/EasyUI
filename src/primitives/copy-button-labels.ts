/**
 * CopyButton 的双语默认文案(纯数据, 服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface CopyButtonLabels {
  /** 按钮文字 / 仅图标时的读屏名。 */
  copy?: string;
  /** 成功后 1.5 秒内的状态文字。 */
  copied?: string;
  /** 复制失败的错误 toast。 */
  failed?: string;
  /** 手动复制对话框标题(`fallback="select"`)。 */
  selectTitle?: string;
  /** 手动复制对话框里的操作提示(键鼠设备)。 */
  selectHint?: string;
  /** 手动复制对话框里的操作提示(触屏设备,`pointer: coarse`)。 */
  selectHintTouch?: string;
  /** 手动复制对话框的关闭按钮。 */
  selectClose?: string;
}

const zhCN = {
  copy: "复制", copied: "已复制", failed: "复制失败",
  selectTitle: "请手动复制",
  selectHint: "文字已选中，按 Ctrl+C（Mac 按 ⌘+C）复制",
  selectHintTouch: "文字已选中，长按选择“复制”",
  selectClose: "关闭",
} satisfies Required<CopyButtonLabels>;
const en = {
  copy: "Copy", copied: "Copied", failed: "Copy failed",
  selectTitle: "Copy manually",
  selectHint: "The text is selected. Press Ctrl+C (⌘+C on a Mac) to copy.",
  selectHintTouch: "The text is selected. Long-press it and choose Copy.",
  selectClose: "Close",
} satisfies Required<CopyButtonLabels>;

export const COPY_BUTTON_LABEL_CATALOG: BilingualLabels<Required<CopyButtonLabels>> = { name: "copyButton", "zh-CN": zhCN, en };
