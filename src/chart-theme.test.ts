// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import {
  CHART_ACTION_VARS,
  CHART_ANIMATION,
  CHART_DIVERGING_VARS,
  CHART_HEIGHT,
  CHART_SEMANTIC_VARS,
  CHART_SEQUENTIAL_VARS,
  CHART_SERIES_SOFT_VARS,
  CHART_SERIES_STRONG_VARS,
  CHART_SERIES_VARS,
  CHART_TOKENS,
  chartFallbackColor,
  resolveChartColor,
} from "./chart-theme";
import { appearanceTokens, hexToRgb } from "./tokens";

/** 清掉用例写到 <html> 上的变量与外观属性。 */
function resetRoot() {
  document.documentElement.style.removeProperty("--chart-2");
  document.documentElement.style.removeProperty("--hairline");
  document.documentElement.style.removeProperty("--action");
  for (const name of ["data-theme", "data-color-scheme", "data-accent"]) document.documentElement.removeAttribute(name);
}

afterEach(resetRoot);

describe("chart-theme", () => {
  it("exposes the chart colour system and fixed geometry", () => {
    expect(CHART_TOKENS.series).toHaveLength(10);
    expect(CHART_TOKENS.series[0]).toBe("rgb(var(--chart-1))");
    expect(CHART_TOKENS.series[9]).toBe("rgb(var(--chart-10))");
    expect(CHART_TOKENS.seriesStrong).toHaveLength(10);
    expect(CHART_TOKENS.seriesStrong[0]).toBe("rgb(var(--chart-1-strong))");
    expect(CHART_TOKENS.seriesStrong[9]).toBe("rgb(var(--chart-10-strong))");
    expect(CHART_TOKENS.seriesSoft).toHaveLength(10);
    expect(CHART_TOKENS.seriesSoft[2]).toBe("rgb(var(--chart-3-soft))");
    expect(CHART_TOKENS.sequential).toHaveLength(7);
    expect(CHART_TOKENS.sequential[6]).toBe("rgb(var(--chart-seq-7))");
    expect(CHART_TOKENS.diverging.negative).toEqual(["rgb(var(--chart-div-neg-1))", "rgb(var(--chart-div-neg-2))", "rgb(var(--chart-div-neg-3))"]);
    expect(CHART_TOKENS.diverging.mid).toBe("rgb(var(--chart-div-mid))");
    expect(CHART_TOKENS.diverging.positive[2]).toBe("rgb(var(--chart-div-pos-3))");
    expect(CHART_TOKENS.grid).toBe("rgb(var(--hairline))");
    expect(CHART_HEIGHT).toBe(240);
    expect(CHART_ANIMATION).toEqual({ durationMs: 600, easing: "ease-out" });
  });

  it("semantic series stay on status tokens and are not in the categorical list", () => {
    expect(CHART_TOKENS.semantic).toEqual({
      success: "rgb(var(--evergreen-ink))",
      warning: "rgb(var(--status-pending-ink))",
      danger: "rgb(var(--signal-ink))",
    });
    for (const name of Object.values(CHART_SEMANTIC_VARS)) expect(CHART_SERIES_VARS as readonly string[]).not.toContain(name);
    expect([...CHART_TOKENS.series, ...CHART_TOKENS.seriesStrong].join(" ")).not.toMatch(/evergreen|status-|signal|plum|bond|ink-soft|amber/);
  });

  it("resolves a CSS variable at runtime", () => {
    document.documentElement.style.setProperty("--chart-2", "79 70 229");
    expect(resolveChartColor("--chart-2")).toBe("rgb(79, 70, 229)");
    expect(resolveChartColor("--chart-2", 0.5)).toBe("rgba(79, 70, 229, 0.5)");
  });

  it("ignores an alpha suffix in the variable", () => {
    document.documentElement.style.setProperty("--hairline", "226 232 240 / 1");
    expect(resolveChartColor("--hairline")).toBe("rgb(226, 232, 240)");
  });

  it("falls back to the default appearance's hex when the variable is missing", () => {
    const chart3 = appearanceTokens("navy", "light", null).chart.series[2];
    expect(resolveChartColor("--chart-3")).toBe(chart3);
    expect(resolveChartColor("--chart-3", 0.2)).toBe(`rgba(${hexToRgb(chart3).join(", ")}, 0.2)`);
  });

  it("the fallback follows the appearance attributes on <html> (dark stays dark)", () => {
    const root = document.documentElement;
    root.setAttribute("data-theme", "jade");
    root.setAttribute("data-color-scheme", "dark");
    const dark = appearanceTokens("jade", "dark", null);
    expect(chartFallbackColor("--paper")).toBe(dark.color.paper);
    expect(resolveChartColor("--ink")).toBe(dark.color.ink);
    expect(chartFallbackColor("--paper")).not.toBe(appearanceTokens("navy", "light", null).color.paper);
    root.setAttribute("data-accent", "rouge");
    expect(chartFallbackColor("--chart-1-strong")).toBe(appearanceTokens("jade", "dark", "rouge").color.amber);
    expect(chartFallbackColor("--chart-1")).toBe(appearanceTokens("jade", "dark", "rouge").chart.series[0]);
    expect(chartFallbackColor("--chart-4")).toBe(appearanceTokens("jade", "dark", "rouge").chart.series[3]);
  });

  it("ignores unknown attribute values and uses the default appearance", () => {
    document.documentElement.setAttribute("data-theme", "legacy");
    expect(chartFallbackColor("--hairline")).toBe(appearanceTokens("navy", "light", null).color.hairline);
  });

});

