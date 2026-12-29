"use client";

import { memo, useCallback, useRef, useSyncExternalStore, type ReactNode, type Ref } from "react";
import { MotionPolicy, motionDomLevel, useMotionLevel, type MotionLevel } from "../motion-policy";
import { useIsPhone } from "../primitives/use-media-query";
import { shellChromePropsEqual, sidebarFooterRowsStyle, useShellComponents, type AppShellComponents, type ResolvedShellComponents } from "./app-shell-slots";
import { NavigationProgress } from "./NavigationProgress";
import { ShellContent, type AppShellContentTransition } from "./app-shell-content";
import { WORKSPACE_CLASS, WorkspaceOwnerScope, useWorkspaceObserver } from "./workspace";
import type { NavModel, NavPanel, RenderNavLink } from "./nav-model";
import { defaultRenderNavLink } from "./nav-parts";
import { APP_SHELL_LABEL_CATALOG } from "./app-shell-labels";
import { useDefaultLabels } from "../use-default-labels";
import type { UiLocale } from "../label-locale";

export type { AppShellComponents } from "./app-shell-slots";

/**
 * 用户区(头像 / 通知 / 语言)落在哪:手机 → 顶栏 `"topbar"`;桌面 → 侧栏底部 `"sidebar"`,
 * 侧栏收起成窄轨时 → `"rail"`。同一时刻只会为其中一个位置渲染。
 */
export type ShellActionsPlacement = "topbar" | "sidebar" | "rail";

/** 外壳自身的本地化文案(宿主从 label catalog 的 `navigation` 段取)。 */
export interface AppShellLabels {
  /** 主导航地标的 aria-label。 */
  navLabel: string;
  /** 手机汉堡按钮 / 抽屉标题。 */
  menu: string;
  /** 抽屉关闭按钮。 */
  close: string;
  /** 下钻面板的返回按钮。 */
  backToMain: string;
  /** 侧栏收起按钮(快捷键提示只进 `title`)。 */
  collapseSidebar: string;
  /** 侧栏展开按钮。 */
  expandSidebar: string;
  /** 进度条状态文案(视觉隐藏,只读给读屏),例如「加载中」。 */
  loading?: string;
}

/** 导航模型 + 受控的下钻状态;侧栏与手机抽屉共用同一份。 */
export interface AppShellNav {
  model: NavModel;
  openPanelId: string | null;
  onOpenPanel: (panel: NavPanel) => void;
  onBack: () => void;
  /** 链接渲染覆盖;缺省 `RouterLink`(EasyRouterProvider 的 Link,没挂时原生 `<a>`)。 */
  renderLink?: RenderNavLink;
  /**
   * 路由身份(通常是 pathname):变化时关闭手机抽屉。
   * 用户区弹层不归外壳管 —— 请把同一个值传给 EnterpriseTopbarActions 的 `pathKey`。
   */
  pathKey: string;
  mainViewTestId?: string;
}

