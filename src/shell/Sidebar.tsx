"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type TransitionEvent,
} from "react";
import { useMotion } from "../motion-policy";
import { useIsPhone } from "../primitives/use-media-query";
import { useDefaultLabels } from "../use-default-labels";
import type { AppShellLabels } from "./AppShell";
import { APP_SHELL_LABEL_CATALOG } from "./app-shell-labels";
import { findNavPanel, navModelHasIcons, type NavModel, type NavPanel, type RenderNavLink } from "./nav-model";
import { defaultRenderNavLink } from "./nav-parts";
import { useSidebarShortcut, useSidebarState, sidebarShortcutHint, type SidebarMode } from "./sidebar-state";
import {
  SidebarFooterSlot,
  SidebarHeaderRow,
  SidebarNav,
  SidebarPeekPanel,
  SidebarRail,
  SidebarToggleButton,
  sidebarPart,
  type SidebarNavProps,
  type SidebarTogglePart,
} from "./sidebar-parts";
import { SidebarRailNav } from "./sidebar-rail-nav";
import { useSidebarPeek, type SidebarPeek } from "./use-sidebar-peek";
import { notifyWorkspaceResized } from "./workspace";
import type { UiLocale } from "../label-locale";

const MARKER = "easyui-sidebar-active-marker";
const PEEK_MARKER = "easyui-sidebar-peek-active-marker";

/** 读不到侧栏 transition 时长时的兜底:--duration-page 0.3s + 余量。 */
const ANIMATION_FALLBACK_DEFAULT_MS = 450;
/** 兜底计时在实际 transition 时长之外再多等这么久。 */
const ANIMATION_FALLBACK_MARGIN_MS = 150;

export type SidebarFooterVariant = "sidebar" | "rail";

export interface SidebarProps {
  model: NavModel;
  /** Currently drilled-in panel id, or null for the main view (controlled). */
  openPanelId: string | null;
  /** A panel entry was activated (host: open it + navigate to firstHref). */
  onOpenPanel: (panel: NavPanel) => void;
  /** The back button was pressed (host: return to the main view). */
  onBack: () => void;
  /** 链接渲染覆盖(见 RenderNavLink);缺省 `RouterLink`(EasyRouterProvider)。 */
  renderLink?: RenderNavLink;
  /** 文案(用 `navLabel` / `backToMain` / `collapseSidebar` / `expandSidebar`);缺省取 `APP_SHELL_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<AppShellLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 品牌,放在侧栏头部。 */
  header?: ReactNode;
  /**
   * 用户 + 通知。每次渲染只调用一次:展开(及水合前)→ "sidebar",收起 → "rail"。
   * 结果挂在常驻页脚槽里,切换时不卸载 —— 两种形态返回同一组件类型即可保住内部状态。
   */
  renderFooter?: (variant: SidebarFooterVariant) => ReactNode;
  /** Test id for the main (non-drilled) view container. */
  mainViewTestId?: string;
  /**
   * 根节点 `data-test-id`;子部件 `${testId}-collapse` / `-expand` / `-peek-pin` / `-header` / `-rail` /
   * `-rail-nav` / `-rail-peek-zone` / `-rail-tooltip` / `-rail-divider` / `-footer` / `-peek`。
   */
  testId?: string;
  className?: string;
}

/** 解析 CSS 时间列表("0.3s, 150ms")取最大值,毫秒;一个都解析不出来返回 null。 */
function maxCssTimeMs(list: string | undefined): number | null {
  let max: number | null = null;
  for (const part of (list ?? "").split(",")) {
    const match = /^\s*(-?[\d.]+)(ms|s)\s*$/.exec(part);
    if (!match) continue;
    const ms = Number(match[1]) * (match[2] === "s" ? 1000 : 1);
    if (Number.isFinite(ms)) max = Math.max(max ?? 0, ms);
  }
  return max;
}

/**
 * transitionend 没来(标签页在后台、被别的样式打断)时的兜底时长:取侧栏实际的
 * transition-duration + delay 再加一点余量;读不到时按 --duration-page 0.3s 估。
 */
