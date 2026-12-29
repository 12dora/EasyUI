/**
 * 七个主题预设:自带主色 + 浅色中性色微调 + 操作色规则。
 *
 * - `navy`(海军蓝)是默认:theme.css `:root` 等于它的浅色调色板(测试锁定)。
 * - 中性色只列与基准(`LIGHT_NEUTRALS`,见 `palette.ts`)不同的项;语义色所有预设共用。
 * - 深色调色板所有预设共用,预设在深色下只贡献主色。
 */
import type { ThemePreset } from "./palette-types";
import type { ThemeId } from "./types";

export const THEME_PRESETS: Readonly<Record<ThemeId, ThemePreset>> = {
  navy: { accent: "sky", neutrals: {} },
  cloud: { accent: "sky", neutrals: { paperDeep: "#FFFFFF" }, flatCards: true },
  gray: { accent: "gray", neutrals: { paperDeep: "#F5F5F4", paperSubtle: "#F8F8F7" }, deep: "mono" },
  corporate: { accent: "corporate", neutrals: { paperDeep: "#F2F5F9", paperSubtle: "#F6F8FB" } },
  indigo: { accent: "indigo", neutrals: { paperDeep: "#F4F4F8", paperSubtle: "#F8F8FB" } },
  jade: { accent: "jade", neutrals: { paperDeep: "#F2F6F5", paperSubtle: "#F6F9F8" } },
  orange: { accent: "orange", neutrals: { paperDeep: "#F6F4F1", paperSubtle: "#F9F7F5" }, deep: "warm" },
};