export interface AppShellProps {
  /** 品牌(logo + 应用名):桌面在侧栏头部,手机在顶栏。 */
  brand: ReactNode;
  /** Called for exactly ONE placement at a time: phone → "topbar"; desktop → "sidebar" | "rail". */
  renderActions?: (placement: ShellActionsPlacement) => ReactNode;
  nav: AppShellNav;
  /** 外壳文案;缺省取 `APP_SHELL_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<AppShellLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /**
   * md+:排在 `<main>` 滚动内容的末尾(sticky-footer:内容短时贴视口底,内容长时随内容滚到最后)。
   * 手机上不渲染 —— 同一份文案请交给 `drawerFooter`。
   */
  footer?: ReactNode;
  /**
   * 手机:抽屉底部的页脚文案。建议传 `<EnterpriseConfiguredFooter bare />`:
   * 抽屉已经是 `role="dialog"`,再嵌一个 `<footer>` 会多出一个 contentinfo 地标。
   */
  drawerFooter?: ReactNode;
  children: ReactNode;
  /**
   * 有一次客户端导航在途:内容列顶边显示延迟出现的进度条,`<main>` 挂 `aria-busy`。
   * 宿主用 `useNavIntent(pathname).pending` 喂它。
   */
  pending?: boolean;
  /**
   * 只给 `<main>` 挂 `aria-busy`(= `pending || busy`),不驱动顶边进度条。
   * 用于宿主自己画了等待态的场合,例如宿主的路由切换覆盖层(`mainOverlay`)。
   */
  busy?: boolean;
  /** Extra classes for the scrollable <main>. */
  mainClassName?: string;
  /** 宿主拿到 `<main>`(例如路由切换时滚回顶部);与内部的工作区观测共用同一个节点。 */
  mainRef?: Ref<HTMLElement>;
  /** Layer over the main column (absolute inset-0, not scrolled) — e.g. a route-pending overlay. */
  mainOverlay?: ReactNode;
  /**
   * 根节点 `data-test-id`;部件 `${testId}-sidebar`(侧栏,其子部件见 `SidebarProps.testId`)/ `-mobile-nav`(手机抽屉)/
   * `-topbar`(手机顶栏)/ `-phone-topbar` / `-progress` / `-main` / `-content` / `-main-overlay` / `-footer`。
   */
  testId?: string;
  /**
   * 动效档位。外壳默认渲染一层 `<MotionPolicy>`(motion/react 跟随系统减少动态,档位镜像到 `<html>`,
   * portal 浮层也遵守);省略时沿用外层宿主的 Policy,没有外层就是 "default"。
   * 页面内再嵌 `<MotionPolicy>` 仍然就近优先。档位标记写在外壳根节点上(不加额外包裹节点)。
   */
  motionLevel?: MotionLevel | (string & {});
  /**
   * 路由切换(`nav.pathKey` 变化)时内容区的过渡。默认 `"none"`(页面模板首次挂载已有入场);
   * `"fade"` = 内容包裹层淡入一次(navigation 档,只动 opacity,不重挂内容),跟随 `motionLevel` / MotionPolicy。
   */
  contentTransition?: AppShellContentTransition;
  /**
   * 替换内部部件(Sidebar / Topbar / MobileNav),props 与内置组件相同;没给的用内置。
   * 用于包装埋点、局部换外观,以及测试里换桩组件(不必 `vi.mock` EasyUI 内部文件)。
   */
  components?: AppShellComponents;
  /**
   * 桌面侧栏展开态页脚的行数估值(每行按 2.5rem),默认 1;只用于服务端首帧,挂载后页脚按实测内容定高。
   * 宿主在 `renderActions("sidebar")` 里多放几行时给行数,首帧不跳。
   */
  sidebarFooterRows?: number;
}

/**
 * Top padding of the scrollable content column, in px (phone / md+). The gap
 * between the topbar (phone) / viewport top (desktop) and the first row of
 * content is deliberately tight — a thick white band there only wastes the
 * first screen.
 */
export const APP_SHELL_MAIN_PADDING_TOP_PX = { base: 12, md: 16 } as const;

/**
 * Same value as a CSS custom property, set on `<main>` itself by
 * `APP_SHELL_MAIN_PADDING` and therefore inherited by everything inside it.
 * Sticky page chrome that must cover the top padding band (e.g. a detail
 * header's `before:` mask, or `top: calc(-1 * …)`) reads it instead of
 * hard-coding a breakpoint pair: `before:h-[var(--app-shell-main-pt)]`.
 */
export const APP_SHELL_MAIN_PADDING_TOP_VAR = "--app-shell-main-pt";

/**
 * 内容列左右留白(手机 16;md / xl 随「行距」偏好:紧凑 16 / 24、宽松 24 / 32px)。需要「出血」贴到 `<main>` 边缘的元素
 * (整宽分隔条、页脚)用 `calc(var(--app-shell-main-px) * -1)` 抵消,不再抄断点。
 */
export const APP_SHELL_MAIN_PADDING_X_VAR = "--app-shell-main-px";

/** 内容列底部留白(手机 16;md 起随「行距」偏好:紧凑 16、宽松 24px);页脚用它把自己贴回 `<main>` 底边。 */
export const APP_SHELL_MAIN_PADDING_BOTTOM_VAR = "--app-shell-main-pb";

