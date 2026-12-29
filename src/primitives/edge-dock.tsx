"use client";

/**
 * 视口边缘停靠原语 —— `RecordNavigator` 与 `FloatingBar` 共用这一份实现:
 * - 收起状态(受控 `collapsed` / 非受控 localStorage,不给键时只记在本次挂载内);
 * - 焦点交接(点收起 / 滑动收起 → 停靠标签;点标签 → 收起按钮;受控宿主不改值时下一帧作废,外部改值不抢焦点);
 * - 动效与隐藏属性(定位外壳不做变换,表面滑向视口右边缘缩小淡出,不在场的一面 `inert` + `aria-hidden`);
 * - 触屏水平右滑收起(`useEdgeDockSwipe`);
 * - 右边缘停靠标签(`EdgeDockTab`):支持顶边 / 底边、底部障碍物让位与表面色调透传。
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { Icon } from "../icons/icon";
import { useDocumentMotionLevel, useInsideMotionPolicy, useMotion, useMotionDomLevel } from "../motion-policy";
import { useEdgeDockSwipe, type EdgeDockSwipeResult } from "./edge-dock-swipe";

export { EDGE_DOCK_SWIPE_SLOP_PX, EDGE_DOCK_SWIPE_THRESHOLD_PX, type EdgeDockSwipeResult } from "./edge-dock-swipe";

export type EdgeDockEdge = "top" | "bottom";

/** 顶边安全区下方居中;完整字面量供 Tailwind 扫描。 */
export const EDGE_DOCK_TOP_CLASS = "top-[calc(0.75rem+env(safe-area-inset-top,0px))]";
/** 底边居中:离视口底 max(1rem + 手机底部导航 + 安全区, 1rem + 障碍物让位)。完整字面量供 Tailwind 扫描。 */
export const EDGE_DOCK_BOTTOM_CLASS =
  "bottom-[max(calc(1rem+var(--easy-float-nav,0px)+var(--easy-safe-bottom-viewport,0px)),calc(1rem+var(--easy-record-nav-lift,0px)))]";

const EDGE_OFFSET: Record<EdgeDockEdge, string> = {
  top: EDGE_DOCK_TOP_CLASS,
  bottom: EDGE_DOCK_BOTTOM_CLASS,
};

// 收起 / 展开动效:出现的一面不过渡 visibility(立即可见,焦点交接才能落上去),隐藏的一面过渡它(动画末尾才隐藏)。
const MOTION_CLASS = "duration-[var(--duration-base)] ease-[var(--ease-out-paper)]";
export const EDGE_DOCK_SHOWN_MOTION = `${MOTION_CLASS} transition-[transform,opacity]`;
export const EDGE_DOCK_HIDDEN_MOTION = `${MOTION_CLASS} transition-[transform,opacity,visibility] invisible opacity-0`;

const BAR_SHOWN: Record<EdgeDockEdge, string> = {
  top: `${EDGE_DOCK_SHOWN_MOTION} origin-top-right`,
  bottom: `${EDGE_DOCK_SHOWN_MOTION} origin-bottom-right`,
};
const BAR_DOCKED: Record<EdgeDockEdge, string> = {
  top: `${EDGE_DOCK_HIDDEN_MOTION} origin-top-right [transform:translateX(calc(50vw-50%))_scale(0.4)]`,
  bottom: `${EDGE_DOCK_HIDDEN_MOTION} origin-bottom-right [transform:translateX(calc(50vw-50%))_scale(0.4)]`,
};

const DOCK_BASE_CLASS =
  "flex h-10 w-7 items-center justify-center rounded-l-[var(--radius-surface)] border border-r-0 shadow-raised [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11";
export const EDGE_DOCK_NEUTRAL_TAB_CLASS = "border-hairline bg-paper text-ink-soft hover:text-ink";
const DOCK_HIDDEN_CLASS = `${EDGE_DOCK_HIDDEN_MOTION} [transform:translateX(100%)]`;

