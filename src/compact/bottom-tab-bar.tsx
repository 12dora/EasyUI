"use client";

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import type { LinkRenderArgs, RouterLinkBehavior } from "../router";
import { pickLinkBehavior } from "../router/router";
import { navIntentTarget, useNavIntentChannel } from "../shell/nav-intent-context";
import { NavIntentLink } from "../shell/nav-intent-link";
import { NavBadge, hasBadge } from "../shell/nav-parts";
import { useDefaultLabels } from "../use-default-labels";
import { BOTTOM_TAB_BAR_LABEL_CATALOG, type BottomTabBarLabels } from "./bottom-tab-bar-labels";
import { COMPACT_MAX_WIDTH_CLASS, useCompactMaxWidth, type CompactAppFrameMaxWidth } from "./compact-width";
import type { UiLocale } from "../label-locale";

/**
 * 底栏一项。`href` / `label` / 权限筛选都由宿主给;链接行为字段(`prefetch` / `scroll` / …)原样转交路由层,
 * `prefetch` 省略时为 `false`(底栏常驻,逐项预取会在首屏把整站拉一遍 —— 需要时用 `NavIntentProvider onPrefetch`)。
 */
export interface BottomTabItem extends RouterLinkBehavior {
  key: string;
  href: string;
  label: string;
  /** 可选 20px 图标,排在文字上方(装饰,`aria-hidden`)。 */
  icon?: ReactNode;
  /** 计数角标(只放待办数 / 未读数;属性用文字,不用角标)。`0` / `""` 不显示。 */
  badge?: ReactNode;
  /** 角标的读屏文案,例如「3 条待处理」(角标本身 `aria-hidden`)。 */
  badgeLabel?: string;
  /** 数字角标上限:超过显示「99+」(缺省 `BADGE_COUNT_MAX` = 99;`Infinity` 不封顶)。只作用于 number 型 `badge`。 */
  badgeMax?: number;
  /** 缺省 `${testId}-${key}`(底栏给了 `testId` 时)。 */
  testId?: string;
  /** 不可用:渲染为不可点的文字,不是链接。 */
  disabled?: boolean;
}

export interface BottomTabBarProps {
  items: readonly BottomTabItem[];
  /** 当前项的 `key`;没有匹配项(如二级页)时传 `null`。 */
  activeKey: string | null;
  /** 文案;缺省取 `BOTTOM_TAB_BAR_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<BottomTabBarLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /**
   * 链接渲染覆盖;缺省 `NavIntentLink`(`RouterLink` + 意图通道)。自写时把参数里的 `onClick` 接到链接上(记意图);
   * 要 `onPrefetch` 预取就用 `NextNavLink` / `NavIntentLink`,或自己展开 `navIntentTarget(...).prefetchHandlers`。
   */
  renderLink?: (args: LinkRenderArgs) => ReactNode;
  /** 格子所在列的最大宽度;缺省跟随外层 `CompactAppFrame` 的 `maxWidth`(框外为 `"xl"`)。 */
  maxWidth?: CompactAppFrameMaxWidth;
  testId?: string;
  className?: string;
}

/** 链接与不可用项共用的格子:整格可点、高 56px(≥ 44px)、粗指针下 `easy-hit` 再兜底。 */
// 格高取 theme.css 的 --easy-bottom-nav-cell(56px);悬浮钮让位用的 --easy-bottom-nav-height 由同一令牌 + border-t 算出。
const CELL =
  "easy-hit relative flex h-(--easy-bottom-nav-cell) w-full flex-col items-center justify-center gap-0.5 px-1 transition-colors focus-visible:outline-offset-[-2px]";
/** 选中:主色链接档(nav-active)字 + 顶边同色指示条(与侧栏选中同一套)。 */
const ACTIVE =
  "font-semibold text-nav-active before:absolute before:inset-x-[30%] before:top-0 before:h-0.5 before:rounded-b-sm before:bg-nav-active";
const IDLE = "text-ink-soft hover:text-ink";
const DISABLED = "cursor-not-allowed text-ink-faint";

function cellClass(item: BottomTabItem, active: boolean): string {
  const tone = item.disabled ? DISABLED : active ? ACTIVE : IDLE;
  // 有图标时文字退到说明字号,两行合计仍在 56px 内;纯文字用 14/22。
  return `${CELL} ${item.icon ? "text-caption" : "text-body-plus"} ${tone}`;
}

/**
 * 角标位置:有图标时挂在图标右上角(压图标不压字);纯文字时排在文字右侧、垂直居中(行内,不叠字)。
 */
