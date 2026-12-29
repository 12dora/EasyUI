/**
 * 实体头像(公司、项目、产品)的固定分类色:8 个色相,文字色 + 实色浅底各一个,浅色 / 深色各一套。
 * 静态令牌 —— 不随主题 / 主色变化(同一家公司在任何主色下都是同一个颜色),也不与图表色系共用。
 *
 * 取色:OKLCH 色相 22 / 62 / 105 / 150 / 195 / 250 / 295 / 340,浅色 L 0.48 C 0.13(文字),深色 L 0.80 C 0.115;
 * 浅底 = 文字色以 12%(深色 20%)叠在卡片底上的实色。文字对浅底 ≥ 5:1(`avatar-palette.test.ts` 核对)。
 */
import { mix } from "./color-math";
import { DARK_NEUTRALS, LIGHT_NEUTRALS } from "./dark";
import type { AvatarToken } from "./palette-types";
import type { ResolvedColorScheme } from "./types";

const LIGHT_INK = ["#99393B", "#894D00", "#676000", "#067132", "#006C6C", "#0C60A3", "#644B9E", "#8B3B74"] as const;
const DARK_INK = ["#FFA09C", "#F3AD6D", "#C9C266", "#86D396", "#4ED5D5", "#89C3FF", "#C3AFFF", "#F0A0D5"] as const;

/** 头像分类色个数(`entityPaletteIndex` 对它取模)。 */
export const AVATAR_COUNT = LIGHT_INK.length;

function build(inks: readonly string[], paper: string, wash: number): Record<AvatarToken, string> {
  const entries = inks.flatMap((ink, i): [string, string][] => [
    [`avatar${i + 1}`, ink],
    [`avatar${i + 1}Soft`, mix(paper, ink, wash)],
  ]);
  return Object.fromEntries(entries) as Record<AvatarToken, string>;
}

export const AVATAR_COLORS: Readonly<Record<ResolvedColorScheme, Record<AvatarToken, string>>> = {
  light: build(LIGHT_INK, LIGHT_NEUTRALS.paper, 0.12),
  dark: build(DARK_INK, DARK_NEUTRALS.paper, 0.2),
};