/**
 * Horizontal/vertical rhythm of the scrollable content column: 16px on phones;
 * from md the side / bottom padding follows the 行距 preference through
 * `--ui-shell-px` / `--ui-shell-px-xl` / `--ui-shell-pb` (theme.css) — compact
 * 16 / 24 / 16, comfortable 24 / 32 / 24 (no 2xl/3xl steps — wide screens give their extra width
 * to the workspace, and page content adapts to the workspace width via `ws-*`).
 * Hosts that compose their own `<main>` (e.g. a custom admin shell) mirror
 * this string so the two frames stay in sync.
 *
 * The string also defines the three custom properties above on the element it
 * is applied to — so a host `<main>` that mirrors it gets the variables for free.
 * The bottom padding keeps the last row off the footer.
 */
export const APP_SHELL_MAIN_PADDING = [
  "px-4 [--app-shell-main-px:16px]",
  "[--app-shell-main-pt:12px] pt-[var(--app-shell-main-pt)]",
  "pb-4 [--app-shell-main-pb:16px]",
  "md:px-[var(--app-shell-main-px)] md:[--app-shell-main-px:var(--ui-shell-px,24px)] md:[--app-shell-main-pt:16px]",
  "md:pb-[var(--app-shell-main-pb)] md:[--app-shell-main-pb:var(--ui-shell-pb,24px)]",
  "xl:[--app-shell-main-px:var(--ui-shell-px-xl,32px)]",
].join(" ");

/**
 * 桌面页脚的出血:左右抵消 `<main>` 的横向留白、底部抵消底部留白,
 * 顶部再补回同样的底部留白,让最后一行内容与页脚之间仍有原来的间距。
 */
const FOOTER_BLEED =
  "mx-[calc(var(--app-shell-main-px)*-1)] mb-[calc(var(--app-shell-main-pb)*-1)] mt-[var(--app-shell-main-pb)]";

/**
 * EasyUI application frame. Desktop (md+): full-height sidebar (brand in its
 * header, user actions in its footer, collapsible to a rail) next to a
 * scrollable main column — no topbar. Phone: a 48px topbar (hamburger + brand +
 * actions) over the main column; the nav lives in the drawer.
 *
 * The frame is exactly one viewport tall (`h-dvh`, not `min-h-dvh`): the whole
 * `min-h-0 flex-1` chain below only resolves against a *definite* height, so
 * with `min-h-dvh` the frame silently grew to content height, `<main>`'s
 * `overflow-y-auto` never engaged and the **window** scrolled instead — which
 * also made the sidebar jitter sideways by the scrollbar width between pages on
 * platforms with classic scrollbars. `<main>`'s own scroller is what the
 * `min-h-0` chain feeds; the footer now lives inside that scroller.
 *
 * `<main>` is the workspace container (`easy-workspace`): page content adapts
 * to its width (`ws-*` variants / `useWorkspaceWidth`), not the viewport's.
 */
/**
 * 桌面侧栏:导航 + 品牌(头部)+ 用户区(底部);手机上不传 renderActions,用户区只挂在顶栏。
 * memo:导航进行中(`pending` / `busy`)翻转时不重渲整条侧栏;宿主保持 brand / renderActions / nav 各字段身份稳定即可受益。
 */
const ShellSidebar = memo(function ShellSidebar({
  brand,
  nav,
  labels,
  renderActions,
  Sidebar,
  testId,
}: Pick<AppShellProps, "brand" | "nav" | "renderActions" | "testId"> & { labels: AppShellLabels } & Pick<ResolvedShellComponents, "Sidebar">) {
  return (
    <Sidebar
      model={nav.model}
      openPanelId={nav.openPanelId}
      onOpenPanel={nav.onOpenPanel}
      onBack={nav.onBack}
      renderLink={nav.renderLink ?? defaultRenderNavLink}
      mainViewTestId={nav.mainViewTestId}
      labels={labels}
      testId={shellPart(testId, "sidebar")}
      header={brand}
      renderFooter={renderActions ? (variant) => renderActions(variant) : undefined}
    />
  );
}, shellChromePropsEqual);

const noopSubscribe = () => () => undefined;

