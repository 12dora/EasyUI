"use client";

import { Fragment, useCallback, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { formatBadgeCount } from "../format-badge-count";
import { pickLinkBehavior } from "../router/router";
import { navIntentTarget, useNavIntentChannel } from "./nav-intent-context";
import { navNodeEntry, type NavGroup, type NavModel, type NavNode, type RenderNavLink } from "./nav-model";
import { ActiveMarker, BadgeSrLabel, NavIcon, hasBadge } from "./nav-parts";
import { sidebarPart } from "./sidebar-parts";

/**
 * EasyUI shell —— 图标轨:全部顶层节点都带图标时,收起态把它们画成 36px 图标按钮竖排在 64px 窄轨里。
 * 选中 = 左缘竖条(ActiveMarker),悬停 = 浅底,名称悬停 / 聚焦时以 role="tooltip" 浮在右侧。
 * 节点多、视口矮时导航区自己纵向滚动;浮层 portal 到 body 并按触发点定位(fixed),不被滚动容器裁掉。
 * 意图经 `NavIntentProvider`(分区直接去 `firstHref`,意图也按它算);预取由 `renderLink` 画的链接自己接。
 */

const RAIL_MARKER = "easyui-sidebar-rail-active-marker";
/** 浮层与图标按钮右缘的间距。 */
const TOOLTIP_GAP_PX = 8;

export interface SidebarRailNavProps {
  model: NavModel;
  renderLink: RenderNavLink;
  navLabel: string;
  /**
   * 只在静止的收起态挂节点 test id:展开 / 动画中 / 水合前,展开层持有同名 test id,
   * 两份同时在场会让按 test id 找元素的宿主与测试点错。
   */
  withTestIds: boolean;
  /** 侧栏的 `testId`:导航区 `${testId}-rail-nav`、名称浮层 `${testId}-rail-tooltip`、分隔线 `${testId}-rail-divider`。 */
  testId?: string;
}

interface TooltipAnchor {
  top: number;
  left: number;
}

function railItemClass(active: boolean): string {
  return `group relative flex h-9 w-9 items-center justify-center rounded-md outline-none transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45 ${
    active ? "bg-nav-active-soft text-nav-active" : "text-ink-faint hover:bg-ink/[0.05] hover:text-ink"
  }`;
}

/** 浮层位置取 li 里那个可点元素(宿主 renderLink 画的 <a> / <button>)的右缘中点。 */
function anchorOf(item: HTMLElement): TooltipAnchor {
  const target = item.querySelector<HTMLElement>("a, button") ?? item;
  const rect = target.getBoundingClientRect();
  return { top: rect.top + rect.height / 2, left: rect.right + TOOLTIP_GAP_PX };
}

/**
 * 名称浮层:纯视觉提示。链接的可读名称来自链接里的 sr-only 文字(浮层在 body 下,不在链接里),
 * 所以这里不再用 aria-describedby 指回去,免得读屏把同一个名称念两遍。
 */
function RailTooltip({ anchor, testId, children }: { anchor: TooltipAnchor; testId?: string; children: ReactNode }) {
  return createPortal(
    <span
      role="tooltip"
      className="easy-popover-enter pointer-events-none fixed z-[70] -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-caption font-medium text-paper shadow-raised"
      style={{ top: anchor.top, left: anchor.left }}
      data-test-id={testId}
    >
      {children}
    </span>,
    document.body,
  );
}

/** 窄轨里角标收成图标右上角 8px 圆点;读屏照读 badgeLabel。 */
function RailBadgeDot({ badge, label, max }: { badge: ReactNode; label?: string; max?: number }) {
  // 与展开侧栏的药丸同一口径:按显示值(封顶后的「99+」)换 key,封顶后再涨不重复弹。
  const shown = typeof badge === "number" ? formatBadgeCount(badge, max) : badge;
  const key = typeof shown === "string" ? `dot-${shown}` : "dot";
  return (
    <>
      <span
        key={key}
        className="easy-nav-badge-pop absolute right-1 top-1 size-2 rounded-full bg-[rgb(var(--signal))] ring-2 ring-[rgb(var(--paper))]"
        aria-hidden="true"
        data-nav-badge-dot=""
      />
      <BadgeSrLabel label={label} />
    </>
  );
}

/** 悬停 / 聚焦显示浮层;离开、失焦、滚轮、点击都收起(滚动后旧坐标不再对得上)。 */
function useRailTooltip() {
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const hide = useCallback(() => setAnchor(null), []);
  const show = useCallback((event: { currentTarget: HTMLElement }) => setAnchor(anchorOf(event.currentTarget)), []);
  const handlers = {
    onPointerEnter: show,
    onFocus: show,
    onPointerLeave: hide,
    onBlur: hide,
    onWheel: hide,
    onClick: hide,
  };
  return { anchor, handlers };
}

function RailItem({
  node,
  renderLink,
  withTestIds,
  tooltipTestId,
}: {
  node: NavNode;
  renderLink: RenderNavLink;
  withTestIds: boolean;
  tooltipTestId?: string;
}) {
  const entry = navNodeEntry(node);
  // 分区在窄轨里不下钻:直接去它的首页(firstHref)。
  const href = node.kind === "panel" ? node.panel.firstHref : node.link.href;
  const target = node.kind === "link" ? node.link.target : undefined;
  const intent = navIntentTarget(useNavIntentChannel(), href, target);
  const tooltip = useRailTooltip();
  return (
    <li className="relative flex w-full justify-center" {...tooltip.handlers}>
      {renderLink({
        // 链接项的行为字段(含 `data-nav-*` 跳转标记)与展开态同一入口;分区去首页,没有行为字段。
        ...(node.kind === "link" ? pickLinkBehavior(node.link) : {}),
        href,
        active: entry.active,
        className: railItemClass(entry.active),
        testId: withTestIds ? entry.testId : undefined,
        onNavigate: intent.onLinkClick,
        children: (
          <>
            {/* 颜色跟随按钮(currentColor):悬停直接变 ink,与按钮底色同步。 */}
            <NavIcon icon={entry.icon} active={entry.active} tone="inherit" />
            <span className="sr-only">{entry.label}</span>
            {hasBadge(entry.badge) ? <RailBadgeDot badge={entry.badge} label={entry.badgeLabel} max={entry.badgeMax} /> : null}
          </>
        ),
      })}
      {/* 标记放在 li 上(整条轨宽,扣 1px 边框),竖条贴窄轨左缘,与展开态同一种语言。 */}
      {entry.active ? <ActiveMarker layoutId={RAIL_MARKER} /> : null}
      {tooltip.anchor ? (
        <RailTooltip anchor={tooltip.anchor} testId={tooltipTestId}>
          {entry.label}
        </RailTooltip>
      ) : null}
    </li>
  );
}

/** 分组之间:有分隔线或标题的组画一段短细线,否则只留一点间距。 */
function RailGroupGap({ group, testId }: { group: NavGroup; testId?: string }) {
  if (group.divider || group.label !== undefined) {
    return <div className="mx-auto my-2 h-px w-5 shrink-0 bg-hairline" aria-hidden="true" data-test-id={testId} />;
  }
  return <div className="h-2 shrink-0" aria-hidden="true" />;
}

/** 窄轨里分组标题不可见(只有图标):有标题的组仍以 `role="group"` + 读屏标题命名。 */
function RailGroupList({ group, children }: { group: NavGroup; children: ReactNode }) {
  const labelId = useId();
  const list = <ol className="flex w-full shrink-0 flex-col gap-1">{children}</ol>;
  if (group.label === undefined) return list;
  return (
    <div role="group" aria-labelledby={labelId} className="flex w-full shrink-0 flex-col">
      <span id={labelId} className="sr-only">
        {group.label}
      </span>
      {list}
    </div>
  );
}

/**
 * 导航区按内容高度占位、空间不够时收缩并纵向滚动(`min-h-0 shrink`);
 * 下方的窥视区(flex-1)吃掉剩余空白,所以节点少时图标仍贴在顶部。
 */
export function SidebarRailNav({ model, renderLink, navLabel, withTestIds, testId }: SidebarRailNavProps) {
  return (
    <nav
      className="easy-scrollbar-thin flex min-h-0 w-full shrink flex-col overflow-y-auto overflow-x-hidden py-1"
      aria-label={navLabel}
      data-test-id={sidebarPart(testId, "rail-nav")}
    >
      {model.groups.map((group, index) => (
        <Fragment key={group.key}>
          {index > 0 ? <RailGroupGap group={group} testId={sidebarPart(testId, "rail-divider")} /> : null}
          <RailGroupList group={group}>
            {group.nodes.map((node) => (
              <RailItem
                key={node.kind === "link" ? node.link.key : `panel-${node.panel.id}`}
                node={node}
                renderLink={renderLink}
                withTestIds={withTestIds}
                tooltipTestId={sidebarPart(testId, "rail-tooltip")}
              />
            ))}
          </RailGroupList>
        </Fragment>
      ))}
    </nav>
  );
}
