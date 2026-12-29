/**
 * 工具条 / 筛选栏控件的内容宽(栅格外):按最长的一段文字(最长选项、最宽样本、占位)定宽,选值前后不变,筛选行不重排。
 * 估算而非测量:字符数按 `ch` 计(中文 / 全角按 2ch),再加该尺寸档的内边距 + 后缀图标位(清除图标与箭头同位,不另加)。
 * 服务端与首帧同一结果,不依赖字体加载。表单栅格 / 表格单元格里的控件不用它(宽度归列)。
 */
import { standardControlSize, type ControlSize, type StandardControlSize } from "../control-size-tokens";

/** 左右内边距 + 后缀图标(箭头 / 日历;清除图标覆盖在同一位置)。 */
const CHROME: Record<StandardControlSize, string> = { sm: "3rem", md: "3.25rem", lg: "3.5rem" };

/** 文字的估算宽度(ch):非 Latin-1 字符(中文、全角标点、en dash 等)按 2ch。 */
export function textWidthUnits(text: string): number {
  return Array.from(text).reduce((sum, char) => sum + (char.charCodeAt(0) > 0xff ? 2 : 1), 0);
}

/** 容纳 `texts` 里最宽一段的控件宽(CSS `calc`);配 `max-width: 100%`,窄屏不超出容器。 */
export function controlContentWidth(texts: readonly string[], size: ControlSize = "md"): string {
  const units = texts.reduce((max, text) => Math.max(max, textWidthUnits(text)), 0);
  return `calc(${units}ch + ${CHROME[standardControlSize(size)]})`;
}

/** Latin-1 文字的估宽系数:比例字体里大写字母 / 宽字母普遍宽于 `ch`(「0」的宽),只给「放得下」的下限用。 */
export const LATIN_WIDTH_FUDGE = 1.15;

/**
 * 放得下一段文字的最小控件宽(CSS `calc`):中文 / 全角按 2ch,Latin-1 按 `LATIN_WIDTH_FUDGE` ch(向上取到 0.1ch),再加尺寸档内边距。
 * 用于「至少这么宽」(多选占位的 `min-width`);定宽仍用 `controlContentWidth`(估算一致、选中前后不变)。
 */
export function controlMinWidth(text: string, size: ControlSize = "md"): string {
  const units = Array.from(text).reduce((sum, char) => sum + (char.charCodeAt(0) > 0xff ? 2 : LATIN_WIDTH_FUDGE), 0);
  return `calc(${Math.ceil(units * 10) / 10}ch + ${CHROME[standardControlSize(size)]})`;
}
