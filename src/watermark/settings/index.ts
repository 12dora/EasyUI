/**
 * `@easy-enterprise/ui/watermark/settings` — 管理员「水印」设置卡片(依赖 antd;还原工具按需分包,不在本入口首包)。
 *
 *   import { WatermarkSettingsCard } from "@easy-enterprise/ui/watermark/settings";
 *
 * 宿主把它放进 `EnterpriseAppearanceSettingsSurface` 的 `watermark` 插槽。
 */
export { WatermarkSettingsCard, type WatermarkSettingsCardProps } from "./watermark-settings-card";
export { WATERMARK_ENVELOPE_KEY_REQUIRED, watermarkSaveError, type WatermarkSaveError } from "./watermark-settings-controller";
export { WATERMARK_SETTINGS_LABEL_CATALOG, type WatermarkSettingsLabels } from "./watermark-settings-labels";