/** 悬浮条定位外壳类(fixed、居中、z-40 低于模态层;收起态不接指针)。 */
export function edgeDockBarClass(edge: EdgeDockEdge, docked: boolean): string {
  const base = `fixed inset-x-0 z-40 mx-auto ${EDGE_OFFSET[edge]}`;
  return docked ? `${base} pointer-events-none` : base;
}

/** 悬浮条表面的收起 / 展开动效类(不可收起时返回空串;展开且可收起时允许纵向触屏滚动与双指缩放)。 */
export function edgeDockSurfaceMotionClass(edge: EdgeDockEdge, collapsible: boolean, docked: boolean, dragging = false): string {
  if (!collapsible) return "";
  if (docked) return BAR_DOCKED[edge];
  const dragClass = dragging ? "select-none" : "";
  return `${BAR_SHOWN[edge]} [touch-action:pan-y_pinch-zoom] ${dragClass}`.trim();
}

/** 底部障碍物让位的 CSS 变量(只在底边且有让位时写入)。 */
export function edgeDockLiftStyle(lift: number): CSSProperties | undefined {
  return lift > 0 ? ({ "--easy-record-nav-lift": `${lift}px` } as CSSProperties) : undefined;
}

/** 不在场的一面(收起时的悬浮条、展开时的停靠标签):不可交互、对读屏隐藏。 */
export function edgeDockHiddenAttributes(hidden: boolean) {
  return hidden ? { inert: true, "aria-hidden": true as const } : {};
}

/** 隐私模式 / 禁用存储 / 服务端:一律当作未收起,写入静默失败。 */
function readCollapsed(key: string | undefined): boolean {
  if (!key) return false;
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeCollapsed(key: string | undefined, collapsed: boolean): void {
  if (!key) return;
  try {
    if (collapsed) window.localStorage.setItem(key, "1");
    else window.localStorage.removeItem(key);
  } catch {
    // 存储不可用:只在本次挂载内记住。
  }
}

export interface EdgeDockOptions {
  /** 是否启用收起停靠(如 inline / collapsible={false} 时为 false)。 */
  enabled: boolean;
  /** 受控收起状态;给了就不读写 localStorage,由 `onCollapsedChange` 回写。 */
  collapsed?: boolean;
  /** 收起 / 展开时回调(受控与非受控都调)。 */
  onCollapsedChange?: (collapsed: boolean) => void;
  /** 完整的 localStorage 键;不给时只在本次挂载内记住。 */
  storageKey?: string;
}

/** 收起状态:受控(`collapsed`)或非受控(localStorage / 组件内)。`enabled=false` 时恒为展开。 */
function useCollapsedState({ enabled, collapsed, onCollapsedChange, storageKey }: EdgeDockOptions): [boolean, (next: boolean) => void] {
  const [stored, setStored] = useState(() => readCollapsed(storageKey));
  const [readKey, setReadKey] = useState(storageKey);
  if (readKey !== storageKey) {
    setReadKey(storageKey);
    setStored(readCollapsed(storageKey));
  }
  const controlled = collapsed !== undefined;
  const change = useRef(onCollapsedChange);
  useEffect(() => {
    change.current = onCollapsedChange;
  });
  const set = useCallback(
    (next: boolean) => {
      if (!controlled) {
        setStored(next);
        writeCollapsed(storageKey, next);
      }
      change.current?.(next);
    },
    [controlled, storageKey],
  );
  return [enabled && (controlled ? collapsed : stored), set];
}

/**
 * 用户收起 / 展开后把焦点交给另一面(收起 → 停靠标签,展开 → 收起按钮);挂载、受控外部改值时不抢焦点。
 * 受控宿主没有跟着改值时,下一帧作废,之后外部改值不会再抢焦点。
 */
function useHandoffFocus(collapsed: boolean, tab: HTMLButtonElement | null, collapseButton: HTMLButtonElement | null): (next: boolean) => void {
  const pending = useRef<boolean | null>(null);
  const frame = useRef(0);
  useLayoutEffect(() => {
    if (pending.current !== collapsed) return;
    pending.current = null;
    (collapsed ? tab : collapseButton)?.focus();
  });
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return useCallback((next: boolean) => {
    pending.current = next;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      pending.current = null;
    });
  }, []);
}