function fallbackDelayMs(element: HTMLElement | null): number {
  if (element === null || typeof window.getComputedStyle !== "function") return ANIMATION_FALLBACK_DEFAULT_MS;
  const style = window.getComputedStyle(element);
  const duration = maxCssTimeMs(style.transitionDuration);
  if (duration === null) return ANIMATION_FALLBACK_DEFAULT_MS;
  return duration + (maxCssTimeMs(style.transitionDelay) ?? 0) + ANIMATION_FALLBACK_MARGIN_MS;
}

/** 水合后再等一帧才允许 transition(首帧不从默认值滑过去)。 */
function useMotionReady(hydrated: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!hydrated) return undefined;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [hydrated]);
  return ready;
}

/**
 * 无动画的宽度变化(未就绪 / 减少动态下切换、水合时从 CSS 的 auto 画法改过来)立即通知工作区;
 * 有动画的切换等 transitionend / 兜底再通知。
 */
function useInstantResizeNotify(hydrated: boolean, collapsed: boolean, mode: SidebarMode, animating: boolean): void {
  const previous = useRef<{ hydrated: boolean; collapsed: boolean } | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = { hydrated, collapsed };
    if (!hydrated || before === null) return;
    if (!before.hydrated) {
      // 水合前 CSS 的 auto 画法:窄档 = 窄轨,宽档 = 展开。
      if (collapsed !== (mode === "narrow")) notifyWorkspaceResized();
      return;
    }
    if (before.collapsed !== collapsed && !animating) notifyWorkspaceResized();
  }, [hydrated, collapsed, mode, animating]);
}

/**
 * 宽度动画编排。`animating` 在渲染期推导(上次见到的 collapsed 与本次不同且允许动画 →
 * 进入动画,直到 transitionend / 兜底计时),不靠 effect 翻转,所以切换的那一次提交里
 * 展开层就已按"动画中"渲染,内容不会先卸再挂。动画期间挂 `data-animating`
 * (CSS 据此临时 overflow:hidden),结束后清掉并通知工作区重新测量。
 */
function useSidebarMotion(asideRef: RefObject<HTMLElement | null>, hydrated: boolean, collapsed: boolean, mode: SidebarMode) {
  const ready = useMotionReady(hydrated);
  // 跟随 MotionPolicy(级别 none)与系统减少动态:不动画时立即切换并通知工作区,不等不会来的 transitionend。
  const motionOff = useMotion("navigation") === null;
  const instant = !ready || motionOff;
  const [seen, setSeen] = useState(collapsed);
  const [pending, setPending] = useState(false);
  if (seen !== collapsed) {
    // 渲染期调整状态(React 推荐的"根据上一次渲染派生"写法)
    setSeen(collapsed);
    setPending(!instant);
  }
  const animating = pending && !instant;

  const finish = useCallback(() => {
    setPending(false);
    notifyWorkspaceResized();
  }, []);

  useEffect(() => {
    if (!animating) return undefined;
    const timer = setTimeout(finish, fallbackDelayMs(asideRef.current));
    return () => clearTimeout(timer);
  }, [animating, collapsed, finish, asideRef]);

  useInstantResizeNotify(hydrated, collapsed, mode, animating);

  const onTransitionEnd = useCallback(
    (event: TransitionEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget || event.propertyName !== "width" || !animating) return;
      finish();
    },
    [animating, finish],
  );

  return { ready, animating, onTransitionEnd };
}


/**
 * 用户主动切换后把焦点交给"对面"的按钮(收起 → 展开按钮,展开 → 收起按钮):
 * 原按钮所在层会变 inert / 卸掉,不接手的话焦点会掉到 <body>。
 * 只响应 request 过的那次变化;媒体查询、其他标签页引起的变化不动焦点。
 */
function useToggleFocus(asideRef: RefObject<HTMLElement | null>, collapsed: boolean) {
  const target = useRef<SidebarTogglePart | null>(null);
  useLayoutEffect(() => {
    const part = target.current;
    target.current = null;
    if (part === null) return;
    asideRef.current?.querySelector<HTMLElement>(`[data-part='${part}']`)?.focus();
  }, [collapsed, asideRef]);
  return useCallback((nextCollapsed: boolean) => {
    target.current = nextCollapsed ? "sidebar-expand" : "sidebar-collapse";
  }, []);
}

