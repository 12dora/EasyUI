import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { CONTROL } from "../control-tokens";
import { SHADOW } from "../tokens";
import {
  createEasyAntdThemeWith,
  EASY_ANTD_THEME_TOKEN,
  EASY_SHADOW_CARD,
  EASY_SHADOW_OVERLAY,
  EASY_SHADOW_RAISED,
} from "./theme";

describe("createEasyAntdThemeWith", () => {
  it("keeps kit defaults when no options are given", () => {
    expect(createEasyAntdThemeWith()).toEqual(EASY_ANTD_THEME_TOKEN);
    expect(createEasyAntdThemeWith().borderRadius).toBe(CONTROL.radius);
  });

  it("maps control and surface radii to antd keys", () => {
    const token = createEasyAntdThemeWith({ colorPrimary: "#111111", radius: { control: 6, surface: 12 } });
    expect(token).toMatchObject({
      colorPrimary: "#111111",
      borderRadius: 6,
      borderRadiusSM: 6,
      borderRadiusXS: 6,
      borderRadiusLG: 12,
    });
  });

  it("applies raw overrides last", () => {
    expect(createEasyAntdThemeWith({ radius: { control: 6 }, overrides: { borderRadiusSM: 4 } }).borderRadiusSM).toBe(4);
  });
});

describe("antd shadow bridge", () => {
  const css = readFileSync(new URL("../theme.css", import.meta.url), "utf8");
  const cssVar = (name: string) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
  // 阴影由 `--shadow-ink` 拼成;缺省主题下它是 15 23 42,与 JS 侧解析值逐字相同。
  const shadowInk = cssVar("shadow-ink") ?? "";
  const resolved = (name: string) => cssVar(name)?.replaceAll("var(--shadow-ink)", shadowInk);

  it("keeps the resolved shadow strings identical to theme.css", () => {
    expect(EASY_SHADOW_CARD).toBe(resolved("shadow-card"));
    expect(EASY_SHADOW_RAISED).toBe(resolved("shadow-raised"));
    expect(EASY_SHADOW_OVERLAY).toBe(resolved("shadow-overlay"));
  });

  it("re-exports the single token source instead of a second copy", () => {
    expect([EASY_SHADOW_CARD, EASY_SHADOW_RAISED, EASY_SHADOW_OVERLAY]).toEqual([SHADOW.card, SHADOW.raised, SHADOW.overlay]);
  });

  it("maps antd shadow aliases onto card / raised / overlay", () => {
    expect(EASY_ANTD_THEME_TOKEN).toMatchObject({
      boxShadowTertiary: EASY_SHADOW_CARD,
      boxShadowCard: EASY_SHADOW_CARD,
      boxShadow: EASY_SHADOW_RAISED,
      boxShadowSecondary: EASY_SHADOW_RAISED,
      boxShadowDrawerRight: EASY_SHADOW_OVERLAY,
      boxShadowDrawerLeft: EASY_SHADOW_OVERLAY,
      boxShadowDrawerUp: EASY_SHADOW_OVERLAY,
      boxShadowDrawerDown: EASY_SHADOW_OVERLAY,
    });
  });
});