describe("chart-theme fallback", () => {
  it("fallback covers every chart variable (series / strong / soft / sequential / diverging / semantic)", () => {
    const { chart, color, status } = appearanceTokens("navy", "light", null);
    CHART_SERIES_VARS.forEach((name, i) => expect(chartFallbackColor(name), name).toBe(chart.series[i]));
    CHART_SERIES_STRONG_VARS.forEach((name, i) => expect(chartFallbackColor(name), name).toBe(chart.seriesStrong[i]));
    CHART_SERIES_SOFT_VARS.forEach((name, i) => expect(chartFallbackColor(name), name).toBe(chart.seriesSoft[i]));
    CHART_SEQUENTIAL_VARS.forEach((name, i) => expect(chartFallbackColor(name), name).toBe(chart.sequential[i]));
    CHART_DIVERGING_VARS.negative.forEach((name, i) => expect(chartFallbackColor(name), name).toBe(chart.diverging.negative[i]));
    CHART_DIVERGING_VARS.positive.forEach((name, i) => expect(chartFallbackColor(name), name).toBe(chart.diverging.positive[i]));
    expect(chartFallbackColor(CHART_DIVERGING_VARS.mid)).toBe(chart.diverging.mid);
    expect(chartFallbackColor("--evergreen-ink")).toBe(color.evergreenInk);
    expect(chartFallbackColor("--status-pending-ink")).toBe(status.pendingInk);
    expect(chartFallbackColor("--signal-ink")).toBe(color.signalInk);
  });

  it("covers the action colour family (the primary series can follow the accent)", () => {
    const tokens = appearanceTokens("navy", "light", null).color;
    expect([...CHART_ACTION_VARS]).toEqual(["--action", "--action-hover", "--action-soft", "--action-ink", "--on-action"]);
    expect(chartFallbackColor("--action")).toBe(tokens.action);
    expect(chartFallbackColor("--action-hover")).toBe(tokens.actionHover);
    expect(chartFallbackColor("--action-soft")).toBe(tokens.actionSoft);
    expect(chartFallbackColor("--action-ink")).toBe(tokens.actionInk);
    expect(chartFallbackColor("--on-action")).toBe(tokens.onAction);
  });

  it("the action fallback follows the accent on <html>", () => {
    document.documentElement.setAttribute("data-accent", "rouge");
    expect(resolveChartColor("--action")).toBe(appearanceTokens("navy", "light", "rouge").color.action);
  });

  it("resolveChartColor reads only the current value (call it again after the appearance changes)", () => {
    document.documentElement.style.setProperty("--action", "15 23 42");
    const before = resolveChartColor("--action");
    document.documentElement.style.setProperty("--action", "190 18 60");
    expect(before).toBe("rgb(15, 23, 42)");
    expect(resolveChartColor("--action")).toBe("rgb(190, 18, 60)");
    expect(before).not.toBe(resolveChartColor("--action"));
  });
});
