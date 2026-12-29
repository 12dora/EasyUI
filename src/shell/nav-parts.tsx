"use client";

import { useId, type ReactNode } from "react";
import { EASE_OUT_PAPER } from "../motion";
import { MOTION_PRESETS, useMotion, type MotionSpec } from "../motion-policy";
import { useMotionRuntime } from "../motion-runtime-loader";
import { Icon } from "../icons/icon";
import { formatBadgeCount } from "../format-badge-count";
import { pickLinkBehavior } from "../router/router";
import { navIntentTarget, useNavIntentChannel } from "./nav-intent-context";
import { NavIntentLink } from "./nav-intent-link";
import type { NavGroup, NavLink, NavPanel, NavPanelGroup, RenderNavLink } from "./nav-model";

/**
 * 宿主没传 `renderLink` 时的导航链接:`NavIntentLink`(`RouterLink` + 意图通道:移入 / 聚焦预取、普通点击记意图),
 * 选中项写 `aria-current="page"`,`onNavigate` 挂在点击上(先于意图判断与 RouterLink 自己的导航)。
 */
export const defaultRenderNavLink: RenderNavLink = ({ onNavigate, ...args }) => <NavIntentLink {...args} onClick={onNavigate} />;

/** Shared item class for links + panel entries (active vs idle). */
export function navItemClass(active: boolean, extra = ""): string {
  return `group relative flex items-center gap-3 rounded-md px-3 py-2 text-body transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] ${extra} ${
    // 选中态用主色「链接档」(nav-active):≈8% 浅底 + 链接色字 + 左侧链接色指示条(ActiveMarker);
    // 按钮 / 开关等填充仍是「深色统一」—— 深色档在各主色下都近乎深蓝黑,做选中态不随配色变化、也不明显。
    active ? "bg-nav-active-soft text-nav-active font-medium" : "text-ink-soft hover:bg-ink/[0.04] hover:text-ink"
  }`;
}

/**
 * The sliding active indicator. `layoutId` must be unique per rendered surface.
 *
 * A shared-element (`layoutId`) slide is the visible nav "switch" animation, so
 * it is deliberately kept on motion rather than approximated in CSS —
 * CSS cannot animate between two separate DOM nodes. Timing follows
 * `useMotion("navigation")`: level none / reduced motion get the same marker
 * with no travel, subtle a shorter slide.
 *
 * motion 在异步分包里(`motion-runtime`):到位前渲染同样外观的静态条,到位后换成带滑动的版本。
 */
const MARKER_CLASS = "absolute left-0 top-1.5 bottom-1.5 w-0.75 rounded-r-sm bg-nav-active";

export function ActiveMarker({ layoutId }: { layoutId: string }) {
  const nav = useMotion("navigation");
  const runtime = useMotionRuntime();
  if (!runtime) return <span className={MARKER_CLASS} aria-hidden />;
  return <runtime.MotionMarker layoutId={layoutId} className={MARKER_CLASS} transition={nav ? { duration: nav.duration, ease: nav.ease } : { duration: 0 }} />;
}

/** 下钻箭头。行里有角标时角标负责把它推到右端(`pushed=false`),两者紧挨。 */
function DrillChevron({ pushed = true }: { pushed?: boolean }) {
  return (
    <span className={`${pushed ? "ml-auto " : ""}flex shrink-0 items-center text-ink-faint`} aria-hidden="true" data-part="drill-chevron">
      <Icon glyph="chevronRight" size={16} />
    </span>
  );
}

export function hasNode(value: ReactNode): boolean {
  return value !== undefined && value !== null && value !== false;
}

/** 角标是否该画:0 / 空串 / null / undefined / false 都算"没有"(未读清零后不留红点)。 */
export function hasBadge(value: ReactNode): boolean {
  // 数字角标 ≤ 0 / NaN 不画(画出来是一个空药丸)。
  if (typeof value === "number") return formatBadgeCount(value, Number.POSITIVE_INFINITY) !== "";
  return hasNode(value) && value !== "";
}

