import type { ReactNode } from "react";

import type { NavClickEvent } from "../router/plain-nav-click";
import type { RouterLinkBehavior, RouterLinkRenderBehavior } from "../router/router";

/**
 * EasyUI shell — navigation model.
 *
 * A router-agnostic description of a sidebar's contents. The host app builds a
 * `NavModel` (applying its own permission filtering, i18n and active-path
 * detection) and hands it to `<Sidebar />` / `<MobileNav />`, which render it
 * with drill-down panels on both desktop and mobile.
 */

/**
 * A leaf navigation entry that routes somewhere. 链接行为字段(`prefetch` / `scroll` / `replace` /
 * `target` / `rel`)原样转交 `renderLink`,省略按宿主路由缺省。
 */
export interface NavLink extends RouterLinkBehavior {
  /** Stable identity (used for React keys). */
  key: string;
  label: ReactNode;
  href: string;
  /** Whether the current route is within this link (host computes it). */
  active: boolean;
  testId?: string;
  /** Optional 16px icon (e.g. a lucide-react element), drawn before the label. */
  icon?: ReactNode;
  /**
   * Optional count / status pill, right-aligned in the row. A string or number
   * gets the default pill styling; any other node is rendered as-is. The pill is
   * `aria-hidden` — pass `badgeLabel` for what screen readers should hear.
   */
  badge?: ReactNode;
  /** Screen-reader text for `badge`, e.g. 「3 条待处理」. */
  badgeLabel?: string;
  /** 数字角标的上限:超过显示「99+」(缺省 `BADGE_COUNT_MAX` = 99;`Infinity` 不封顶)。只作用于 number 型 `badge`。 */
  badgeMax?: number;
}

/**
 * 面板里的一个带标题小节(`NavPanel.groups`):下钻后在标题下列出本节链接。
 * 读屏按 `role="group"` + `aria-labelledby` 把标题读成这组链接的名称。
 */
export interface NavPanelGroup {
  /** 稳定标识(React key)。 */
  key: string;
  /** 小节标题(侧栏 / 手机抽屉的下钻视图里画成 eyebrow)。 */
  label: ReactNode;
  items: readonly NavLink[];
  /** 小节容器的 `data-test-id`;标题为 `${testId}-label`。 */
  testId?: string;
}

interface NavPanelBase {
  /** Stable panel id, e.g. "records" | "library" | "settings". */
  id: string;
  label: ReactNode;
  /** Whether the current route lives inside this panel. */
  active: boolean;
  /** Where activating the panel entry should navigate (usually the first link's href). */
  firstHref: string;
  /** Test id for the panel entry button. */
  testId?: string;
  /** Test id for the drilled-in panel container. */
  viewTestId?: string;
  /** Back-button test id when the panel is open. */
  backTestId?: string;
  /** Optional 16px icon (see NavLink.icon). */
  icon?: ReactNode;
  /** Optional count / status pill (see NavLink.badge). */
  badge?: ReactNode;
  /** Screen-reader text for `badge`. */
  badgeLabel?: string;
  /** 数字角标上限(见 NavLink.badgeMax)。 */
  badgeMax?: number;
}

/**
 * A drill-down group: a labelled entry that opens a sub-list of links.
 * 链接二选一:`items`(一列平铺)或 `groups`(带标题的小节,每节一列)。
 */
export type NavPanel = NavPanelBase &
  ({ items: readonly NavLink[]; groups?: never } | { groups: readonly NavPanelGroup[]; items?: never });

/** 面板的全部链接(平铺或按小节展开),按出现顺序。 */
export function navPanelLinks(panel: NavPanel): readonly NavLink[] {
  return panel.groups ? panel.groups.flatMap((group) => [...group.items]) : panel.items;
}

export type NavNode =
  | { readonly kind: "link"; readonly link: NavLink }
  | { readonly kind: "panel"; readonly panel: NavPanel };

/** A visual cluster of nodes. `divider` renders a top rule + spacing. */
export interface NavGroup {
  key: string;
  nodes: readonly NavNode[];
  divider?: boolean;
  /**
   * Optional group title, rendered as a small eyebrow above the group's items
   * (desktop sidebar and mobile drawer alike).
   *
   * A title is what tells two adjacent clusters apart — a rule alone says
   * "something changed here" without saying what. Prefer it over `divider` for
   * a named section; a group that carries both draws the rule *above* the
   * title, never between the title and its items.
   */
  label?: ReactNode;
  /** 带标题分组容器的 `data-test-id`;标题为 `${testId}-label`(没有 `label` 时不渲染容器)。 */
  testId?: string;
}

