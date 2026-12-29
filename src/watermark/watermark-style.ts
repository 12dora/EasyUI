"use client";

/**
 * 明水印的视觉参数(唯一来源):颜色取主题的 `--ink` 令牌,透明度 / 字号 / 间距取站点设置
 * (`visibleOpacity` / `visibleFontSize` / `visibleGap`),字体取 `--font-sans`;深色主题透明度按 ×0.8。
 * 隐水印的像素参数在 `./codec`(`DEFAULT_CODEC_STYLE`),这里只给它当前屏幕的深浅色。
 *
 * canvas 不认 `var(--x)`,所以运行时从 `<html>` 的计算样式里读出令牌的实际值;读不到时用缺省值。
 */
import { useMemo, useSyncExternalStore } from "react";

import type { ResolvedColorScheme } from "../appearance/types";
import { DEFAULT_WATERMARK_SETTINGS, WATERMARK_VISIBLE_LIMITS, type WatermarkSettings } from "./types";

/** 明水印旋转角(度,逆时针为负,同 antd Watermark)。 */
export const WATERMARK_ROTATE = -22;

/** 深色底上透明度的系数(近黑底对亮度更敏感)。 */
const DARK_ALPHA_FACTOR = 0.8;
/** 令牌读不到时的墨色(浅色 / 深色主题的 `--ink`)。 */
const FALLBACK_INK: Record<ResolvedColorScheme, string> = { light: "31 35 41", dark: "232 234 237" };
const FALLBACK_FONT = "sans-serif";

/** 明水印用到的三项设置。 */
export type WatermarkVisibleSettings = Pick<WatermarkSettings, "visibleOpacity" | "visibleFontSize" | "visibleGap">;

export interface WatermarkVisualStyle {
  /** 明水印文字颜色(rgba,透明度已按设置与深浅色算好)。 */
  color: string;
  fontFamily: string;
  /** 明水印字号(px)。 */
  fontSize: number;
  /** 明水印块间距(px,横纵相同)。 */
  gap: number;
  /** 屏幕当前的深浅色(隐水印按它画;打印转浅色不影响它)。 */
  screenScheme: ResolvedColorScheme;
}

type Limit = { readonly min: number; readonly max: number; readonly step: number };

/** 越界 / 非数字时就近夹回范围,并对齐到步长(从 min 起算;服务端也校验,这里防宿主给错值把水印画坏)。 */
function clampTo(value: number, limit: Limit, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  const snapped = limit.min + Math.round((value - limit.min) / limit.step) * limit.step;
  return Math.min(limit.max, Math.max(limit.min, snapped));
}

/** 三项设置夹回 `WATERMARK_VISIBLE_LIMITS` 并对齐步长(深浅 / 字号取整,间距取 8 的档位)。 */
export function clampVisibleSettings(settings: WatermarkVisibleSettings): WatermarkVisibleSettings {
  return {
    visibleOpacity: clampTo(settings.visibleOpacity, WATERMARK_VISIBLE_LIMITS.opacity, DEFAULT_WATERMARK_SETTINGS.visibleOpacity),
    visibleFontSize: clampTo(settings.visibleFontSize, WATERMARK_VISIBLE_LIMITS.fontSize, DEFAULT_WATERMARK_SETTINGS.visibleFontSize),
    visibleGap: clampTo(settings.visibleGap, WATERMARK_VISIBLE_LIMITS.gap, DEFAULT_WATERMARK_SETTINGS.visibleGap),
  };
}

function cssVar(root: Element | null, name: string): string {
  if (!root || typeof getComputedStyle !== "function") return "";
  return getComputedStyle(root).getPropertyValue(name).trim();
}

/** `"31 35 41"` / `"31, 35, 41"` → `[31, 35, 41]`;格式不对返回 null。 */
function rgbTriplet(value: string): [number, number, number] | null {
  const parts = value.split(/[\s,]+/).filter(Boolean).map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return null;
  return [parts[0]!, parts[1]!, parts[2]!];
}

/** 明水印透明度:设置百分比 / 100,深色 ×0.8(保留 4 位小数,颜色串稳定)。 */
function visibleAlpha(opacity: number, scheme: ResolvedColorScheme): number {
  const alpha = (opacity / 100) * (scheme === "dark" ? DARK_ALPHA_FACTOR : 1);
  return Math.round(alpha * 10_000) / 10_000;
}

