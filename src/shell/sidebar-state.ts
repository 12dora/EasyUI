"use client";

/**
 * EasyUI shell —— 侧栏收起 / 展开状态。
 *
 * 状态按浏览器持久化(localStorage),并按视口分两档各记一份:
 * - `wide`(≥80rem,默认字号下 1280px):默认展开;
 * - `narrow`(48–80rem,即 768–1279px):默认收起成 64px 窄轨。
 * 用户在某一档里切换只写这一档,另一档保持自己的记忆。
 *
 * 模块级单例 store + `useSyncExternalStore`:同一页面里所有订阅者(侧栏、快捷键、宿主)
 * 看到的是同一份快照;快照对象在状态不变时保持引用稳定。
 *
 * **服务端 / 首帧快照固定为 `{ hydrated: false, mode: "wide", collapsed: false }`**。
 * 客户端第一次订阅后才读媒体查询与存储并置 `hydrated: true`;在此之前侧栏用
 * `data-sidebar-state="auto"` 交给 CSS 按视口决定,避免 SSR 与水合不一致。
 */

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

import { BREAKPOINTS_REM, belowWidthQuery } from "../breakpoints";
import { isImeKeyEvent } from "../primitives/ime";

export const SIDEBAR_WIDTH = 200;
export const SIDEBAR_RAIL_WIDTH = 64;
/** narrow 档(仍是 md+ 桌面):视口宽度 < 80rem(Tailwind `xl`);写 rem 才能和 CSS 断点同随默认字号缩放。 */
export const SIDEBAR_NARROW_QUERY = belowWidthQuery(BREAKPOINTS_REM.viewport.xl);
/** 存的是「是否收起」:JSON `{"wide"?: boolean, "narrow"?: boolean}`。 */
export const SIDEBAR_STORAGE_KEY = "easyui.shell.sidebar";

export type SidebarMode = "wide" | "narrow";

export interface SidebarState {
  hydrated: boolean;
  mode: SidebarMode;
  collapsed: boolean;
}

type StoredCollapsed = Partial<Record<SidebarMode, boolean>>;

const SERVER_SNAPSHOT: SidebarState = Object.freeze({ hydrated: false, mode: "wide", collapsed: false });

const listeners = new Set<() => void>();
let snapshot: SidebarState = SERVER_SNAPSHOT;
let hydrated = false;
/** 内存里的那份记忆:存储不可用(隐私模式、配额满)时切换照样生效,只是不跨会话。 */
let memory: StoredCollapsed = {};
let detach: (() => void) | null = null;

function narrowList(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  return window.matchMedia(SIDEBAR_NARROW_QUERY);
}

function currentMode(): SidebarMode {
  return narrowList()?.matches ? "narrow" : "wide";
}

function parseStored(raw: string | null): StoredCollapsed {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
    const record = value as Record<string, unknown>;
    const out: StoredCollapsed = {};
    if (typeof record.wide === "boolean") out.wide = record.wide;
    if (typeof record.narrow === "boolean") out.narrow = record.narrow;
    return out;
  } catch {
    return {};
  }
}

/** 从 localStorage 刷新内存记忆;读取本身抛错(存储被禁用)时保留内存里的值。 */
function reloadMemory(): void {
  try {
    memory = parseStored(window.localStorage.getItem(SIDEBAR_STORAGE_KEY));
  } catch {
    // 存储不可用:沿用内存
  }
}

function persistMemory(): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // 写失败不影响本次会话的切换
  }
}

function emit(): void {
  for (const listener of listeners) listener();
}

/** 重新计算快照;字段都没变时保留旧对象(useSyncExternalStore 依赖引用稳定)。 */
function recompute(): void {
  if (!hydrated) return;
  const mode = currentMode();
  const collapsed = memory[mode] ?? mode === "narrow";
  if (snapshot.hydrated && snapshot.mode === mode && snapshot.collapsed === collapsed) return;
  snapshot = { hydrated: true, mode, collapsed };
  emit();
}

function onStorage(event: StorageEvent): void {
  if (event.key !== null && event.key !== SIDEBAR_STORAGE_KEY) return;
  reloadMemory();
  recompute();
}

/** 订阅媒体查询变化;老版本 Safari 只有 `addListener`。 */
function listenMedia(onChange: () => void): () => void {
  const list = narrowList();
  if (!list) return () => undefined;
  if (typeof list.addEventListener === "function") {
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }
  if (typeof list.addListener === "function") {
    list.addListener(onChange);
    return () => list.removeListener?.(onChange);
  }
  return () => undefined;
}

