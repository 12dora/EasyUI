"use client";

/**
 * FloatingBar(可收起悬浮条):贴在视口顶边或底边居中的轻浮层(如「身份模拟」状态提示条 + 操作按钮),
 * 与 `RecordNavigator` 共用同一套右边缘停靠机制(`useEdgeDock` / `EdgeDockTab`)。
 *
 * 为什么用 Portal + `position: fixed`(而不是文档流里的 sticky 零高容器):
 * - 常规业务页位于 `.easy-workspace` 内,该节点声明了 `container-type: inline-size`,会成为后代 `fixed` 的包含块并裁切宽度;
 * - 错误页、加载页或公开页可能完全没有 `AppShell` 外壳;
 * 经 `Portal` 挂到 `document.body` 并用 `position: fixed`,两类页面表现完全一致,且不占任何文档流高度;
 * 层级 `z-40` 与现有悬浮条齐平、低于模态层(`Dialog` / `SlideOver` / antd `Modal`)。
 *
 * 几何与交互:
 * - `edge="top"`(缺省):位于顶部安全区之下(`top-[calc(0.75rem+env(safe-area-inset-top,0px))]`);
 * - `edge="bottom"`:位于底边安全区 / 手机底部导航之上,并按几何让开 `FormFooter` / `SaveBar` / 版权页脚(`useFloatAvoidLift`);
 * - 宽度随内容收紧,上限始终 `calc(100vw - 2rem)`,窄屏(390px)内容区自动换行,收起按钮固定在右侧;
 * - 收起(缺省开启):点击收起按钮或触屏向右水平滑动超过阈值即停靠到视口右边缘成小标签,点标签还原,焦点双向交接;
 * - 色调(`tone`):复用 `FEEDBACK_SOFT_SURFACE` / `FEEDBACK_INK_ON_SOFT` 的 AA 令牌,收起后的停靠标签保留同一色调,
 *   配 `dockIcon` 与 `dockLabel` 让警示条在右边缘一眼可辨;停靠标签的悬停 `title` 与无障碍名称均取 `dockLabel`(缺省退回 `labels.expand`)。
 */

import { useState, type ReactNode } from "react";

import { Icon } from "../icons/icon";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { Button } from "./button";
import {
  EDGE_DOCK_NEUTRAL_TAB_CLASS,
  EdgeDockTab,
  edgeDockBarClass,
  edgeDockHiddenAttributes,
  edgeDockLiftStyle,
  edgeDockSurfaceMotionClass,
  useEdgeDock,
  type EdgeDockEdge,
} from "./edge-dock";
import { FEEDBACK_INK_ON_SOFT, FEEDBACK_SOFT_SURFACE, type FeedbackTone } from "./feedback-tone";
import { FLOATING_BAR_LABEL_CATALOG, type FloatingBarLabels } from "./floating-bar-labels";
import { Portal } from "./portal";
import { partId } from "./test-id";
import { useFloatAvoidLift } from "./use-float-avoid-lift";

export { FLOATING_BAR_LABEL_CATALOG, type FloatingBarLabels } from "./floating-bar-labels";

export type FloatingBarEdge = EdgeDockEdge;
export type FloatingBarTone = "neutral" | FeedbackTone;

/** 非受控收起状态的 localStorage 键前缀(传了 `storageKey` 才持久化)。 */
export const FLOATING_BAR_COLLAPSED_STORAGE_KEY = "easyui.floatingBar.collapsed";
/** 悬浮条宽度上限:随内容,永远不超过 `视口宽 − 2rem`。完整字面量供 Tailwind 扫描。 */
export const FLOATING_BAR_WIDTH_CLASS = "w-fit max-w-[calc(100vw-2rem)]";

export interface FloatingBarProps {
  /** 贴靠的视口边缘:`"top"`(缺省,安全区下方居中)或 `"bottom"`(底边上方居中,自动让开底部障碍物)。 */
  edge?: FloatingBarEdge;
  /** 条内内容(提示文字、操作按钮等);窄屏自动换行。 */
  children: ReactNode;
  /** 表面与停靠标签的色调:`"neutral"`(缺省)或 `"warning"` / `"info"` / `"error"` / `"success"`。 */
  tone?: FloatingBarTone;
  /** 区域的无障碍角色:`"status"`(缺省)/ `"alert"` / `"region"`。 */
  role?: "status" | "alert" | "region";
  /** 区域的无障碍名称(`aria-label`)。 */
  ariaLabel?: string;
  /** 是否允许收起停靠(点收起按钮或向右滑动),缺省 true。 */
  collapsible?: boolean;
  /** 受控收起状态;给了就不读写 localStorage,由 `onCollapsedChange` 回写。 */
  collapsed?: boolean;
  /** 收起 / 展开时回调(受控与非受控都调)。 */
  onCollapsedChange?: (collapsed: boolean) => void;
  /**
   * 非受控收起状态的 localStorage 键后缀(实际键 `easyui.floatingBar.collapsed.<storageKey>`);
   * 不给时只在本次挂载内记住,不与其它悬浮条互相影响。
   */
  storageKey?: string;
  /** 收起后停靠标签里显示的图标(缺省为展开双箭头 `chevronsLeft`)。 */
  dockIcon?: ReactNode;
  /** 收起后停靠标签的无障碍名称(`aria-label`)与悬停提示(`title`),缺省退回 `labels.expand`。 */
  dockLabel?: string;
  /** 缺省取 `FLOATING_BAR_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<FloatingBarLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 根节点 `data-test-id`;收起按钮 `${testId}-collapse`,停靠标签 `${testId}-dock`。 */
  testId?: string;
  className?: string;
}

