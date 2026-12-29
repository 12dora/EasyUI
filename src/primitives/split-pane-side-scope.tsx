"use client";

/**
 * SplitPane 把「侧栏此刻是否单列堆叠」告诉侧栏里的组件(SectionNav 据此选胶囊条 / 目录)。
 *
 * 堆叠由 `stackBelow` 的 `ws-*` 容器查询决定,而容器查询读的是 **DOM 里最近的命名 `workspace` 容器**
 * (theme.css:`.easy-workspace`、`.ant-modal-body`、`.ant-drawer-body` —— AppShell 主区、Dialog / SlideOver 正文、
 * antd Modal / Drawer 正文、FormGrid 等)。这里从侧栏节点 `closest()` 找到同一个容器,量它的 content-box 宽度,
 * 按同一 rem 阈值 × 当前根字号比较 —— JS 与 CSS 看的是同一个盒子,与 React 上下文 / 全局工作区宽度无关:
 * - 找不到容器(普通 Portal 搬到 body、页面没有外壳):`ws-*` 永不命中,恒为堆叠;
 * - 首帧(服务端渲染与水合那一帧,还没找容器 / 还没量到宽度):按并排(桌面形态);挂载后在 layout 阶段同步找容器、
 *   量宽度,绘制前就改成真实形态(客户端渲染不闪;服务端 HTML 在水合前显示的是并排形态);
 * - 容器宽度为 0(隐藏页签 / 折叠面板):沿用上一次的判定。
 */
import { createContext, createElement, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import { BREAKPOINTS_REM } from "../breakpoints";
import type { SplitStackBelow } from "./split-pane-document";
import { isCompactWidth } from "./use-compact-layout";
import { useElementSize, type ElementSize } from "./use-element-size";

/** 与 theme.css 中 `container: workspace / inline-size` 的选择器一致。改一边必须改另一边。 */
export const WORKSPACE_CONTAINER_SELECTOR = ".easy-workspace, .ant-modal-body, .ant-drawer-body";

const STACK_REM = { "ws-md": BREAKPOINTS_REM.workspace.md, "ws-lg": BREAKPOINTS_REM.workspace.lg } as const;

/** `null` = 不在 SplitPane 侧栏里(主栏会显式重置,嵌套分栏的主栏不继承外层侧栏)。 */
const SplitSideContext = createContext<boolean | null>(null);

export interface SplitSideScopeProps {
  /** 侧栏传是否堆叠;主栏传 `null`。 */
  stacked: boolean | null;
  children?: ReactNode;
}

export function SplitSideScope({ stacked, children }: SplitSideScopeProps) {
  return createElement(SplitSideContext.Provider, { value: stacked }, children);
}

/** 所在 SplitPane 侧栏此刻是否单列堆叠;不在侧栏里时为 `null`(调用方走自己的判定)。 */
export function useSplitSideStacked(): boolean | null {
  return useContext(SplitSideContext);
}

/** `undefined` = 还没找过(首帧);`null` = 没有查询容器。 */
type QueryContainer = Element | null | undefined;

function useQueryContainer(ref: RefObject<HTMLElement | null>): QueryContainer {
  const [container, setContainer] = useState<QueryContainer>(undefined);
  // 每次提交都重找(`closest` 很便宜):分栏被搬到别的容器里也跟得上;没变时 setState 不重渲染。
  useLayoutEffect(() => {
    const found = ref.current?.parentElement?.closest(WORKSPACE_CONTAINER_SELECTOR) ?? null;
    setContainer(found);
  });
  return container;
}

/**
 * 分栏此刻是否堆叠(规则见模块注释)。`ref` 指向分栏里的任一节点(侧栏):从它往上找最近的查询容器。
 */
export function useSplitStacked(ref: RefObject<HTMLElement | null>, stackBelow: SplitStackBelow): boolean {
  const container = useQueryContainer(ref);
  const rem = STACK_REM[stackBelow];
  const select = useCallback(
    (size: ElementSize, previous: boolean | null | undefined): boolean | null =>
      size.width > 0 ? isCompactWidth(size.width, undefined, rem) : (previous ?? null),
    [rem],
  );
  const measured = useElementSize(container ?? null, { box: "content", axis: "width", select });
  if (container === undefined) return false;
  if (container === null) return true;
  return measured ?? false;
}

export interface SplitSidePaneProps {
  stackBelow: SplitStackBelow;
  className: string;
  children?: ReactNode;
}

/** `mode="panes"` 的侧栏节点:量堆叠并发布给子树(`split-pane.tsx` 本身可在服务端组件里用,量尺寸放在这里)。 */
export function SplitSidePane({ stackBelow, className, children }: SplitSidePaneProps) {
  const ref = useRef<HTMLDivElement>(null);
  const stacked = useSplitStacked(ref, stackBelow);
  return (
    <div ref={ref} data-part="split-pane-side" className={className}>
      <SplitSideScope stacked={stacked}>{children}</SplitSideScope>
    </div>
  );
}