export interface NavModel {
  groups: readonly NavGroup[];
}

/**
 * 导航链接的渲染覆盖(可选):缺省 `NavIntentLink`(`RouterLink` + 意图通道),Next 宿主用 `renderNextNavLink`;
 * 选中项带 `aria-current="page"`。`onNavigate(event)` 记导航意图(只认普通左键、未被 `preventDefault()` 的点击,
 * 见 `NavIntentProvider`)并关闭手机抽屉:
 * - 放行的点击:点击处理里**最先**调 `onNavigate(event)`;
 * - 要拦的点击(未保存提示):先 `event.preventDefault()`,再调 `onNavigate(event)`(关抽屉,不记意图);
 *   用户确认后宿主 `nav.onIntent(href)` + 路由跳转。
 * 预取(`NavIntentProvider onPrefetch`)由链接自己接:自写链接用 `navIntentTarget(useNavIntentChannel(), href)` 的
 * `prefetchHandlers` 展开到链接上。函数不依赖渲染期数据时写成模块级常量(引用不变,导航不重绘)。
 * 公共参数见 `LinkRenderArgs`(`onNavigate` ↔ `onClick`);链接行为字段给了才出现。
 */
export type RenderNavLink = (args: RouterLinkRenderBehavior & {
  href: string;
  active: boolean;
  className: string;
  testId?: string;
  onNavigate: (event: NavClickEvent) => void;
  children: ReactNode;
}) => ReactNode;

/** The link / panel a top-level node stands for (shared fields: icon, badge, label, active). */
export function navNodeEntry(node: NavNode): NavLink | NavPanel {
  return node.kind === "link" ? node.link : node.panel;
}

/**
 * Whether the collapsed sidebar can draw the model as an icon rail: every
 * top-level node carries an `icon` (and there is at least one). One missing icon
 * keeps the legacy blank rail — a rail of half icons, half nothing reads as broken.
 */
export function navModelHasIcons(model: NavModel): boolean {
  let count = 0;
  for (const group of model.groups) {
    for (const node of group.nodes) {
      const icon = navNodeEntry(node).icon;
      if (icon === undefined || icon === null || icon === false) return false;
      count += 1;
    }
  }
  return count > 0;
}

/** 按 id 找顶层分区;`null` / 找不到返回 `null`(侧栏与手机抽屉共用)。 */
export function findNavPanel(model: NavModel, id: string | null): NavPanel | null {
  if (!id) return null;
  for (const group of model.groups) {
    for (const node of group.nodes) {
      if (node.kind === "panel" && node.panel.id === id) return node.panel;
    }
  }
  return null;
}

/** 所有导航节点按出现顺序展开。 */
function allNavNodes(model: NavModel): NavNode[] {
  return model.groups.flatMap((group) => [...group.nodes]);
}

/** 当前选中的节点标签;`found` 区分「没有选中项」与「选中项标签本身为 undefined」。 */
type ActiveLabel = { found: true; label: ReactNode } | { found: false };
const NOT_FOUND: ActiveLabel = { found: false };

/** 面板里当前选中的叶子。 */
function activeLeafLabel(nodes: readonly NavNode[]): ActiveLabel {
  for (const node of nodes) {
    if (node.kind !== "panel") continue;
    const activeLeaf = navPanelLinks(node.panel).find((item) => item.active);
    if (activeLeaf) return { found: true, label: activeLeaf.label };
  }
  return NOT_FOUND;
}

/** 选中的顶层链接 / 面板。 */
function activeTopLabel(nodes: readonly NavNode[]): ActiveLabel {
  for (const node of nodes) {
    if (node.kind === "link" && node.link.active) return { found: true, label: node.link.label };
    if (node.kind === "panel" && node.panel.active) return { found: true, label: node.panel.label };
  }
  return NOT_FOUND;
}

/** Flatten all links (used to resolve the active label for the mobile bar). */
export function activeNavLabel(model: NavModel): ReactNode | null {
  // A panel and its active leaf are both marked active. The leaf is the current
  // destination and must win over the parent section title on mobile.
  const nodes = allNavNodes(model);
  const leaf = activeLeafLabel(nodes);
  if (leaf.found) return leaf.label;
  const top = activeTopLabel(nodes);
  return top.found ? top.label : null;
}