/** 是否已水合:服务端快照 `false`、客户端 `true`。走 useSyncExternalStore,水合那一遍仍取服务端值,标记一致。 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/**
 * 按当前形态分配品牌 / 用户区 / 页脚:手机只进顶栏(页脚进抽屉),桌面只进侧栏与内容区末尾。
 * 水合前形态未知:品牌两处各画一份(顶栏包裹 md:hidden、侧栏 hidden md:flex,CSS 只露出一份),
 * 手机首屏也有品牌;水合后只留当前形态那一份。
 */
function formFactorSlots(
  isPhone: boolean,
  hydrated: boolean,
  brand: ReactNode,
  renderActions: AppShellProps["renderActions"],
  footer: ReactNode,
) {
  if (isPhone) {
    return { topbarBrand: brand, topbarActions: renderActions, sidebarBrand: null, sidebarActions: undefined, mainFooter: null };
  }
  return { topbarBrand: hydrated ? null : brand, topbarActions: undefined, sidebarBrand: brand, sidebarActions: renderActions, mainFooter: footer };
}

/** 外壳部件的 test id:`${testId}-<name>`;外壳没给 `testId` 时不写。 */
function shellPart(testId: string | undefined, name: string): string | undefined {
  return testId ? `${testId}-${name}` : undefined;
}

/** 外壳根节点的档位标记:与它渲染的 MotionPolicy 同一解析(省略 motionLevel 时沿用外层)。 */
function useShellDomLevel(motionLevel: AppShellProps["motionLevel"]) {
  const inherited = useMotionLevel();
  return motionDomLevel(motionLevel ?? inherited);
}

