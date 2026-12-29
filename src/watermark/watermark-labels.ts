/**
 * `EasyWatermark` 的双语默认文案(纯数据)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface EasyWatermarkLabels {
  /** 明水印分包取不到(自动重试已用尽);此时打印被拦下。 */
  loadFailed: string;
  retry: string;
}

const zhCN = {
  loadFailed: "水印加载失败，暂不能打印",
  retry: "重试",
} satisfies EasyWatermarkLabels;

const en = {
  loadFailed: "Watermark failed to load. Printing is unavailable.",
  retry: "Retry",
} satisfies EasyWatermarkLabels;

export const EASY_WATERMARK_LABEL_CATALOG: BilingualLabels<EasyWatermarkLabels> = { name: "easyWatermark", "zh-CN": zhCN, en };
