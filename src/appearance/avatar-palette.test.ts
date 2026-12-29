/**
 * 用户风险:实体头像的颜色是「这家公司 / 这个项目」的视觉身份。若它随主色变化,同一实体在不同用户眼里颜色不同;
 * 若文字对浅底对比度不够,首字看不清;若和图表色系共用,换主色时头像也会跟着变。
 */
import { describe, expect, it } from "vitest";

import { AVATAR_COLORS, AVATAR_COUNT } from "./avatar-palette";
import { contrastRatio } from "./color-math";
import { deltaEOk } from "./oklch";
import { resolvePalette } from "./palette";
import { AVATAR_TOKENS, CHART_PALETTE_TOKENS } from "./palette-types";
import { ACCENT_IDS, THEME_IDS } from "./types";

describe.each(["light", "dark"] as const)("头像色板 · %s", (scheme) => {
  const colors = AVATAR_COLORS[scheme];
  const inks = Array.from({ length: AVATAR_COUNT }, (_, i) => colors[AVATAR_TOKENS[i]]);
  const softs = Array.from({ length: AVATAR_COUNT }, (_, i) => colors[AVATAR_TOKENS[i + AVATAR_COUNT]]);

  it("文字对自己的浅底 ≥ 5:1,对 paper / paper-deep(头像贴边时)也 ≥ 4.5:1", () => {
    const p = resolvePalette("navy", scheme, null);
    inks.forEach((ink, i) => {
      expect(contrastRatio(ink, softs[i]), `avatar${i + 1}`).toBeGreaterThanOrEqual(5);
      expect(contrastRatio(ink, p.paper), `avatar${i + 1} on paper`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(ink, p.paperDeep), `avatar${i + 1} on paper-deep`).toBeGreaterThanOrEqual(4.5);
    });
  });

  it("8 个色两两可分(ΔE ≥ 0.07)", () => {
    for (let i = 0; i < inks.length; i += 1) {
      for (let j = i + 1; j < inks.length; j += 1) expect(deltaEOk(inks[i], inks[j]), `${i + 1}-${j + 1}`).toBeGreaterThanOrEqual(0.07);
    }
  });
});

describe("头像色板 · 固定", () => {
  it("不随主题 / 主色变化", () => {
    for (const scheme of ["light", "dark"] as const) {
      for (const theme of THEME_IDS) {
        for (const accent of [null, ...ACCENT_IDS]) {
          const p = resolvePalette(theme, scheme, accent);
          for (const token of AVATAR_TOKENS) expect(p[token], `${theme}/${scheme}/${accent}/${token}`).toBe(AVATAR_COLORS[scheme][token]);
        }
      }
    }
  });

  it("与图表色系不共用任何颜色", () => {
    for (const scheme of ["light", "dark"] as const) {
      const avatar = new Set(Object.values(AVATAR_COLORS[scheme]).map((hex) => hex.toUpperCase()));
      for (const accent of ACCENT_IDS) {
        const p = resolvePalette("navy", scheme, accent);
        for (const token of CHART_PALETTE_TOKENS) expect(avatar.has(p[token].toUpperCase()), `${scheme}/${accent}/${token}`).toBe(false);
      }
    }
  });

  it("浅色与深色各有自己的值", () => {
    expect(AVATAR_COLORS.light.avatar1).not.toBe(AVATAR_COLORS.dark.avatar1);
  });
});