/** 角标的读屏文案:前置分隔,免得和条目名称连读成「记录3 条待处理」。 */
export function BadgeSrLabel({ label }: { label?: string }) {
  return label ? <span className="sr-only">{`, ${label}`}</span> : null;
}

function iconToneClass(active: boolean, tone: "row" | "inherit"): string {
  if (tone === "inherit") return "";
  return active ? "text-nav-active" : "text-ink-faint group-hover:text-ink-soft";
}

/**
 * 16px 图标槽:`tone="row"`(默认)选中 = nav-active(链接档),平时 = ink-faint(悬停随行变深);
 * `tone="inherit"` 不自带颜色,跟随外层 currentColor(窄轨图标按钮)。装饰性,读屏跳过。
 */
export function NavIcon({ icon, active, tone = "row" }: { icon: ReactNode; active: boolean; tone?: "row" | "inherit" }) {
  return (
    <span
      className={`flex size-4 shrink-0 items-center justify-center [&>svg]:size-4 ${iconToneClass(active, tone)}`}
      aria-hidden="true"
      data-nav-icon=""
    >
      {icon}
    </span>
  );
}

/** 数值 / 文本角标用默认药丸样式;宿主传别的节点就原样放。 */
function isPlainBadge(badge: ReactNode): badge is string | number {
  return typeof badge === "string" || typeof badge === "number";
}

/** 数字角标按上限显示(「99+」);其余原样。 */
function badgeContent(badge: ReactNode, max: number | undefined): ReactNode {
  return typeof badge === "number" ? formatBadgeCount(badge, max) : badge;
}

/**
 * 行尾角标。药丸 aria-hidden,读屏读 `label`(sr-only)。number 型角标超过 `max`(缺省 99)显示「99+」。
 * 显示值变化时以值为 key 重挂,触发一次 `easy-nav-badge-pop`(CSS,减少动态下关掉);封顶后再涨不重复弹。
 */
export function NavBadge({ badge, label, max, className = "" }: { badge: ReactNode; label?: string; max?: number; className?: string }) {
  const plain = isPlainBadge(badge);
  const content = badgeContent(badge, max);
  return (
    <>
      <span
        key={plain ? `badge-${String(content)}` : "badge"}
        className={`easy-nav-badge-pop ${className} ${
          plain
            ? "inline-flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--signal-ink))] px-1.25 text-caption font-medium leading-none tabular-nums text-paper"
            : "inline-flex shrink-0 items-center"
        }`}
        aria-hidden="true"
        data-nav-badge=""
      >
        {content}
      </span>
      <BadgeSrLabel label={label} />
    </>
  );
}

/** 图标 + 文字。没有图标时就是原来那个 `<span>`,旧宿主 DOM 不变。 */
function NavEntryLabel({ entry }: { entry: NavLink | NavPanel }) {
  if (!hasNode(entry.icon)) return <span>{entry.label}</span>;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <NavIcon icon={entry.icon} active={entry.active} />
      <span className="min-w-0 truncate">{entry.label}</span>
    </span>
  );
}

function entryBadge(entry: NavLink | NavPanel): ReactNode {
  return hasBadge(entry.badge) ? <NavBadge badge={entry.badge} label={entry.badgeLabel} max={entry.badgeMax} className="ml-auto" /> : null;
}

export function NavLinkItem({
  link,
  renderLink,
  onNavigate,
  markerLayoutId,
}: {
  link: NavLink;
  renderLink: RenderNavLink;
  /** Extra side effect on navigate (e.g. close the mobile drawer). */
  onNavigate?: () => void;
  markerLayoutId?: string;
}) {
  // 预取由链接自己接(NextNavLink / NavIntentLink);这里在 onNavigate 里记意图,宿主自写的 renderLink 也不漏
  // (同一次点击链接自己再记不会重复,见 navIntentTarget)。
  const intent = navIntentTarget(useNavIntentChannel(), link.href, link.target);
  return (
    <li>
      {renderLink({
        ...pickLinkBehavior(link),
        href: link.href,
        active: link.active,
        className: navItemClass(link.active),
        testId: link.testId,
        onNavigate: (event) => {
          intent.onLinkClick(event);
          onNavigate?.();
        },
        children: (
          <>
            <NavEntryLabel entry={link} />
            {entryBadge(link)}
            {link.active && markerLayoutId ? <ActiveMarker layoutId={markerLayoutId} /> : null}
          </>
        ),
      })}
    </li>
  );
}