export interface ResolveWatermarkStyleOptions {
  /** 读令牌的根节点;缺省 `<html>`(无 DOM 时为 null,全部取缺省)。 */
  root?: Element | null;
  /** 打印(纸面恒为白底):明水印强制浅色一档;当前是深色主题时 `--ink` 是浅色墨,改用浅色缺省墨色。 */
  forceLight?: boolean;
}

/** 按当前深浅色与设置算出水印的视觉参数(在浏览器里调;无 DOM 时令牌取缺省)。 */
export function resolveWatermarkStyle(
  scheme: ResolvedColorScheme,
  settings: WatermarkVisibleSettings = DEFAULT_WATERMARK_SETTINGS,
  { root = typeof document === "undefined" ? null : document.documentElement, forceLight = false }: ResolveWatermarkStyleOptions = {},
): WatermarkVisualStyle {
  const effective: ResolvedColorScheme = forceLight ? "light" : scheme;
  const token = scheme === effective ? rgbTriplet(cssVar(root, "--ink")) : null;
  const [r, g, b] = token ?? rgbTriplet(FALLBACK_INK[effective])!;
  const { visibleOpacity, visibleFontSize, visibleGap } = clampVisibleSettings(settings);
  return {
    color: `rgba(${r}, ${g}, ${b}, ${visibleAlpha(visibleOpacity, effective)})`,
    fontFamily: cssVar(root, "--font-sans") || FALLBACK_FONT,
    fontSize: visibleFontSize,
    gap: visibleGap,
    screenScheme: scheme,
  };
}

/** `<html>` 上决定配色的属性;变化即重读令牌。 */
const APPEARANCE_ATTRIBUTES = ["data-theme", "data-color-scheme", "data-accent"];

/** 正在打印(beforeprint → afterprint,或 `print` 媒体查询命中):明水印改用浅色一档重画。 */
let printing = false;

function subscribeAppearance(onChange: () => void): () => void {
  if (typeof MutationObserver === "undefined" || typeof document === "undefined") return () => undefined;
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: APPEARANCE_ATTRIBUTES });
  const setPrinting = (next: boolean) => () => {
    printing = next;
    onChange();
  };
  const before = setPrinting(true);
  const after = setPrinting(false);
  window.addEventListener("beforeprint", before);
  window.addEventListener("afterprint", after);
  const media = typeof window.matchMedia === "function" ? window.matchMedia("print") : null;
  const onMedia = (event: MediaQueryListEvent) => setPrinting(event.matches)();
  media?.addEventListener?.("change", onMedia);
  return () => {
    observer.disconnect();
    window.removeEventListener("beforeprint", before);
    window.removeEventListener("afterprint", after);
    media?.removeEventListener?.("change", onMedia);
  };
}

function appearanceKey(): string {
  const root = document.documentElement;
  return [...APPEARANCE_ATTRIBUTES.map((name) => root.getAttribute(name) ?? ""), printing ? "print" : ""].join("|");
}

/** 明水印配色:`auto` 随主题(打印时自动转浅色);`light` 恒为浅色(打印纸面恒白底)。 */
export type WatermarkScheme = "auto" | "light";

/**
 * 当前配色与设置下的水印视觉参数:直接读 `<html>` 的外观属性(AppearanceProvider 写的那一份,没有 Provider 也成立),
 * 属性变化(切深色 / 换主题)或三项设置变化即重算;打印前(beforeprint)强制浅色重画、打印后(afterprint)恢复。
 * `scheme="light"` 时明水印恒为浅色(打印纸面)。服务端与水合首帧为 `null`(水印只在客户端画)。
 */
export function useWatermarkStyle(settings: WatermarkVisibleSettings, scheme: WatermarkScheme = "auto"): WatermarkVisualStyle | null {
  const key = useSyncExternalStore(subscribeAppearance, appearanceKey, () => null);
  const { visibleOpacity, visibleFontSize, visibleGap } = settings;
  return useMemo(() => {
    if (key === null) return null;
    const parts = key.split("|");
    const current: ResolvedColorScheme = parts[1] === "dark" ? "dark" : "light";
    const forceLight = scheme === "light" || parts[3] === "print";
    return resolveWatermarkStyle(current, { visibleOpacity, visibleFontSize, visibleGap }, { forceLight });
  }, [key, scheme, visibleOpacity, visibleFontSize, visibleGap]);
}

/** 明水印样式的稳定键(重画判定用;透明度在 `color` 里)。 */
export function watermarkStyleKey(style: WatermarkVisualStyle | null): string {
  return style ? `${style.color}|${style.fontFamily}|${style.fontSize}|${style.gap}` : "";
}