/** 快捷键切换时只在焦点本来就在侧栏里(或无处可落)时接管焦点,不从正文里抢焦点。 */
function focusWouldBeLost(aside: HTMLElement | null): boolean {
  const active = document.activeElement;
  if (active === null || active === document.body) return true;
  return aside?.contains(active) ?? false;
}

/** 状态、快捷键、焦点、动画编排汇总;Sidebar 本体只管拼装。 */
function useSidebarController(asideRef: RefObject<HTMLElement | null>) {
  const { hydrated, collapsed, mode, toggle, setCollapsed } = useSidebarState();
  const isCollapsed = hydrated && collapsed;
  const isPhone = useIsPhone();
  const requestFocus = useToggleFocus(asideRef, isCollapsed);

  const onToggle = useCallback(() => {
    requestFocus(!isCollapsed);
    toggle();
  }, [isCollapsed, requestFocus, toggle]);
  const onShortcut = useCallback(() => {
    if (focusWouldBeLost(asideRef.current)) requestFocus(!isCollapsed);
    toggle();
  }, [asideRef, isCollapsed, requestFocus, toggle]);
  const onPin = useCallback(() => {
    if (isCollapsed) requestFocus(false);
    setCollapsed(false);
  }, [isCollapsed, requestFocus, setCollapsed]);

  // 手机上侧栏不显示(抽屉导航),快捷键也不该在背后切它。
  useSidebarShortcut(onShortcut, hydrated && !isPhone);
  const motion = useSidebarMotion(asideRef, hydrated, isCollapsed, mode);
  // 提示文本按平台不同;水合前固定用服务端那份,避免 title 水合不一致。
  const hint = hydrated ? sidebarShortcutHint() : "Ctrl+\\";
  return { hydrated, isCollapsed, onToggle, onPin, hint, ...motion };
}

type NavLayerProps = Omit<SidebarNavProps, "markerLayoutId" | "onNavigate">;

/** 布尔 → 数据属性(false 时不渲染属性)。 */
function dataFlag(on: boolean): "" | undefined {
  return on ? "" : undefined;
}

function sidebarStateAttr(hydrated: boolean, collapsed: boolean): "auto" | "collapsed" | "expanded" {
  if (!hydrated) return "auto";
  return collapsed ? "collapsed" : "expanded";
}

/** 展开层(头部 + 导航):固定 200px 内宽(动画中文字不重排);收起静止时内容卸掉,只留空壳。 */
function ExpandedLayer({
  show,
  inert,
  header,
  toggleButton,
  nav,
  testId,
}: {
  show: boolean;
  inert: boolean;
  header: ReactNode;
  toggleButton: ReactNode;
  nav: NavLayerProps;
  testId?: string;
}) {
  return (
    <div className="easy-sidebar-expanded absolute inset-y-0 left-0 flex flex-col" inert={inert}>
      {show ? (
        <>
          <SidebarHeaderRow header={header} action={toggleButton} testId={sidebarPart(testId, "header")} />
          <SidebarNav {...nav} markerLayoutId={MARKER} />
        </>
      ) : null}
    </div>
  );
}

/** 窥视浮层内容:头部(「钉住」= 展开)+ 导航;点任何链接即收回。 */
interface PeekLayerProps {
  peek: SidebarPeek;
  header: ReactNode;
  pinButton: ReactNode;
  nav: NavLayerProps;
  testId?: string;
}

function PeekLayer({ peek, header, pinButton, nav, testId }: PeekLayerProps) {
  if (!peek.open) return null;
  return (
    <SidebarPeekPanel handlers={peek.panelHandlers} testId={sidebarPart(testId, "peek")}>
      <SidebarHeaderRow header={header} action={pinButton} testId={sidebarPart(testId, "header")} />
      <SidebarNav {...nav} markerLayoutId={PEEK_MARKER} onNavigate={peek.close} />
    </SidebarPeekPanel>
  );
}

