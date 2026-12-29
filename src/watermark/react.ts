/**
 * `@easy-enterprise/ui/watermark/react` — 水印覆盖层组件(客户端;明水印的 antd 部分与隐水印编码器都是按需分包,只在对应水印打开时加载)。
 *
 *   import { EasyWatermark } from "@easy-enterprise/ui/watermark/react";
 *
 * 宿主用它包住应用外壳(`EnterpriseAppFrame` / `AppShell`)与打印纸面内容;外壳与打印入口本身不依赖 antd,也不认识水印。
 * 类型与文字行在 `@easy-enterprise/ui/watermark`。
 */
export { EasyWatermark, type EasyWatermarkProps } from "./easy-watermark";
export type { WatermarkScheme } from "./watermark-style";
export type { WatermarkLayerError } from "./types";
export type { EasyWatermarkLabels } from "./watermark-labels";
export { SiteWatermark, type SiteWatermarkProps } from "./site-watermark";
export { useSiteWatermark, type SiteWatermarkState, type UseSiteWatermarkOptions } from "./use-site-watermark";
export { useWatermarkExclusion } from "./watermark-exclusion";