export interface EdgeDockState {
  collapsed: boolean;
  collapse: () => void;
  expand: () => void;
  collapseRef: (node: HTMLButtonElement | null) => void;
  tabRef: (node: HTMLButtonElement | null) => void;
  /** 处在 MotionPolicy 内时写到浮层根上的 `data-easy-motion`。 */
  motion: string | undefined;
  swipe: EdgeDockSwipeResult;
}

/** 悬浮条停靠机制的唯一实现:状态 + 存储 + 焦点交接 + 动效档位 + 水平滑动收起。 */
export function useEdgeDock(options: EdgeDockOptions): EdgeDockState {
  const [collapsed, setCollapsed] = useCollapsedState(options);
  const [tab, setTab] = useState<HTMLButtonElement | null>(null);
  const [collapseButton, setCollapseButton] = useState<HTMLButtonElement | null>(null);
  const handOffFocus = useHandoffFocus(collapsed, tab, collapseButton);
  const policyLevel = useMotionDomLevel();
  const insidePolicy = useInsideMotionPolicy();
  const motion = insidePolicy ? policyLevel : undefined;
  const documentLevel = useDocumentMotionLevel();
  const exitSpec = useMotion("exit");
  const animated = exitSpec !== null && documentLevel !== "none";

  const collapse = useCallback(() => {
    handOffFocus(true);
    setCollapsed(true);
  }, [handOffFocus, setCollapsed]);

  const expand = useCallback(() => {
    handOffFocus(false);
    setCollapsed(false);
  }, [handOffFocus, setCollapsed]);

  const swipe = useEdgeDockSwipe({ enabled: options.enabled && !collapsed, animated, onCollapse: collapse });
  return { collapsed, collapse, expand, collapseRef: setCollapseButton, tabRef: setTab, motion, swipe };
}

export interface EdgeDockTabProps {
  edge: EdgeDockEdge;
  shown: boolean;
  lift?: number;
  ariaLabel: string;
  title?: string;
  /** 标签里的图标;缺省为展开双箭头 `chevronsLeft`。 */
  icon?: ReactNode;
  /** 标签表面色调类(缺省中性白纸面)。 */
  toneClass?: string;
  /** 写到标签按钮上的 `data-tone`(可选)。 */
  tone?: string;
  testId?: string;
  shellPart: string;
  tabPart: string;
  motion?: string;
  onExpand: () => void;
  shellRef?: (node: HTMLDivElement | null) => void;
  tabRef: (node: HTMLButtonElement | null) => void;
}

/** 收起后贴在视口右边缘的小标签:外壳定位(让位量它),按钮滑入 / 滑出;点它展开。 */
export function EdgeDockTab({
  edge,
  shown,
  lift = 0,
  ariaLabel,
  title,
  icon,
  toneClass = EDGE_DOCK_NEUTRAL_TAB_CLASS,
  tone,
  testId,
  shellPart,
  tabPart,
  motion,
  onExpand,
  shellRef,
  tabRef,
}: EdgeDockTabProps) {
  const shellClass = `fixed right-0 z-40 ${EDGE_OFFSET[edge]} flex ${shown ? "" : "pointer-events-none"}`.trim();
  const motionClass = shown ? EDGE_DOCK_SHOWN_MOTION : DOCK_HIDDEN_CLASS;
  return (
    <div
      ref={shellRef}
      className={shellClass}
      style={edge === "bottom" ? edgeDockLiftStyle(lift) : undefined}
      data-part={shellPart}
      data-edge={edge}
      data-easy-motion={motion}
    >
      <button
        ref={tabRef}
        type="button"
        aria-label={ariaLabel}
        title={title ?? ariaLabel}
        className={`${DOCK_BASE_CLASS} ${toneClass} ${motionClass}`}
        onClick={onExpand}
        data-part={tabPart}
        data-tone={tone}
        data-test-id={testId}
        {...edgeDockHiddenAttributes(!shown)}
      >
        {icon ?? <Icon glyph="chevronsLeft" />}
      </button>
    </div>
  );
}
