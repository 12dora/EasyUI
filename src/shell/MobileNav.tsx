"use client";

import { useEffect, useState, type CSSProperties, type ReactNode, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { DURATION } from "../motion";
import type { MotionDomLevel, MotionProp } from "../motion-policy";
import { Icon } from "../icons/icon";
import { useEscapeCapture } from "../primitives/escape-capture";
import { useFocusTrap } from "../primitives/focus-trap";
import { LAYER_Z_CLASS } from "../primitives/layer-tiers";
import { DESKTOP_MEDIA_QUERY } from "../primitives/use-media-query";
import { useExitPresence, useOverlayMotion } from "../primitives/use-overlay-motion";
import { useDefaultLabels } from "../use-default-labels";
import type { AppShellLabels } from "./AppShell";
import { APP_SHELL_LABEL_CATALOG } from "./app-shell-labels";
import { activeNavLabel, findNavPanel, type NavModel, type RenderNavLink } from "./nav-model";
import { NavGroupList, NavPanelView, defaultRenderNavLink, groupClassName, panelEnterClass } from "./nav-parts";
import type { UiLocale } from "../label-locale";

const MARKER = "easyui-mobilenav-active-marker";

const TRIGGER_CLASS =
  "easy-hit flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-ink/[0.04] hover:text-ink -ml-1.5";

export interface MobileNavProps {
  model: NavModel;
  /** 链接渲染覆盖;缺省 `RouterLink`(EasyRouterProvider)。 */
  renderLink?: RenderNavLink;
  /** 文案(用 `menu` / `close` / `backToMain` / `navLabel`);缺省取 `APP_SHELL_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<AppShellLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** Bar title fallback when nothing is active (`variant="bar"` only). */
  title?: ReactNode;
  /** Changing this (e.g. pathname) closes the drawer + resets drill state. */
  pathKey?: string;
  /**
   * `"bar"`(默认,旧行为):汉堡 + 当前分区标题的独立顶栏。
   * `"trigger"`:只渲染汉堡按钮本身(自带 `md:hidden`)+ 抽屉 portal,
   * 供宿主塞进 `<Topbar leading>`,这样手机上只剩一条头部栏。
   * 两种形态共用同一套抽屉/下钻/路由关闭逻辑。
   */
  variant?: "bar" | "trigger";
  /**
   * 抽屉底部内容(通常是宿主的 `<EnterpriseConfiguredFooter bare />`)。`AppShell` 在手机上
   * 不渲染内容区末尾的页脚,而是把 `drawerFooter` 转交到这里。两种 `variant` 都渲染这个插槽。
   */
  footer?: ReactNode;
  className?: string;
  /**
   * `data-test-id`:`variant="bar"` 的顶栏本身;子部件 `${testId}-trigger` / `-current` / `-drawer` / `-close` / `-footer`。
   */
  testId?: string;
  /** 抽屉滑入 / 滑出动效:缺省跟随最近的 `<MotionPolicy>`;`"none"` 关闭(关闭即卸载)。 */
  motion?: MotionProp;
}

/**
 * EasyUI mobile navigation: a hamburger button (optionally inside a slim top
 * bar) plus a left off-canvas drawer that renders the SAME drill-down nav model
 * as the desktop sidebar — so secondary menus (records / library / settings…)
 * are reachable on phones instead of being flattened into one scroll strip.
 *
 * Shown only below `md`. Drill-down is local (tapping a group reveals its items
 * without navigating); tapping a leaf link navigates and closes the drawer.
 *
 * Animations are CSS-only — no motion/react on the shell path.
 */
export function MobileNav({
  model,
  renderLink = defaultRenderNavLink,
  labels: labelsProp,
  locale,
  title,
  pathKey,
  variant = "bar",
  footer,
  className = "",
  testId,
  motion,
}: MobileNavProps) {
  const labels = useDefaultLabels(APP_SHELL_LABEL_CATALOG, labelsProp, locale);
  const drawer = useDrawerController(pathKey, motion);
  const triggerOnly = variant === "trigger";

  const trigger = (
    <MenuTrigger
      onOpen={drawer.openDrawer}
      open={drawer.open}
      label={labels.menu}
      standalone={triggerOnly}
      className={className}
      testId={mobileNavPart(testId, "trigger")}
    />
  );

  const portal =
    drawer.mounted && drawer.portalOpen
      ? createPortal(
          <NavDrawer model={model} renderLink={renderLink} labels={labels} footer={footer} drawer={drawer} testId={testId} />,
          document.body,
        )
      : null;

  // trigger 形态没有自己的容器:按钮直接进宿主的 `<Topbar leading>`。
  if (triggerOnly) {
    return (
      <>
        {trigger}
        {portal}
      </>
    );
  }

  const currentLabel = activeNavLabel(model) ?? title ?? null;
  return (
    <div
      className={`z-[3] flex w-full shrink-0 items-center gap-2 border-b border-hairline bg-paper/95 px-4 py-2 backdrop-blur md:hidden ${className}`}
      data-test-id={testId}
    >
      {trigger}
      {currentLabel ? (
        <span className="truncate text-body font-medium text-ink" data-test-id={mobileNavPart(testId, "current")}>
          {currentLabel}
        </span>
      ) : null}
      {portal}
    </div>
  );
}

interface DrawerController {
  open: boolean;
  portalOpen: boolean;
  exiting: boolean;
  mounted: boolean;
  motionLevel: MotionDomLevel | undefined;
  motionStyle: CSSProperties | undefined;
  onExitAnimationEnd: (event: SyntheticEvent<Element, Event>) => void;
  drillId: string | null;
  setPanel: (node: HTMLDivElement | null) => void;
  setDrillId: (id: string | null) => void;
  openDrawer: () => void;
  closeDrawer: () => void;
}

/**
 * 抽屉的全部状态与副作用:开合、退场动画、下钻、焦点陷阱、Esc、断点关闭、
 * 路由变化关闭。两种 variant 共用同一份实现(所以 trigger 形态不是另一条代码路径)。
 */
function useDrawerController(pathKey?: string, motion?: MotionProp): DrawerController {
  const [open, setOpen] = useState(false);
  const [drillId, setDrillId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  // Portal stays mounted through the exit animation(--duration-base,按档位换算;无动效时立即卸载)。
  const overlayMotion = useOverlayMotion(motion);
  const presence = useExitPresence(open, overlayMotion.exitMs(DURATION.base));
  const portalOpen = presence.present;
  const exiting = presence.exiting;

  // 抽屉复用 Dialog 的焦点管理:打开聚焦容器、Tab 环绕、关闭恢复到汉堡按钮。
  useFocusTrap(panel, open && !exiting);
  // 下钻/返回时 main↔drill 子树整体替换,原按钮卸载会让焦点落到 BODY;把焦点拉回容器。
  useEffect(() => {
    if (open && !exiting) panel?.focus?.();
  }, [drillId, open, exiting, panel]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);

  // Close + reset when the route changes.
  useEffect(() => {
    setOpen(false);
    setDrillId(null);
  }, [pathKey]);

  // Esc 关闭(全库层栈,抽屉里打开的浮层先收)。滚动锁移到抽屉子节点(BodyScrollLock),
  // 由退出动画决定解锁时机,退场期间背景不再露出滚动。Esc 关闭也要重置下钻,否则下次打开仍停在旧二级菜单。
  useEscapeCapture(open, () => {
    setOpen(false);
    setDrillId(null);
  }, { root: panel });

  // 桌面断点关闭:抽屉打开后 resize 到 >=md 会因 md:hidden 隐藏节点却仍 open,
  // body overflow 锁死无法滚动。监听 md 断点,进入桌面即关闭并解锁。
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const onChange = () => {
      if (desktop.matches) {
        setOpen(false);
        setDrillId(null);
      }
    };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, [open]);

  return {
    open,
    portalOpen,
    exiting,
    mounted,
    motionLevel: overlayMotion.domLevel,
    motionStyle: overlayMotion.style,
    onExitAnimationEnd: presence.onExitAnimationEnd,
    drillId,
    setPanel,
    setDrillId,
    openDrawer: () => setOpen(true),
    closeDrawer: () => {
      setOpen(false);
      setDrillId(null);
    },
  };
}

/** 子部件 test id:`${testId}-<name>`;没给 `testId` 时不写。 */
function mobileNavPart(testId: string | undefined, name: string): string | undefined {
  return testId ? `${testId}-${name}` : undefined;
}

interface NavDrawerProps {
  model: NavModel;
  renderLink: RenderNavLink;
  labels: AppShellLabels;
  footer?: ReactNode;
  drawer: DrawerController;
  testId?: string;
}

/** 抽屉本体(portal 的内容)。 */
function NavDrawer({ model, renderLink, labels, footer, drawer, testId }: NavDrawerProps) {
  const { menu: menuLabel, close: closeLabel, backToMain: backLabel, navLabel } = labels;
  const { exiting, drillId, setDrillId, setPanel, closeDrawer, motionStyle } = drawer;
  const drillPanel = findNavPanel(model, drillId);
  return (
    <div
      className={`fixed inset-0 ${LAYER_Z_CLASS.modal} md:hidden`}
      role="dialog"
      aria-modal="true"
      aria-label={menuLabel}
      data-easy-motion={drawer.motionLevel}
    >
      <BodyScrollLock />
      <div
        style={motionStyle}
        className={`absolute inset-0 bg-overlay-scrim/30 backdrop-blur-[1px] ${
          exiting ? "easy-drawer-backdrop-exit" : "easy-drawer-backdrop-enter"
        }`}
        onClick={closeDrawer}
      />
      <div
        ref={setPanel}
        tabIndex={-1}
        style={motionStyle}
        onAnimationEnd={drawer.onExitAnimationEnd}
        className={`absolute inset-y-0 left-0 flex w-[82%] max-w-80 flex-col border-r border-hairline bg-paper shadow-overlay focus:outline-none ${
          exiting ? "easy-drawer-panel-exit" : "easy-drawer-panel-enter"
        }`}
        data-test-id={mobileNavPart(testId, "drawer")}
      >
        {/* 抽屉贴视口顶 / 底:刘海与 Home 指示条区域留白,避免按钮被遮挡。 */}
        <div className="flex items-center justify-between border-b border-hairline-soft px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <span className="text-body font-medium text-ink">{menuLabel}</span>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label={closeLabel}
            className="easy-hit flex h-9 w-9 items-center justify-center rounded-md text-ink-faint transition-colors hover:bg-ink/[0.04] hover:text-ink -mr-1.5"
            data-test-id={mobileNavPart(testId, "close")}
          >
            <CloseIcon />
          </button>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4" aria-label={navLabel}>
          {drillPanel ? (
            <div key={`drill-${drillPanel.id}`} className={panelEnterClass(18)} data-test-id={drillPanel.viewTestId}>
              <NavPanelView
                panel={drillPanel}
                backLabel={backLabel}
                onBack={() => setDrillId(null)}
                renderLink={renderLink}
                onNavigate={closeDrawer}
                markerLayoutId={MARKER}
              />
            </div>
          ) : (
            <div key="main" className={panelEnterClass(-18)}>
              {model.groups.map((group, index) => (
                <NavGroupList
                  key={group.key}
                  group={group}
                  className={groupClassName(index, group)}
                  renderLink={renderLink}
                  onOpenPanel={(next) => setDrillId(next.id)}
                  onNavigate={closeDrawer}
                  markerLayoutId={MARKER}
                />
              ))}
            </div>
          )}
        </nav>
        {/* 手机上 AppShell 不在内容区末尾渲染页脚,页脚文案(drawerFooter)落在抽屉底部。这里只是一个透明的布局槽:
            分隔线与内边距属于抽屉自己(和上面的标题行同一套),外观 / 地标由传进来的节点决定 ——
            宿主应当传 `<EnterpriseConfiguredFooter bare />`,避免在抽屉里嵌出第二个 <footer> 地标。 */}
        {footer ? (
          <div className="shrink-0 border-t border-hairline-soft px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" data-test-id={mobileNavPart(testId, "footer")}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * 抽屉的 body 滚动锁。作为 portal 子节点挂载:卸载推迟到退出动画结束后,
 * 所以 overflow 恢复发生在滑出之后,退场期间背景保持锁定。
 */
function BodyScrollLock() {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
  return null;
}


/** 汉堡按钮(两种 variant 共用)。 */
interface MenuTriggerProps {
  onOpen: () => void;
  open: boolean;
  label: string;
  /** trigger 形态:按钮自带 md:hidden,并接收宿主 className;bar 形态由外层容器负责。 */
  standalone: boolean;
  className: string;
  testId?: string;
}

function MenuTrigger({ onOpen, open, label, standalone, className, testId }: MenuTriggerProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      className={standalone ? `${TRIGGER_CLASS} md:hidden ${className}` : TRIGGER_CLASS}
      data-test-id={testId}
    >
      <MenuIcon />
    </button>
  );
}

function MenuIcon() {
  return <Icon glyph="menu" size={20} />;
}

function CloseIcon() {
  return <Icon glyph="x" size={16} />;
}