/**
 * EasyUI desktop sidebar(v2):200px 展开 ⇄ 64px 窄轨,头部放品牌,底部放用户 + 通知。
 * 收起态在窄轨中段悬停会"窥视"出完整导航浮层;Ctrl+\(macOS ⌘\)切换。
 * 状态按浏览器、按宽 / 窄两档持久化(见 sidebar-state.ts)。
 *
 * 水合前 `data-sidebar-state="auto"`,由 theme.css 按视口决定画成展开还是窄轨,
 * 所以 SSR 首屏就是对的。下钻面板与选中标记的动画保持不变。Hidden below `md`.
 */
export function Sidebar(props: SidebarProps) {
  const { model, openPanelId, header, renderFooter, testId } = props;
  const labels = useDefaultLabels(APP_SHELL_LABEL_CATALOG, props.labels, props.locale);
  const asideRef = useRef<HTMLElement>(null);
  const { hydrated, isCollapsed, onToggle, onPin, hint, ready, animating, onTransitionEnd } = useSidebarController(asideRef);
  // 图标轨:全部顶层节点有图标时窄轨直接排图标按钮(名称走 tooltip),不再需要窥视浮层 ——
  // 两者同时在场还会让同一批 test id 出现两份。
  const iconRail = navModelHasIcons(model);
  const resting = isCollapsed && !animating;
  const peek = useSidebarPeek(resting && !iconRail);
  // 水合前固定 "sidebar"(与服务端一致);槽位是同一个元素,水合时不重挂。
  const footerVariant: SidebarFooterVariant = isCollapsed ? "rail" : "sidebar";
  const nav: NavLayerProps = {
    model,
    openPanel: findNavPanel(model, openPanelId),
    onOpenPanel: props.onOpenPanel,
    onBack: props.onBack,
    renderLink: props.renderLink ?? defaultRenderNavLink,
    navLabel: labels.navLabel,
    backLabel: labels.backToMain,
    mainViewTestId: props.mainViewTestId,
  };
  const toggle = (part: SidebarTogglePart, label: string, expanded: boolean, onClick: () => void) => (
    <SidebarToggleButton label={label} hint={hint} expanded={expanded} onClick={onClick} part={part} testId={sidebarPart(testId, part.slice("sidebar-".length))} />
  );

  return (
    <aside
      ref={asideRef}
      className={`easy-sidebar relative hidden h-full shrink-0 flex-col border-r border-hairline bg-paper md:flex ${props.className ?? ""}`}
      data-sidebar-state={sidebarStateAttr(hydrated, isCollapsed)}
      data-ready={dataFlag(ready)}
      data-animating={dataFlag(animating)}
      data-test-id={testId}
      onTransitionEnd={onTransitionEnd}
    >
      <div className="relative min-h-0 w-full flex-1">
        <ExpandedLayer
          // 收起静止时卸掉展开层内容:窥视浮层复用同样的 test id / 选中标记,不能两份同时在场。
          show={!isCollapsed || animating}
          inert={isCollapsed}
          header={header}
          nav={nav}
          testId={testId}
          toggleButton={toggle("sidebar-collapse", labels.collapseSidebar, true, onToggle)}
        />
        <SidebarRail
          inert={hydrated && !isCollapsed}
          peekHandlers={peek.railHandlers}
          testId={testId}
          nav={
            iconRail ? (
              <SidebarRailNav model={model} renderLink={nav.renderLink} navLabel={labels.navLabel} withTestIds={resting} testId={testId} />
            ) : undefined
          }
          expandButton={toggle("sidebar-expand", labels.expandSidebar, false, onToggle)}
        />
      </div>
      {/* 常驻页脚槽:两层之外、树位置固定,收起 / 展开 / 水合都不重挂宿主组件 */}
      {renderFooter ? (
        <SidebarFooterSlot variant={footerVariant} testId={sidebarPart(testId, "footer")}>
          {renderFooter(footerVariant)}
        </SidebarFooterSlot>
      ) : null}
      <PeekLayer
        peek={peek}
        header={header}
        nav={nav}
        testId={testId}
        pinButton={toggle("sidebar-peek-pin", labels.expandSidebar, false, onPin)}
      />
    </aside>
  );
}