function attach(): () => void {
  const stopMedia = listenMedia(recompute);
  window.addEventListener("storage", onStorage);
  return () => {
    stopMedia();
    window.removeEventListener("storage", onStorage);
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (detach === null && typeof window !== "undefined") {
    detach = attach();
    // 每次重新挂上都重读一遍:无订阅期间视口 / 其他标签页可能已经改过。
    hydrated = true;
    reloadMemory();
    recompute();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && detach !== null) {
      detach();
      detach = null;
    }
  };
}

function getSnapshot(): SidebarState {
  return snapshot;
}

function getServerSnapshot(): SidebarState {
  return SERVER_SNAPSHOT;
}

function writeCollapsed(collapsed: boolean): void {
  if (typeof window === "undefined") return;
  reloadMemory();
  memory = { ...memory, [currentMode()]: collapsed };
  persistMemory();
  hydrated = true;
  recompute();
}

export function useSidebarState(): SidebarState & { toggle(): void; setCollapsed(collapsed: boolean): void } {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const toggle = useCallback(() => writeCollapsed(!getSnapshot().collapsed), []);
  const setCollapsed = useCallback((collapsed: boolean) => writeCollapsed(collapsed), []);
  return { ...state, toggle, setCollapsed };
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) return false;
  if ((target as HTMLElement).isContentEditable) return true;
  return target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])") !== null;
}

function isShortcutKey(event: KeyboardEvent): boolean {
  if (!(event.ctrlKey || event.metaKey)) return false;
  if (event.altKey || event.shiftKey) return false;
  return event.code === "Backslash" || event.key === "\\";
}

/** 目标在模态弹层(`aria-modal="true"`)或 `inert` 子树里:侧栏此刻不该被操作。 */
function isBlockedTarget(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) return false;
  return target.closest('[aria-modal="true"], [inert]') !== null;
}

/** 页面上有打开的原生模态 `<dialog>`(showModal)时整页都在它背后。 */
function hasOpenModalDialog(): boolean {
  if (typeof document === "undefined") return false;
  try {
    return document.querySelector("dialog:modal") !== null;
  } catch {
    // 不支持 :modal 伪类的环境
    return false;
  }
}

/** 元素是否可见:优先 `checkVisibility`(连同 visibility / opacity 隐藏一起算),没有时看有没有布局盒。 */
function isVisible(element: Element): boolean {
  if (typeof element.checkVisibility === "function") {
    return element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  }
  return element.getClientRects().length > 0;
}

/** 页面上有可见的 `aria-modal="true"` 弹层(antd 关闭后仍留着隐藏的 Modal 节点,所以要看可见性)。 */
function hasVisibleAriaModal(): boolean {
  if (typeof document === "undefined") return false;
  return Array.from(document.querySelectorAll('[aria-modal="true"]')).some(isVisible);
}

function shouldHandle(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || isImeKeyEvent(event)) return false;
  if (!isShortcutKey(event) || isEditableTarget(event.target)) return false;
  return !isBlockedTarget(event.target) && !hasOpenModalDialog() && !hasVisibleAriaModal();
}

/**
 * 全局快捷键 Ctrl+\(macOS ⌘\)切换侧栏;输入框内、输入法组合中、已被处理的事件一律放过,
 * 模态弹层 / inert 子树里、或有打开的模态对话框 / 可见的 aria-modal 弹层时也放过。侧栏不可见(手机)时由调用方传 `enabled=false`。
 */
export function useSidebarShortcut(onToggle: () => void, enabled = true): void {
  const latest = useRef(onToggle);
  useEffect(() => {
    latest.current = onToggle;
  }, [onToggle]);

  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!shouldHandle(event)) return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}

interface NavigatorWithUAData extends Navigator {
  userAgentData?: { platform?: string };
}

function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as NavigatorWithUAData;
  const platform = nav.userAgentData?.platform || nav.platform || "";
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/** 快捷键提示文本(只用于按钮 `title`):Apple 平台 `⌘\`,其他 `Ctrl+\`;服务端恒为后者。 */
export function sidebarShortcutHint(): string {
  return isApplePlatform() ? "⌘\\" : "Ctrl+\\";
}