/** 分区入口(按钮,没有链接元素):指针移入 / 获得焦点时经意图通道预取该分区的首页(`firstHref`)。 */
export function NavPanelEntry({
  panel,
  onOpen,
  markerLayoutId,
}: {
  panel: NavPanel;
  onOpen: (panel: NavPanel) => void;
  markerLayoutId?: string;
}) {
  const { prefetchHandlers } = navIntentTarget(useNavIntentChannel(), panel.firstHref);
  return (
    <li>
      <button
        type="button"
        aria-current={panel.active ? "page" : undefined}
        aria-haspopup="menu"
        onClick={() => onOpen(panel)}
        {...prefetchHandlers}
        className={navItemClass(panel.active, "w-full text-left")}
        data-test-id={panel.testId}
      >
        <NavEntryLabel entry={panel} />
        {entryBadge(panel)}
        <DrillChevron pushed={!hasBadge(panel.badge)} />
        {panel.active && markerLayoutId ? <ActiveMarker layoutId={markerLayoutId} /> : null}
      </button>
    </li>
  );
}

export function PanelBackButton({
  label,
  backLabel,
  onBack,
  testId,
}: {
  label: ReactNode;
  backLabel: string;
  onBack: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onBack}
      aria-label={backLabel}
      className="mb-3 flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-body font-medium text-ink transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] hover:bg-ink/[0.04]"
      data-test-id={testId}
    >
      <span className="flex shrink-0 items-center text-ink-soft" aria-hidden="true" data-part="panel-back-chevron">
        <Icon glyph="chevronLeft" size={16} />
      </span>
      <span>{label}</span>
    </button>
  );
}

/**
 * 带标题的一组导航:标题(eyebrow)+ 本组列表。容器 `role="group"` + `aria-labelledby` 指向标题,
 * 读屏把标题读成这组链接的名称。顶层分组(`NavGroup.label`)与面板小节(`NavPanel.groups`)共用。
 */
export function NavHeadedGroup({
  label,
  className = "",
  testId,
  children,
}: {
  label: ReactNode;
  className?: string;
  testId?: string;
  children: ReactNode;
}) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className={className} data-test-id={testId}>
      {/* 套件自己的 eyebrow 样式(theme.css):12px 是全包的排版下限,分组标题不搞例外。 */}
      <p id={labelId} className="eyebrow px-3 pb-1" data-test-id={testId ? `${testId}-label` : undefined}>
        {label}
      </p>
      {children}
    </div>
  );
}

/**
 * Render one group's nodes as an <ol> of links + panel entries.
 *
 * With `group.label` the list is wrapped in a `NavHeadedGroup` carrying the group's
 * spacing / divider classes, and the title becomes an eyebrow above the items —
 * the items keep their own flat list, so the marker and the item paddings are
 * untouched. Without a label the markup is just the list.
 */
export function NavGroupList({
  group,
  className = "",
  renderLink,
  onOpenPanel,
  onNavigate,
  markerLayoutId,
}: {
  group: NavGroup;
  className?: string;
  renderLink: RenderNavLink;
  onOpenPanel: (panel: NavPanel) => void;
  onNavigate?: () => void;
  markerLayoutId?: string;
}) {
  const items = (
    <ol className={`flex flex-col gap-0.5 ${group.label === undefined ? className : ""}`}>
      {group.nodes.map((node) =>
        node.kind === "link" ? (
          <NavLinkItem
            key={node.link.key}
            link={node.link}
            renderLink={renderLink}
            onNavigate={onNavigate}
            markerLayoutId={markerLayoutId}
          />
        ) : (
          <NavPanelEntry key={`panel-${node.panel.id}`} panel={node.panel} onOpen={onOpenPanel} markerLayoutId={markerLayoutId} />
        ),
      )}
    </ol>
  );
  if (group.label === undefined) return items;
  return (
    <NavHeadedGroup label={group.label} className={className} testId={group.testId}>
      {items}
    </NavHeadedGroup>
  );
}