export function AppShell({
  brand,
  renderActions,
  nav,
  labels: labelsProp,
  locale,
  footer,
  drawerFooter,
  children,
  pending = false,
  busy = false,
  mainClassName = "",
  mainRef,
  mainOverlay,
  testId,
  motionLevel,
  contentTransition = "none",
  components,
  sidebarFooterRows,
}: AppShellProps) {
  // 服务端与首帧一律按「非手机」渲染(品牌例外,两处都有);水合后品牌和用户区都只为当前形态挂一份
  // (避免两份弹层 / 订阅,也避免隐藏的那份品牌留在 DOM 里让 E2E 的严格定位命中两次)。
  const slots = formFactorSlots(useIsPhone(), useHydrated(), brand, renderActions, footer);
  const labels = useDefaultLabels(APP_SHELL_LABEL_CATALOG, labelsProp, locale);
  const parts = useShellComponents(components);
  const domLevel = useShellDomLevel(motionLevel);
  // 不要 Policy 的 display:contents 包裹:外壳根节点仍是第一个子元素(宿主 `[&>div]:h-full` 这类容器不受影响),
  // CSS 档位标记直接写在根节点上;JS 动效走 context,portal 浮层走 <html> 镜像。
  return (
    <MotionPolicy level={motionLevel} wrapper={false}>
      <div
        className="flex h-dvh flex-col overflow-hidden bg-paper"
        style={sidebarFooterRowsStyle(sidebarFooterRows)}
        data-easy-motion={domLevel}
        data-test-id={testId}
      >
        <PhoneTopbar
          brand={slots.topbarBrand}
          renderActions={slots.topbarActions}
          nav={nav}
          labels={labels}
          drawerFooter={drawerFooter}
          testId={testId}
          components={parts}
        />
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <ShellSidebar
            brand={slots.sidebarBrand}
            nav={nav}
            labels={labels}
            renderActions={slots.sidebarActions}
            Sidebar={parts.Sidebar}
            testId={testId}
          />
          {/* 进度条与覆盖层挂在这层 relative 包裹里、`<main>` 之外:贴内容列、不随内容滚动。 */}
          <div className="relative flex min-h-0 w-full min-w-0 flex-1 flex-col">
            <NavigationProgress pending={pending} label={labels.loading} testId={shellPart(testId, "progress")} />
            <ShellMain
              testId={testId}
              busy={pending || busy}
              mainClassName={mainClassName}
              mainRef={mainRef}
              footer={slots.mainFooter}
              transition={contentTransition}
              transitionKey={nav.pathKey}
            >
              {children}
            </ShellMain>
            {mainOverlay ? (
              <div className="absolute inset-0 z-10" data-test-id={shellPart(testId, "main-overlay")}>
                {mainOverlay}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </MotionPolicy>
  );
}

interface PhoneTopbarProps {
  brand: ReactNode;
  /** 只在手机上给:顶栏用户区在这里按 `"topbar"` 渲染(在 memo 边界内调用,宿主回调稳定时不随 pending 重渲)。 */
  renderActions: AppShellProps["renderActions"];
  nav: AppShellNav;
  labels: AppShellLabels;
  drawerFooter?: ReactNode;
  testId?: string;
  components: ResolvedShellComponents;
}

/**
 * 手机顶栏(`md:hidden` 包裹):汉堡 + 品牌 + 用户区。
 * 包裹层始终渲染(SSR 首帧在手机上也有顶栏与品牌);用户区只在确认是手机后才挂。
 * memo 与侧栏同理:`pending` 翻转不重渲顶栏与抽屉。
 */
const PhoneTopbar = memo(function PhoneTopbar({ brand, renderActions, nav, labels, drawerFooter, testId, components }: PhoneTopbarProps) {
  const { Topbar, MobileNav } = components;
  return (
    <div className="shrink-0 md:hidden" data-test-id={shellPart(testId, "phone-topbar")}>
      <Topbar
        testId={shellPart(testId, "topbar")}
        brand={brand}
        actions={renderActions?.("topbar") ?? null}
        leading={
          <MobileNav
            variant="trigger"
            model={nav.model}
            renderLink={nav.renderLink ?? defaultRenderNavLink}
            labels={labels}
            pathKey={nav.pathKey}
            testId={shellPart(testId, "mobile-nav")}
            footer={drawerFooter}
          />
        }
      />
    </div>
  );
}, shellChromePropsEqual);

interface ShellMainProps {
  busy: boolean;
  mainClassName: string;
  mainRef?: Ref<HTMLElement>;
  footer: ReactNode;
  transition: AppShellContentTransition;
  transitionKey: string;
  testId?: string;
  children: ReactNode;
}

/** 把回调 ref / 对象 ref 统一转发出去(React 19 的 ref 清理函数不需要,这里只赋值)。 */
function assignRef(ref: Ref<HTMLElement> | undefined, node: HTMLElement | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

/**
 * 可滚动的工作区。内容包裹层 `flex-1`,页脚排在它后面:内容短时页脚被推到底边,
 * 内容长时随内容滚动到最后(sticky-footer)。页脚只在 md+ 显示。
 * `bg-paper-deep`:浅灰工作区衬白卡片;main 是 flex-1 撑满内容列,短页面下方也不会露白带。
 * 背景挂在 main 上而不是 `.easy-workspace` 类上(那个类保持无背景,宿主自建的 main 自行决定)。
 */
function ShellMain({ busy, mainClassName, mainRef, footer, transition, transitionKey, testId, children }: ShellMainProps) {
  const workspaceRef = useRef<HTMLElement | null>(null);
  useWorkspaceObserver(workspaceRef);
  const setMain = useCallback(
    (node: HTMLElement | null) => {
      workspaceRef.current = node;
      assignRef(mainRef, node);
    },
    [mainRef],
  );
  return (
    <main
      ref={setMain}
      // scrollbar-gutter: stable —— main 自己的滚动条出现/消失时内容不再横向抖动。
      style={{ scrollbarGutter: "stable" }}
      aria-busy={busy || undefined}
      className={`${WORKSPACE_CLASS} flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-y-auto bg-paper-deep ${APP_SHELL_MAIN_PADDING} ${mainClassName}`}
      data-test-id={shellPart(testId, "main")}
    >
      <ShellContent transition={transition} transitionKey={transitionKey} testId={shellPart(testId, "content")}>
        <WorkspaceOwnerScope>{children}</WorkspaceOwnerScope>
      </ShellContent>
      {footer ? (
        // data-easy-float-avoid:悬浮的 RecordNavigator 滚到底时让开版权页脚(primitives FLOAT_AVOID_ATTRIBUTE 的字面量,不为它多引一个模块)。
        <div className={`hidden shrink-0 md:block ${FOOTER_BLEED}`} data-easy-float-avoid="true" data-test-id={shellPart(testId, "footer")}>
          {footer}
        </div>
      ) : null}
    </main>
  );
}
