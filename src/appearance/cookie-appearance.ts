"use client";

/**
 * 客户端渲染的根(Next `global-error` 等)补外观:内联引导脚本在这类根里不会执行,React 还会清掉 `<html>` 上的属性,
 * 所以读 cookie → 按 matchMedia 解析 `system` → `applyAppearance` 要在客户端自己做一遍。宿主不再手写这三行。
 */

import { useEffect, useLayoutEffect } from "react";

import { applyAppearance, parseAppearanceCookie, prefersDarkColorScheme, resolveColorScheme } from "./resolve";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * 把 cookie 里的外观写到 `<html>`(`root` 可换成别的根元素);返回是否写了。
 * 没有 cookie 或 cookie 不合约时什么也不做(也不写 cookie),服务端调用同样是空操作。
 */
export function applyCookieAppearance(root?: HTMLElement): boolean {
  if (typeof document === "undefined") return false;
  const stored = parseAppearanceCookie(document.cookie);
  if (!stored) return false;
  const colorScheme = resolveColorScheme(stored.colorScheme, prefersDarkColorScheme());
  applyAppearance(root ?? document.documentElement, { theme: stored.theme, accent: stored.accent, colorScheme });
  return true;
}

/** 挂载时(布局阶段,先于首帧绘制)调一次 `applyCookieAppearance()`;给没有 `AppearanceProvider` 的客户端根用。 */
export function useCookieAppearance(): void {
  useIsomorphicLayoutEffect(() => { applyCookieAppearance(); }, []);
}