const SURFACE_BASE =
  "flex items-center gap-x-2.5 gap-y-1.5 rounded-[var(--radius-surface)] border px-3 py-1.5 text-body shadow-raised";
const CONTENT_CLASS =
  "flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5 [overflow-wrap:anywhere] [&>*]:max-w-full [:where(&)>*]:min-w-0";

function surfaceToneClass(tone: FloatingBarTone): string {
  if (tone === "neutral") return "border-hairline bg-paper text-ink";
  return `${FEEDBACK_SOFT_SURFACE[tone]} ${FEEDBACK_INK_ON_SOFT[tone].text}`;
}

function dockToneClass(tone: FloatingBarTone): string {
  if (tone === "neutral") return EDGE_DOCK_NEUTRAL_TAB_CLASS;
  return `${FEEDBACK_SOFT_SURFACE[tone]} ${FEEDBACK_INK_ON_SOFT[tone].text}`;
}

function storageKeyOf(suffix: string | undefined): string | undefined {
  return suffix ? `${FLOATING_BAR_COLLAPSED_STORAGE_KEY}.${suffix}` : undefined;
}

interface FloatingBarSurfaceProps {
  edge: FloatingBarEdge;
  tone: FloatingBarTone;
  collapsible: boolean;
  dock: ReturnType<typeof useEdgeDock>;
  collapseLabel: string;
  testId?: string;
  children: ReactNode;
}

function FloatingBarSurface({ edge, tone, collapsible, dock, collapseLabel, testId, children }: FloatingBarSurfaceProps) {
  const collapseClass = tone === "neutral" ? "ml-auto shrink-0" : "ml-auto shrink-0 text-current";
  const surfaceClass = [
    SURFACE_BASE,
    surfaceToneClass(tone),
    edgeDockSurfaceMotionClass(edge, collapsible, dock.collapsed, dock.swipe.dragging),
  ]
    .filter(Boolean)
    .join(" ");
  const swipeHandlers = collapsible ? dock.swipe.handlers : undefined;
  return (
    <div className={surfaceClass} style={dock.swipe.style} data-part="floating-bar-surface" {...swipeHandlers}>
      <div className={CONTENT_CLASS} data-part="floating-bar-content">
        {children}
      </div>
      {collapsible ? (
        <Button
          ref={dock.collapseRef}
          variant="ghost"
          size="sm"
          iconOnly
          aria-label={collapseLabel}
          title={collapseLabel}
          className={collapseClass}
          onClick={dock.collapse}
          data-part="floating-bar-collapse"
          testId={partId(testId, "collapse")}
        >
          <Icon glyph="chevronsRight" />
        </Button>
      ) : null}
    </div>
  );
}

function resolveBarProps(props: FloatingBarProps) {
  const edge = props.edge ?? "top";
  const tone = props.tone ?? "neutral";
  return {
    edge,
    bottom: edge === "bottom",
    tone,
    role: props.role ?? "status",
    collapsible: props.collapsible ?? true,
    className: props.className ?? "",
  };
}

export function FloatingBar(props: FloatingBarProps) {
  const { edge, bottom, tone, role, collapsible, className } = resolveBarProps(props);
  const labels = useDefaultLabels(FLOATING_BAR_LABEL_CATALOG, props.labels, props.locale);
  const dock = useEdgeDock({
    enabled: collapsible,
    collapsed: props.collapsed,
    onCollapsedChange: props.onCollapsedChange,
    storageKey: storageKeyOf(props.storageKey),
  });
  const [anchor, setAnchor] = useState<HTMLSpanElement | null>(null);
  const [bar, setBar] = useState<HTMLDivElement | null>(null);
  const [dockShell, setDockShell] = useState<HTMLDivElement | null>(null);
  const lift = useFloatAvoidLift(anchor, dock.collapsed ? dockShell : bar, bottom);
  const dockLabel = props.dockLabel ?? labels.expand;

  return (
    <>
      {bottom ? <span ref={setAnchor} hidden data-part="floating-bar-anchor" /> : null}
      <Portal>
        <div
          ref={setBar}
          role={role}
          aria-label={props.ariaLabel}
          className={`${edgeDockBarClass(edge, dock.collapsed)} ${FLOATING_BAR_WIDTH_CLASS} ${className}`.trim()}
          style={bottom ? edgeDockLiftStyle(lift) : undefined}
          data-part="floating-bar"
          data-edge={edge}
          data-tone={tone}
          data-collapsed={collapsible ? String(dock.collapsed) : undefined}
          data-easy-motion={dock.motion}
          data-test-id={props.testId}
          {...edgeDockHiddenAttributes(dock.collapsed)}
        >
          <FloatingBarSurface
            edge={edge}
            tone={tone}
            collapsible={collapsible}
            dock={dock}
            collapseLabel={labels.collapse}
            testId={props.testId}
          >
            {props.children}
          </FloatingBarSurface>
        </div>
        {collapsible ? (
          <EdgeDockTab
            edge={edge}
            shown={dock.collapsed}
            lift={lift}
            ariaLabel={dockLabel}
            title={dockLabel}
            icon={props.dockIcon}
            toneClass={dockToneClass(tone)}
            tone={tone}
            testId={partId(props.testId, "dock")}
            shellPart="floating-bar-dock-shell"
            tabPart="floating-bar-dock"
            motion={dock.motion}
            onExpand={dock.expand}
            shellRef={setDockShell}
            tabRef={dock.tabRef}
          />
        ) : null}
      </Portal>
    </>
  );
}
