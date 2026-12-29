/**
 * 九个主色色板(浅色 / 深色各一个基色)。`data-accent` 设定时覆盖预设自带的主色。
 *
 * 基色本身不直接上色:按钮 / 选中等「操作色」取它的深色版(`--action`),链接 / 焦点取它压深 25% 的
 * `--amber`(规则见 `palette.ts`)。`contrast.test.ts` 对全部预设 × 明暗逐项核对 AA。
 */
import type { AccentSwatch } from "./palette-types";
import type { AccentId } from "./types";

export const ACCENT_SWATCHES: Readonly<Record<AccentId, AccentSwatch>> = {
  sky: { light: "#1F5EFF", dark: "#5B8BFF" },
  corporate: { light: "#0B63CE", dark: "#5AA2F2" },
  indigo: { light: "#5E6AD2", dark: "#8F98F0" },
  grape: { light: "#7C3AED", dark: "#A78BFA" },
  jade: { light: "#0E7C74", dark: "#3CC4B6" },
  forest: { light: "#1A7F37", dark: "#4CC870" },
  orange: { light: "#C2410C", dark: "#F2915A" },
  rouge: { light: "#C2255C", dark: "#FF7AA2" },
  gray: { light: "#52525B", dark: "#A1A1AA" },
};
