// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface SlideOverLabels {
  /** 遮罩与标题栏关闭按钮的读屏名。 */
  close: string;
  /** `deferBody` 入场期间正文骨架的读屏名。 */
  loading: string;
}

/** `SlideOver` 默认文案(zh-CN / en);宿主经 `labels` 逐键覆盖。 */
export const SLIDE_OVER_LABEL_CATALOG: BilingualLabels<SlideOverLabels> = {
  name: "SlideOver",
  "zh-CN": { close: "关闭", loading: "加载中" },
  en: { close: "Close", loading: "Loading" },
};
