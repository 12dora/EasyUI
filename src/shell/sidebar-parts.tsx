"use client";

import { useRef, type ReactNode } from "react";
import { Icon } from "../icons/icon";
import { useMotion } from "../motion-policy";
import { useMotionRuntime } from "../motion-runtime-loader";
import type { NavModel, NavPanel, RenderNavLink } from "./nav-model";
import { NavGroupList, NavPanelView, groupClassName, panelMotion } from "./nav-parts";
import { useSidebarFooterHeight } from "./sidebar-footer-height";
import type { PeekPointerHandlers } from "./use-sidebar-peek";

/**
 * EasyUI shell —— 侧栏的组成部件:头部行、收起 / 展开按钮、导航滚动区、窄轨层、常驻页脚槽、窥视浮层。
 * 状态与动画编排都在 `Sidebar.tsx`,这里只管画。
 */

/** 「侧栏」图标(左侧带竖分隔的方框),收起 / 展开共用一枚。 */
export function PanelLeftIcon() {
  return <Icon glyph="panelLeft" size={16} />;
}

export interface SidebarToggleButtonProps {
  label: string;
  /** 快捷键提示,只进 `title`,不作为可见文字。 */
  hint: string;
  expanded: boolean;
  onClick: () => void;
  /** 结构标记(`data-part`):侧栏切换后按它把焦点交给对面的按钮。 */
  part: SidebarTogglePart;
  testId?: string;
  className?: string;
}

/** 三个切换按钮的结构标记。 */
export type SidebarTogglePart = "sidebar-collapse" | "sidebar-expand" | "sidebar-peek-pin";

