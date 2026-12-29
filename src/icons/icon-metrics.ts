/** 图标尺寸 / 描边常量:单独成模块,只要常量的调用方不必拉进整张字形表。 */
export const ICON_SIZES = { sm: 14, md: 16, lg: 20 } as const;
export const ICON_STROKE = 1.75;

export type IconSize = (typeof ICON_SIZES)[keyof typeof ICON_SIZES];
