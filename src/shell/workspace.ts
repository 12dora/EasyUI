"use client";

/**
 * 工作区(workspace)= AppShell 的 `<main>` 内容盒。页面内容按它的宽度自适应,而不是按视口:
 * 侧栏收起 / 展开、窄屏模式都会改变内容可用宽度,视口断点感知不到这些变化。
 *
 * CSS 侧见 theme.css 的 WORKSPACE 段(`.easy-workspace` 容器 + `ws-*` 变体);
 * 这里是 JS 侧的同一套断点:AppShell 用 `useWorkspaceObserver` 观测 `<main>`,
 * 写进模块级 store,任意组件用 `useWorkspaceWidth` / `useWorkspaceAtLeast` 读取。
 * 说明文档:docs/WORKSPACE.md。
 */

import { createContext, createElement, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode, type RefObject } from "react";

import { BREAKPOINTS_REM, DEFAULT_ROOT_FONT_PX, readRootFontPx, type WorkspaceBreakpoint } from "../breakpoints";
import { useElementSize } from "../primitives/use-element-size";

/** 工作区断点(rem)见 `breakpoints.ts` 的 `BREAKPOINTS_REM.workspace`;theme.css 的 `@custom-variant ws-*` 手写同一组值,`breakpoints.test.ts` 核对。容器查询按 rem 解析(随根字号缩放),所以 JS 侧的比较也按 rem × 当前根字号算。 */
export type { WorkspaceBreakpoint };
export const WORKSPACE_CLASS = "easy-workspace";

// ---- 模块级 store:发布「当前所有者」的宽度 ----
// 正常页面只有一个工作区(AppShell 的 main);但切换外壳 / 并存的过渡期可能同时挂着几个观测者。
// 按挂载顺序压栈,栈顶是所有者;所有者卸载时把所有权交还给上一个仍在的观测者(宽度不会卡在 null)。
let currentWidth: number | null = null;
let rootFontPx = DEFAULT_ROOT_FONT_PX;
const owners: HTMLElement[] = [];
const lastWidths = new Map<HTMLElement, number>();
const listeners = new Set<() => void>();

function publish(width: number | null, fontPx: number): void {
  if (width === currentWidth && fontPx === rootFontPx) return;
  currentWidth = width;
  rootFontPx = fontPx;
  for (const listener of listeners) listener();
}

function currentOwner(): HTMLElement | null {
  return owners[owners.length - 1] ?? null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): number | null {
  return currentWidth;
}

// 服务端没有工作区:一律 null,首帧水合后再由观测结果填上。
function getServerSnapshot(): null {
  return null;
}

function releaseOwner(element: HTMLElement): void {
  const index = owners.lastIndexOf(element);
  if (index >= 0) owners.splice(index, 1);
  lastWidths.delete(element);
  const next = currentOwner();
  // 交还给上一个观测者(用它最近一次的测量);一个都不剩才回到「未知」(根字号也回到默认)。
  if (next) publish(lastWidths.get(next) ?? null, rootFontPx);
  else publish(null, DEFAULT_ROOT_FONT_PX);
}

// ---- 所有权作用域:外壳 / 外框把子树标成「已在某个工作区所有者之内」----
// 嵌套的外框(陈列站把 CompactAppFrame 关进 AppShell 的 main、宿主在外壳里预览打印页)不再登记,
// 所有者恒为最外层,与挂载顺序无关;嵌套外框的根节点也不再渲染第二个 `<main>` 地标。
const WorkspaceOwnerContext = createContext(false);

/** 是否已在某个工作区所有者(AppShell / CompactAppFrame / WorkspaceFrame)之内。 */
export function useInsideWorkspaceOwner(): boolean {
  return useContext(WorkspaceOwnerContext);
}

/** 工作区所有者把自己的内容包在这里:其中再调用的 `useWorkspaceObserver` 不登记。 */
export function WorkspaceOwnerScope({ children }: { children: ReactNode }) {
  return createElement(WorkspaceOwnerContext.Provider, { value: true }, children);
}

export interface WorkspaceObserverOptions {
  /**
   * 全屏层(盖住外壳的设计器等):即使在另一个所有者之内也登记。挂载期间压到栈顶成为所有者,
   * 卸载时把所有权交还给底下的工作区。层内容仍需包在 `WorkspaceOwnerScope` 里。
   */
  layer?: boolean;
}

/**
 * AppShell / 外框在自己的工作区节点上调用:`useElementSize`(content-box 宽度)→ 共享 store。
 * 已在另一个所有者之内(`WorkspaceOwnerScope` 下)时不登记、不测量 —— 最外层所有者说了算;
 * `layer: true` 的全屏层例外(它盖住了外壳,打开期间它就是工作区)。
 * 量到 0(未布局 / `display: none`)按「未知」处理,不发布 0 宽度。
 */
export function useWorkspaceObserver(ref: RefObject<HTMLElement | null>, options: WorkspaceObserverOptions = {}): void {
  const skip = useContext(WorkspaceOwnerContext) && options.layer !== true;
  const { width } = useElementSize(ref, { enabled: !skip });
  // 登记先于发布:同一次提交里,本 effect 先把自己压栈,下面的发布才认得出所有者。
  useEffect(() => {
    const element = ref.current;
    if (skip || !element) return undefined;
    owners.push(element);
    return () => releaseOwner(element);
  }, [ref, skip]);
  useEffect(() => {
    const element = ref.current;
    if (skip || !element || width <= 0) return;
    // 非所有者也记下自己的宽度,轮到它接管时直接可用。
    lastWidths.set(element, width);
    if (currentOwner() === element) publish(width, readRootFontPx());
  }, [ref, skip, width]);
}

/** 工作区 content-box 宽度(px);服务端、首次测量前、AppShell 之外均为 null。 */
export function useWorkspaceWidth(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * width >= 断点(rem × 根字号,与 `ws-*` 容器查询同口径);宽度未知时为 null。
 * 只在跨越断点时触发重渲染。
 */
export function useWorkspaceAtLeast(bp: WorkspaceBreakpoint): boolean | null {
  const rem = BREAKPOINTS_REM.workspace[bp];
  const select = useCallback(() => (currentWidth === null ? null : currentWidth >= rem * rootFontPx), [rem]);
  return useSyncExternalStore(subscribe, select, getServerSnapshot);
}

let pendingFrame = false;

/**
 * 派发一次 window "resize"(同一帧内多次调用合并为一次),
 * 让只监听窗口 resize 的旧组件(图表、虚拟列表等)在侧栏宽度变化后重新测量。
 */
export function notifyWorkspaceResized(): void {
  if (typeof window === "undefined" || pendingFrame) return;
  pendingFrame = true;
  const fire = () => {
    pendingFrame = false;
    window.dispatchEvent(new Event("resize"));
  };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(fire);
  else window.setTimeout(fire, 16);
}
