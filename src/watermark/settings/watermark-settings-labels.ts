/**
 * 「水印」设置卡片(`WatermarkSettingsCard`)的双语默认文案(纯数据,服务端也可 import)。
 * 面向管理员:只说开关的效果,不描述隐水印的实现。
 */
import type { BilingualLabels } from "../../label-locale";

export interface WatermarkSettingsLabels {
  /** 卡片标题,例如「水印」。 */
  title: string;
  description: string;
  /** 开关:明水印。 */
  visible: string;
  visibleHint: string;
  /** 明水印的显示范围(明水印开着才出现)。 */
  visibleScope: string;
  /** 显示范围选项:全部网络区域。 */
  visibleScopeAll: string;
  /** 显示范围选项:仅外网。 */
  visibleScopePublic: string;
  /** 开关:隐水印。 */
  invisible: string;
  invisibleHint: string;
  /** 内容勾选组的标题。 */
  content: string;
  /** 内容组说明:姓名始终包含。 */
  contentHint: string;
  includeAccount: string;
  includeEmployeeTail: string;
  includeDatetime: string;
  /** 自定义文字输入框标签。 */
  customText: string;
  customTextPlaceholder: string;
  /** 超长提示(上限见 `WATERMARK_CUSTOM_TEXT_MAX`)。 */
  customTextTooLong: string;
  /** 自定义文字含制表符、零宽字符等控制字符。 */
  customTextInvalidChars: string;
  /** 明水印样式组的标题(明水印开着才出现)。 */
  style: string;
  /** 滑块:明水印深浅(透明度,%)。 */
  opacity: string;
  /** 滑块:明水印字号(px)。 */
  fontSize: string;
  /** 滑块:明水印密度(向右更密)。 */
  density: string;
  /** 密度滑块左端。 */
  densitySparse: string;
  /** 密度滑块右端。 */
  densityDense: string;
  /** 密度滑块的提示 / 读屏文字:实际间距,`{gap}` 换成像素值。 */
  densityValue: string;
  /** 把三项样式恢复为缺省值(只改草稿)。 */
  resetStyle: string;
  /** 卡片右上角:打开还原工具。 */
  restore: string;
  /** 还原工具对话框标题。 */
  restoreTitle: string;
  /** 还原工具分包加载中。 */
  restoreLoading: string;
  /** 预览区标题。 */
  preview: string;
  /** 两种水印都关时预览区的占位。 */
  previewOff: string;
  /** 预览用的示例身份(宿主没给 `previewIdentity` 时)。 */
  sampleName: string;
  sampleAccount: string;
  sampleEmployeeNumber: string;
  saved: string;
  saveFailed: string;
  /** 服务端缺加密密钥、不能开启隐水印(`WATERMARK_ENVELOPE_KEY_REQUIRED`)。 */
  envelopeKeyRequired: string;
  /** 服务端判定设置不合规(422,自定义文字或样式数值)。 */
  saveInvalid: string;
  loading: string;
  loadFailed: string;
  retry: string;
}

export const WATERMARK_SETTINGS_LABEL_CATALOG: BilingualLabels<WatermarkSettingsLabels> = {
  name: "watermarkSettings",
  "zh-CN": {
    title: "水印",
    description: "为登录后的页面和打印件加水印，便于追溯截图与外传。",
    visible: "明水印",
    visibleHint: "在页面上平铺显示当前用户信息。",
    visibleScope: "显示范围",
    visibleScopeAll: "全部",
    visibleScopePublic: "仅外网",
    invisible: "隐水印",
    invisibleHint: "肉眼不可见，可从截图中还原出用户与时间。",
    content: "水印内容",
    contentHint: "始终包含姓名。",
    includeAccount: "账号",
    includeEmployeeTail: "工号末 4 位",
    includeDatetime: "日期时间",
    customText: "自定义文字",
    customTextPlaceholder: "例如：内部资料 请勿外传",
    customTextTooLong: "最多 80 个字",
    customTextInvalidChars: "不能含制表符、零宽字符等不可见字符",
    style: "样式",
    opacity: "深浅",
    fontSize: "字号",
    density: "密度",
    densitySparse: "稀",
    densityDense: "密",
    densityValue: "间距 {gap}px",
    resetStyle: "恢复默认样式",
    restore: "还原",
    restoreTitle: "水印还原",
    restoreLoading: "正在加载还原工具",
    preview: "预览",
    previewOff: "明水印未开启",
    sampleName: "张三",
    sampleAccount: "zhangsan",
    sampleEmployeeNumber: "E0012345",
    saved: "水印设置已保存",
    saveFailed: "水印设置保存失败，请重试",
    envelopeKeyRequired: "未配置加密密钥，无法开启隐水印。请联系运维人员。",
    saveInvalid: "水印设置无效，请检查后重试",
    loading: "正在加载水印设置",
    loadFailed: "水印设置加载失败",
    retry: "重试",
  },
  en: {
    title: "Watermark",
    description: "Add a watermark to signed-in pages and printouts to trace screenshots and leaks.",
    visible: "Visible watermark",
    visibleHint: "Tiles the current user's details across the page.",
    visibleScope: "Show in",
    visibleScopeAll: "Everywhere",
    visibleScopePublic: "Public network only",
    invisible: "Invisible watermark",
    invisibleHint: "Not visible to the eye; the user and time can be recovered from a screenshot.",
    content: "Content",
    contentHint: "The name is always included.",
    includeAccount: "Account",
    includeEmployeeTail: "Last 4 of employee no.",
    includeDatetime: "Date and time",
    customText: "Custom text",
    customTextPlaceholder: "e.g. Internal use only",
    customTextTooLong: "Up to 80 characters",
    customTextInvalidChars: "Remove tabs, zero-width or other invisible characters",
    style: "Style",
    opacity: "Opacity",
    fontSize: "Font size",
    density: "Density",
    densitySparse: "Sparse",
    densityDense: "Dense",
    densityValue: "Spacing {gap}px",
    resetStyle: "Reset style",
    restore: "Decode",
    restoreTitle: "Decode watermark",
    restoreLoading: "Loading decoder",
    preview: "Preview",
    previewOff: "Visible watermark is off",
    sampleName: "Alice Zhang",
    sampleAccount: "alice",
    sampleEmployeeNumber: "E0012345",
    saved: "Watermark settings saved",
    saveFailed: "Failed to save watermark settings. Try again.",
    envelopeKeyRequired: "No encryption key is configured, so the invisible watermark cannot be enabled. Contact your operations team.",
    saveInvalid: "Invalid watermark settings. Check them and try again.",
    loading: "Loading watermark settings",
    loadFailed: "Failed to load watermark settings",
    retry: "Retry",
  },
};
