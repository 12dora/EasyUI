/**
 * ProtectedImage 的双语默认文案(纯数据, 服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface ProtectedImageLabels {
  /** 加载中占位的读屏名(无 alt 时)。 */
  loading?: string;
  /** 加载失败后的重试按钮。 */
  retry?: string;
}

const zhCN = { loading: "正在加载图片", retry: "重试" } satisfies Required<ProtectedImageLabels>;
const en = { loading: "Loading image", retry: "Retry" } satisfies Required<ProtectedImageLabels>;

export const PROTECTED_IMAGE_LABEL_CATALOG: BilingualLabels<Required<ProtectedImageLabels>> = { name: "protectedImage", "zh-CN": zhCN, en };
