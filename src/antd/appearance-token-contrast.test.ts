/**
 * 用户风险:antd 表单校验提示、警告 / 成功 Tag、选中行里的弱文字在某个预设 × 明暗 × 主色组合下看不清
 * (antd 直接拿状态填充色当文字,#E8920C 白底只有 2.5:1);深色下 antd 推导出近白色的描边 / 悬停底,
 * 在深色卡片上亮成一条白线。这里对全矩阵按 WCAG 2.x 逐项核对 antd 实际拿去当文字的 token。
 */
import { theme } from "antd";
import { describe, expect, it } from "vitest";

import { contrastRatio, mixHex, relativeLuminance } from "../appearance/color-math";
import { ACCENT_IDS, THEME_IDS, type AccentId, type ResolvedColorScheme } from "../appearance/types";
import { appearanceTokens } from "../tokens";
import { EASY_ANTD_DARK_ALGORITHM } from "./dark-algorithm";
import { createEasyAntdAppearanceComponents, createEasyAntdAppearanceToken, isDarkAppearance } from "./appearance-token";

type Check = [label: string, ratio: number];

const STATUSES = ["Error", "Warning", "Success"] as const;
const SCHEMES: ResolvedColorScheme[] = ["light", "dark"];
const ACCENTS: (AccentId | null)[] = [null, ...ACCENT_IDS];

function str(value: unknown): string {
  return String(value);
}

function statusChecks(token: Record<string, unknown>, components: Record<string, Record<string, unknown>>): Check[] {
  const paper = str(token.colorBgContainer);
  const checks: Check[] = [];
  for (const name of STATUSES) {
    const bg = str(token[`color${name}Bg`]);
    for (const suffix of ["Text", "TextHover", "TextActive"]) {
      checks.push([`color${name}${suffix} on paper`, contrastRatio(str(token[`color${name}${suffix}`]), paper)]);
    }
    checks.push([`color${name}Text on color${name}Bg`, contrastRatio(str(token[`color${name}Text`]), bg)]);
    checks.push([`Form.color${name} on paper`, contrastRatio(str(components.Form[`color${name}`]), paper)]);
    checks.push([`Tag.color${name} on color${name}Bg`, contrastRatio(str(components.Tag[`color${name}`]), bg)]);
  }
  return checks;
}

function rowChecks(token: Record<string, unknown>, components: Record<string, Record<string, unknown>>): Check[] {
  const row = str(components.Table.rowSelectedBg);
  return [
    ["colorTextSecondary on Table.rowSelectedBg", contrastRatio(str(token.colorTextSecondary), row)],
    ["colorTextTertiary on Table.rowSelectedBg", contrastRatio(str(token.colorTextTertiary), row)],
    ["colorText on controlItemBgActive", contrastRatio(str(token.colorText), str(token.controlItemBgActive))],
  ];
}

function dangerChecks(token: Record<string, unknown>, components: Record<string, Record<string, unknown>>): Check[] {
  const fill = str(components.Button.colorError);
  return [
    ["Button.colorError (danger text) on paper", contrastRatio(fill, str(token.colorBgContainer))],
    ["colorTextLightSolid on Button.colorError", contrastRatio(str(token.colorTextLightSolid), fill)],
  ];
}

describe("antd 外观 token:文字对比度 ≥ 4.5(全矩阵)", () => {
  for (const themeId of THEME_IDS) {
    for (const scheme of SCHEMES) {
      it(`${themeId} / ${scheme}`, () => {
        const failures = ACCENTS.flatMap((accent) => {
          const tokens = appearanceTokens(themeId, scheme, accent);
          const token = createEasyAntdAppearanceToken(tokens);
          const components = createEasyAntdAppearanceComponents(tokens);
          return [...statusChecks(token, components), ...rowChecks(token, components), ...dangerChecks(token, components)]
            .filter(([, ratio]) => ratio < 4.5)
            .map(([label, ratio]) => `${themeId}/${scheme}/${accent ?? "preset"} ${label}: ${ratio.toFixed(2)}`);
        });
        expect(failures).toEqual([]);
      });
    }
  }
});

function hexChannelsOf(value: string): number[] | null {
  const hex = /^#([0-9a-f]{3,8})$/i.exec(value)?.[1];
  if (!hex || hex.length === 5 || hex.length === 7) return null;
  const pairs = hex.length <= 4 ? [...hex].map((c) => c + c) : hex.match(/../g)!;
  return pairs.map((pair) => parseInt(pair, 16));
}

function rgbChannelsOf(value: string): number[] | null {
  const body = /^rgba?\(([^)]+)\)$/i.exec(value)?.[1];
  if (!body) return null;
  return body.split(/[\s,/]+/).filter(Boolean).map((part, index) => (index === 3 ? Number(part) * 255 : Number(part)));
}

/** antd token 颜色(#rgb / #rrggbb / #rrggbbaa / rgb[a]())→ 叠在 `bg` 上的不透明 hex;不是颜色返回 null。 */
function opaque(value: string, bg: string): string | null {
  const rgba = hexChannelsOf(value.trim()) ?? rgbChannelsOf(value.trim());
  if (!rgba || rgba.length < 3) return null;
  const alpha = rgba.length > 3 ? rgba[3] / 255 : 1;
  const solid = `#${rgba.slice(0, 3).map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
  return mixHex(solid, bg, alpha);
}

/** antd 的 Solid 变体(实心反色按钮)在深色下本就是浅色底,不算「底面 / 描边」。 */
const INVERSE_TOKENS = /^colorBgSolid/;

describe("深色下 antd 派生的底面 / 描边 token 不发白", () => {
  for (const themeId of THEME_IDS) {
    it(`${themeId}:每个主色下 *Bg* / *Border* 亮度 ≤ 0.5`, () => {
      const bright = ACCENTS.flatMap((accent) => {
        const tokens = appearanceTokens(themeId, "dark", accent);
        expect(isDarkAppearance(tokens)).toBe(true);
        const design = theme.getDesignToken({ algorithm: EASY_ANTD_DARK_ALGORITHM, token: createEasyAntdAppearanceToken(tokens) }) as unknown as Record<string, unknown>;
        expect([design.colorPrimary, design.colorError], "种子色钉回 EasyUI 的值").toEqual([tokens.color.action, tokens.color.signal]);
        const paper = str(design.colorBgContainer);
        return Object.entries(design)
          .filter(([key, value]) => /Bg|Border/.test(key) && !INVERSE_TOKENS.test(key) && typeof value === "string")
          .map(([key, value]) => [key, opaque(value as string, paper)] as const)
          .filter(([, hex]) => hex !== null && relativeLuminance(hex) > 0.5)
          .map(([key, hex]) => `${themeId}/${accent ?? "preset"} ${key} = ${hex}`);
      });
      expect(bright).toEqual([]);
    });
  }

  it("浅色不叠深色算法", () => {
    expect(isDarkAppearance(appearanceTokens("navy", "light", null))).toBe(false);
  });
});
