/**
 * QrCode / Breadcrumb / Carousel 的双语默认文案(纯数据,只引类型,不拉 antd)。
 * 组件按 `locale` → `UiLocaleProvider` → 中文 取值,`labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface QrCodeLabels {
  /** 缺省无障碍名称(说明用途,绝不朗读编码内容)。 */
  label: string;
  expired: string;
  scanned: string;
  loading: string;
  refresh: string;
}

export interface BreadcrumbLabels {
  label: string;
  /** 手机端折叠中间层级的「⋯」按钮。 */
  more: string;
}

export interface CarouselLabels {
  label: string;
  prev: string;
  next: string;
  pause: string;
  play: string;
  /** 「第 n / m 张」。 */
  position(index: number, total: number): string;
}

export const QR_CODE_LABEL_CATALOG: BilingualLabels<QrCodeLabels> = {
  name: "qrCode",
  "zh-CN": { label: "二维码", expired: "二维码已过期", scanned: "已扫描", loading: "正在生成", refresh: "刷新" },
  en: { label: "QR code", expired: "QR code expired", scanned: "Scanned", loading: "Generating", refresh: "Refresh" },
};

export const BREADCRUMB_LABEL_CATALOG: BilingualLabels<BreadcrumbLabels> = {
  name: "breadcrumb",
  "zh-CN": { label: "面包屑", more: "更多层级" },
  en: { label: "Breadcrumb", more: "More levels" },
};

export const CAROUSEL_LABEL_CATALOG: BilingualLabels<CarouselLabels> = {
  name: "carousel",
  "zh-CN": { label: "轮播", prev: "上一张", next: "下一张", pause: "暂停", play: "播放", position: (index, total) => `第 ${index} / ${total} 张` },
  en: { label: "Carousel", prev: "Previous slide", next: "Next slide", pause: "Pause", play: "Play", position: (index, total) => `Slide ${index} of ${total}` },
};