/** 28px 图标按钮:收起(展开态头部)、展开(窄轨顶部)、钉住(窥视浮层)。 */
export function SidebarToggleButton({ label, hint, expanded, onClick, part, testId, className = "" }: SidebarToggleButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      title={`${label} (${hint})`}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-faint transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] hover:bg-ink/[0.06] hover:text-ink focus-visible:text-ink ${className}`}
      data-part={part}
      data-test-id={testId}
    >
      <PanelLeftIcon />
    </button>
  );
}

/**
 * 头部行(h-12):品牌占满整行。按钮包在 `easy-sidebar-header-action` 里:有悬停能力的设备上
 * 它浮在行的右端(纸色底 + 左侧短渐隐,盖住被截断的标题尾巴),侧栏悬停 / 有焦点时才露出,
 * 不占品牌宽度;触屏设备上留在文档流里常显。见 theme.css 的 SIDEBAR 段。
 */
export function SidebarHeaderRow({ header, action, testId }: { header?: ReactNode; action: ReactNode; testId?: string }) {
  return (
    <div className="easy-sidebar-header relative flex h-12 shrink-0 items-center gap-2 pl-4 pr-2" data-test-id={testId}>
      <div className="flex min-w-0 flex-1 items-center">{header}</div>
      <div className="easy-sidebar-header-action flex shrink-0 items-center">{action}</div>
    </div>
  );
}

export interface SidebarNavProps {
  model: NavModel;
  openPanel: NavPanel | null;
  onOpenPanel: (panel: NavPanel) => void;
  onBack: () => void;
  renderLink: RenderNavLink;
  navLabel: string;
  backLabel: string;
  /** 每个渲染面唯一(展开层与窥视浮层各一个)。 */
  markerLayoutId: string;
  onNavigate?: () => void;
  mainViewTestId?: string;
}

/**
 * 导航滚动区:主视图 ⇄ 下钻面板的切换动画不变。内边距放在滚动容器**里面**,
 * 这样细滚动条紧贴侧栏右边框。
 */
export function SidebarNav({
  model,
  openPanel,
  onOpenPanel,
  onBack,
  renderLink,
  navLabel,
  backLabel,
  markerLayoutId,
  onNavigate,
  mainViewTestId,
}: SidebarNavProps) {
  const scroller = "easy-scrollbar-thin h-full min-h-0 w-full overflow-y-auto px-3 py-4";
  // 下钻滑动跟随 MotionPolicy(navigation 类):none / 减少动态原地切换,subtle 缩短。
  const nav = useMotion("navigation");
  const runtime = useMotionRuntime();
  const panelKey = openPanel ? `panel-${openPanel.id}` : "main";
  const testId = openPanel ? openPanel.viewTestId : mainViewTestId;
  const children = openPanel ? (
    <NavPanelView
      panel={openPanel}
      backLabel={backLabel}
      onBack={onBack}
      renderLink={renderLink}
      onNavigate={onNavigate}
      markerLayoutId={markerLayoutId}
    />
  ) : (
    model.groups.map((group, index) => (
      <NavGroupList
        key={group.key}
        group={group}
        className={groupClassName(index, group)}
        renderLink={renderLink}
        onOpenPanel={onOpenPanel}
        onNavigate={onNavigate}
        markerLayoutId={markerLayoutId}
      />
    ))
  );
  return (
    <nav className="flex min-h-0 w-full flex-1 overflow-hidden" aria-label={navLabel}>
      {runtime ? (
        <runtime.MotionPanel panelKey={panelKey} motionProps={panelMotion(openPanel ? 18 : -18, nav)} className={scroller} testId={testId}>
          {children}
        </runtime.MotionPanel>
      ) : (
        <div key={panelKey} className={scroller} data-test-id={testId}>
          {children}
        </div>
      )}
    </nav>
  );
}

export interface SidebarRailProps {
  expandButton: ReactNode;
  /** 中段空白区的窥视触发。 */
  peekHandlers: PeekPointerHandlers;
  inert: boolean;
  /** 图标轨(见 SidebarRailNav);缺省 = 空白窄轨。 */
  nav?: ReactNode;
  /** 侧栏的 `testId`:窄轨 `${testId}-rail`、触发区 `${testId}-rail-peek-zone`。 */
  testId?: string;
}

/**
 * 64px 窄轨:顶部展开按钮,其余空白 = 窥视触发区。页脚不在这里,见 SidebarFooterSlot。
 * 传了 `nav`(全部顶层节点都有图标)时,展开按钮下面先排图标按钮,剩余空白仍是触发区。
 */
export function SidebarRail({ expandButton, peekHandlers, inert, nav, testId }: SidebarRailProps) {
  return (
    <div className="easy-sidebar-rail absolute inset-y-0 left-0 flex flex-col items-center" inert={inert} data-test-id={sidebarPart(testId, "rail")}>
      <div className="flex h-12 w-full shrink-0 items-center justify-center">{expandButton}</div>
      {nav}
      <div
        className="min-h-0 w-full flex-1"
        onPointerEnter={peekHandlers.onPointerEnter}
        onPointerLeave={peekHandlers.onPointerLeave}
        data-test-id={sidebarPart(testId, "rail-peek-zone")}
        aria-hidden="true"
      />
    </div>
  );
}

/**
 * 常驻页脚槽(用户 + 通知):固定在侧栏底部、两层之外,树位置不随收起 / 展开变化,
 * 所以宿主返回同一组件类型时状态(通知列表、未读数)不会因切换被卸载重挂。
 * 版式由 theme.css 按侧栏状态决定:展开 = 200px 一行(顶部浅分隔线),收起 = 64px 居中竖排。
 */
export function SidebarFooterSlot({ variant, testId, children }: { variant: "sidebar" | "rail"; testId?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useSidebarFooterHeight(ref, variant);
  return (
    <div ref={ref} className="easy-sidebar-footer shrink-0" data-variant={variant} data-test-id={testId}>
      {children}
    </div>
  );
}

/** 窥视浮层:贴在窄轨右侧(`left` = 侧栏宽变量,与窄轨同一来源,不随父盒的过渡宽度漂),盖在内容上(不挤内容);只有头部 + 导航,没有页脚。 */
export function SidebarPeekPanel({ handlers, testId, children }: { handlers: PeekPointerHandlers; testId?: string; children: ReactNode }) {
  return (
    <div
      className="easy-sidebar-peek absolute bottom-0 left-[var(--easy-sidebar-w)] top-0 z-40 flex w-50 flex-col border-r border-hairline bg-paper shadow-raised"
      onPointerEnter={handlers.onPointerEnter}
      onPointerLeave={handlers.onPointerLeave}
      data-test-id={testId}
    >
      {children}
    </div>
  );
}

/** 侧栏子部件的 test id:`${testId}-<name>`;侧栏没给 `testId` 时不写。 */
export function sidebarPart(testId: string | undefined, name: string): string | undefined {
  return testId ? `${testId}-${name}` : undefined;
}