interface PanelLinksProps {
  renderLink: RenderNavLink;
  onNavigate?: () => void;
  markerLayoutId?: string;
}

function PanelLinkList({ items, renderLink, onNavigate, markerLayoutId }: PanelLinksProps & { items: readonly NavLink[] }) {
  return (
    <ol className="flex flex-col gap-0.5">
      {items.map((item) => (
        <NavLinkItem key={item.key} link={item} renderLink={renderLink} onNavigate={onNavigate} markerLayoutId={markerLayoutId} />
      ))}
    </ol>
  );
}

/** 面板小节:第一节紧贴返回按钮,其后每节上方留 16px。 */
function PanelGroups({ groups, ...links }: PanelLinksProps & { groups: readonly NavPanelGroup[] }) {
  return (
    <>
      {groups.map((group, index) => (
        <NavHeadedGroup key={group.key} label={group.label} className={index === 0 ? "" : "mt-4"} testId={group.testId}>
          <PanelLinkList items={group.items} {...links} />
        </NavHeadedGroup>
      ))}
    </>
  );
}

/** A drilled-in panel view: back button + the panel's links(平铺,或按 `groups` 分小节)。 */
export function NavPanelView({
  panel,
  backLabel,
  onBack,
  renderLink,
  onNavigate,
  markerLayoutId,
}: {
  panel: NavPanel;
  backLabel: string;
  onBack: () => void;
  renderLink: RenderNavLink;
  onNavigate?: () => void;
  markerLayoutId?: string;
}) {
  return (
    <div>
      <PanelBackButton label={panel.label} backLabel={backLabel} onBack={onBack} testId={panel.backTestId} />
      {panel.groups ? (
        <PanelGroups groups={panel.groups} renderLink={renderLink} onNavigate={onNavigate} markerLayoutId={markerLayoutId} />
      ) : (
        <PanelLinkList items={panel.items} renderLink={renderLink} onNavigate={onNavigate} markerLayoutId={markerLayoutId} />
      )}
    </div>
  );
}

/** Spacing + divider classes for a group in the main (non-drilled) view. */
export function groupClassName(index: number, group: NavGroup): string {
  const spacing = index === 0 ? "" : "mt-4";
  const divider = group.divider ? "border-t border-hairline-soft pt-3" : "";
  return `${spacing} ${divider}`.trim();
}

/**
 * CSS class for a nav panel enter animation (used by the mobile drawer, which
 * has no exit-phase requirement and stays free of the animation runtime).
 * `direction > 0` slides in from the right (drill-in); negative from the left (back).
 */
export function panelEnterClass(direction: number): string {
  return direction >= 0 ? "easy-nav-panel-enter-right" : "easy-nav-panel-enter-left";
}

/** 下钻滑动的默认时长(秒);传入规格时按「规格 / 默认 navigation 时长」等比缩放(subtle ×0.6)。 */
const PANEL_SLIDE_SECONDS = 0.18;

function panelSlideSeconds(spec: MotionSpec | undefined): number {
  if (!spec) return PANEL_SLIDE_SECONDS;
  const ratio = spec.duration / MOTION_PRESETS.default.navigation.duration;
  return Math.round(PANEL_SLIDE_SECONDS * ratio * 1000) / 1000;
}

/**
 * Desktop panel enter/exit transition (horizontal slide) — needs a presence phase.
 * `spec`:`useMotion("navigation")` 的结果;null(级别 none / 减少动态)= 原地切换、不滑动;
 * 省略 = 旧的固定 180ms(向后兼容)。
 */
export const panelMotion = (direction: number, spec?: MotionSpec | null) => {
  if (spec === null) {
    return { initial: false, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: 0 }, transition: { duration: 0 } } as const;
  }
  return {
    initial: { opacity: 0, x: direction },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: direction * 0.55 },
    transition: { duration: panelSlideSeconds(spec), ease: spec?.ease ?? EASE_OUT_PAPER },
  } as const;
};