function CellContent({ item }: { item: BottomTabItem }) {
  const badge = hasBadge(item.badge) ? item.badge : null;
  if (item.icon) {
    return (
      <span className="inline-flex max-w-full flex-col items-center gap-0.5">
        <span className="relative flex size-5 items-center justify-center" data-part="bottom-tab-icon">
          <span className="flex size-5 items-center justify-center [&>svg]:size-5" aria-hidden="true">
            {item.icon}
          </span>
          {badge !== null ? (
            <NavBadge badge={badge} label={item.badgeLabel} max={item.badgeMax} className="absolute -top-1.5 left-3" />
          ) : null}
        </span>
        <span className="max-w-full truncate">{item.label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex max-w-full items-center gap-1">
      <span className="min-w-0 truncate">{item.label}</span>
      {badge !== null ? <NavBadge badge={badge} label={item.badgeLabel} max={item.badgeMax} /> : null}
    </span>
  );
}

interface BottomTabCellProps {
  item: BottomTabItem;
  active: boolean;
  testId?: string;
  renderLink: (args: LinkRenderArgs) => ReactNode;
}

/**
 * 可用项走意图通道:链接 `onClick` 里普通左键点击记意图(宿主 `renderLink` 须把 `onClick` 接到链接上);
 * 预取由链接自己接(缺省 `NavIntentLink`)。不可用项什么也不挂。
 */
function BottomTabCell({ item, active, testId, renderLink }: BottomTabCellProps) {
  const intent = navIntentTarget(useNavIntentChannel(), item.href, item.target);
  const className = cellClass(item, active);
  if (item.disabled) {
    return (
      <BottomTabSlot>
        <span className={className} aria-disabled="true" data-test-id={testId} data-part="bottom-tab-link">
          <CellContent item={item} />
        </span>
      </BottomTabSlot>
    );
  }
  // 行为字段(含 `data-nav-*` 跳转标记)统一经 pickLinkBehavior;底栏 prefetch 缺省 false。
  const link = renderLink({
    ...pickLinkBehavior({ ...item, prefetch: item.prefetch ?? false }),
    href: item.href,
    className,
    testId,
    active,
    onClick: intent.onLinkClick,
    children: <CellContent item={item} />,
  });
  return <BottomTabSlot>{link}</BottomTabSlot>;
}

function BottomTabSlot({ children }: { children: ReactNode }) {
  return <li className="flex min-w-0 flex-1">{children}</li>;
}

const defaultRenderLink = (args: LinkRenderArgs) => <NavIntentLink {...args} dataPart="bottom-tab-link" />;

function itemTestId(item: BottomTabItem, barTestId: string | undefined): string | undefined {
  return item.testId ?? (barTestId ? `${barTestId}-${item.key}` : undefined);
}

// 当前「真正贴在视口底部且可见」的底栏;非空时 <html data-easy-bottom-nav>,theme.css 据此把悬浮按钮抬到底栏之上(--easy-float-nav)。
// 只挂载不算:md:hidden 隐藏的底栏、嵌在页面里的预览底栏都不抬悬浮钮。
const viewportBars = new Set<HTMLElement>();

function syncBottomNavMarker(): void {
  if (viewportBars.size > 0) document.documentElement.setAttribute("data-easy-bottom-nav", "");
  else document.documentElement.removeAttribute("data-easy-bottom-nav");
}

/** 底栏是否可见且底边贴着视口底部(容差 1px)。 */
function isViewportBottomBar(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  return rect.bottom >= window.innerHeight - 1 && rect.top < window.innerHeight;
}

function useBottomNavMarker(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => {
      if (isViewportBottomBar(el)) viewportBars.add(el);
      else viewportBars.delete(el);
      syncBottomNavMarker();
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
      viewportBars.delete(el);
      syncBottomNavMarker();
    };
  }, [ref]);
}

/**
 * 紧凑外壳的底部导航:等宽格、每格 ≥ 44px、底部安全区(`.easy-safe-bottom` 令牌)、当前项 `aria-current="page"` + 链接档主色。
 * 排在 `CompactAppFrame` 的文档流里(`shrink-0`),**不是** `fixed` —— 内容区自己滚动,底栏不遮内容。
 * 与路由无关:链接走路由层 `RouterLink`(或 `renderLink`);导航意图 / 预取走外层 `NavIntentProvider`。
 */
export function BottomTabBar({
  items,
  activeKey,
  labels: labelsProp,
  locale,
  renderLink = defaultRenderLink,
  maxWidth,
  testId,
  className = "",
}: BottomTabBarProps) {
  const labels = useDefaultLabels(BOTTOM_TAB_BAR_LABEL_CATALOG, labelsProp, locale);
  const frameMaxWidth = useCompactMaxWidth();
  const navRef = useRef<HTMLElement>(null);
  useBottomNavMarker(navRef);
  return (
    <nav
      ref={navRef}
      aria-label={labels.navLabel}
      data-part="bottom-tab-bar"
      data-test-id={testId}
      className={`relative shrink-0 border-t border-hairline bg-paper/95 easy-safe-bottom backdrop-blur ${className}`}
    >
      <ul className={`mx-auto flex w-full ${COMPACT_MAX_WIDTH_CLASS[maxWidth ?? frameMaxWidth]}`}>
        {items.map((item) => (
          <BottomTabCell key={item.key} item={item} active={item.key === activeKey} testId={itemTestId(item, testId)} renderLink={renderLink} />
        ))}
      </ul>
    </nav>
  );
}
