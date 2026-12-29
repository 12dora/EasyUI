/** `@easy-enterprise/ui/watermark` — 载荷、设置与文字行(纯函数 / 纯数据;UI 适配器另见懒加载入口)。 */
export {
  HMAC_DIGITS,
  PAYLOAD_DIGITS,
  PAYLOAD_EPOCH_MS,
  PAYLOAD_VERSION,
  SIGNED_DIGITS,
  issuedAt,
  minuteSinceEpoch,
  packPayload,
  splitPayloadDigits,
  unpackPayload,
  WatermarkPayloadError,
} from "./payload";
export type { PayloadDigitParts, WatermarkPayload, WatermarkPayloadErrorCode } from "./payload";
// 隐水印编码参数与砖几何(纯数据;编码 / 解码实现在懒加载分包里,这里不引)
export { CODEC_GRID, CODEC_STYLE_LIMITS, CODEC_TILE_PX, DEFAULT_CODEC_STYLE, resolveCodecStyle } from "./codec/style";
export type { CodecScheme, CodecStyle } from "./codec/style";
// 设置 / 身份 / 会话类型与文字行(纯数据);组件 `EasyWatermark` 在 `@easy-enterprise/ui/watermark/react`(依赖 antd)
export { EMPLOYEE_TAIL_LENGTH, employeeTail, watermarkLines, type WatermarkLinesOptions } from "./content";
export {
  DEFAULT_WATERMARK_SETTINGS,
  PLATFORM_DEFAULT_WATERMARK_SETTINGS,
  WATERMARK_CUSTOM_TEXT_MAX,
  WATERMARK_VISIBLE_LIMITS,
  type WatermarkBinding,
  type WatermarkIdentity,
  type WatermarkLayerError,
  type WatermarkSession,
  type WatermarkSettings,
  type WatermarkTamperReason,
  type WatermarkVisibleScope,
} from "./types";
// 明水印范围收口(纯函数):显示 = 开着 && (范围「全部」|| 外网)
export { scopedWatermarkSettings } from "./scope";
// 宿主数据口:外壳水印层、设置卡片与还原工具共用一个实例
export {
  createPlatformWatermarkAdapter,
  normalizeLegacyWatermarkSettings,
  type PlatformRequestFn,
  type PlatformWatermarkAdapterOptions,
  type WatermarkAdapter,
  type WatermarkResolution,
  type WatermarkResolvedUser,
} from "./adapter";
