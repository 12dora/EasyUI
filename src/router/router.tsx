"use client";

/**
 * EasyUI 路由层:库内从不 import `next/*` 或任何路由。宿主在根部挂一次 `EasyRouterProvider`
 * (或 `EasyUIProvider router={…}`),库内链接、地址栏状态、跳转都走它;不挂时退回原生 `<a>` 与
 * `window.location`。组件自己的 `renderLink` / `history` / `navigate` 属性仍优先于 Provider。
 *
 * Next 适配约 15 行:
 *
 *   "use client";
 *   import NextLink from "next/link";
 *   import { usePathname, useRouter, useSearchParams } from "next/navigation";
 *   import type { EasyRouter, RouterLinkProps, RouterLocation } from "@easy-enterprise/ui/router";
 *
 *   // 展开属性即可:aria-* / data-*(含未保存守卫要读回的 data-nav-replace / data-nav-scroll)原样落到 <a>。
 *   function AppLink({ testId, ...props }: RouterLinkProps) {
 *     return <NextLink {...props} data-test-id={testId} />;
 *   }
 *   function useAppLocation(): RouterLocation {
 *     return { pathname: usePathname(), search: useSearchParams().toString() };
 *   }
 *   export function useAppRouter(): EasyRouter {
 *     const router = useRouter();
 *     return {
 *       Link: AppLink,
 *       navigate: (href, o) => (o?.replace ? router.replace : router.push)(href, { scroll: o?.scroll }),
 *       useLocation: useAppLocation,
 *     };
 *   }
 *
 * 给了 `useLocation`,省略 history 的 `useUrlState` / `useTableQueryWith` 在服务端首屏就按地址栏渲染,
 * 并跟随宿主的每一次跳转;不给时只能在客户端读 `window.location`(服务端首屏按缺省值,水合后再切换)。
 */

import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
  type AriaAttributes,
  type ComponentType,
  type FocusEventHandler,
  type MouseEvent,
  type MouseEventHandler,
  type PointerEventHandler,
  type ReactNode,
  type Ref,
} from "react";

import { notifyLocation, readBrowserPathname, readBrowserSearch, subscribeBrowserLocation } from "./browser-location";
import { navBehaviorAttrs, type NavBehaviorAttrs } from "./nav-behavior-attrs";
import { isPlainNavClick } from "./plain-nav-click";

export interface RouterLinkProps {
  href: string;
  className?: string;
  children?: ReactNode;
  /** → `data-test-id`。宿主 Link 自己负责把它写到 DOM 上。 */
  testId?: string;
  role?: string;
  "aria-label"?: string;
  title?: string;
  target?: string;
  rel?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  /** 指针移入 / 离开、聚焦 / 失焦(导航链接的意图预取用,见 shell `NavIntentLink`);宿主 Link 透传到 DOM 即可。 */
  onPointerEnter?: PointerEventHandler<HTMLAnchorElement>;
  onPointerLeave?: PointerEventHandler<HTMLAnchorElement>;
  onFocus?: FocusEventHandler<HTMLAnchorElement>;
  onBlur?: FocusEventHandler<HTMLAnchorElement>;
  /** 替换当前历史记录而不是新增一条。 */
  replace?: boolean;
  /** 跳转后是否滚到顶部(宿主路由支持时生效)。 */
  scroll?: boolean;
  /** 预取(宿主路由支持时生效;原生 `<a>` 忽略)。 */
  prefetch?: boolean;
  /** 组件结构标记(`data-part`),供测试与样式定位;宿主 Link 透传到 DOM 即可。 */
  "data-part"?: string;
  /** 菜单项 typeahead 用的纯文本(`data-text`);宿主 Link 透传到 DOM 即可。 */
  "data-text"?: string;
  /** 导航项为当前页时 `"page"`。 */
  "aria-current"?: AriaAttributes["aria-current"];
  /** 受阻链接(仍可聚焦,点击只提示原因)写 `true`;宿主 Link 透传到 DOM 即可。 */
  "aria-disabled"?: boolean;
  /** 加载中写 `true`;宿主 Link 透传到 DOM 即可。 */
  "aria-busy"?: boolean;
  /** 落到 `<a>` 的 ref(React 19 ref 即 prop);宿主 Link 展开属性并把 ref 交给 DOM 节点即可。 */
  ref?: Ref<HTMLAnchorElement>;
}

/**
 * 宿主 `Link` 收到的属性:`RouterLinkProps` + 库生成的 `data-nav-*`(`replace` / `scroll={false}` 的 DOM 形态,
 * 由 `pickLinkBehavior` 生成)。宿主 Link 透传到 DOM 即可:未保存守卫拦下点击、确认离开后从被点的 `<a>` 读回,照样 replace / 不滚动。
 */
export type RouterLinkHostProps = RouterLinkProps & NavBehaviorAttrs;

/**
 * 链接行为字段:各组件的 `href` 入口统一透传到 `RouterLink`。都可省略 —— 省略即「宿主路由 / 浏览器缺省」
 * (库不替宿主改缺省;密集列表不想预取时逐个链接传 `prefetch={false}`)。原生 `<a>` 忽略 `prefetch`。
 */
export type RouterLinkBehavior = Pick<RouterLinkProps, "prefetch" | "scroll" | "replace" | "target" | "rel">;

/**
 * `pickLinkBehavior` 的输出:行为字段 + 按 `replace` / `scroll` 生成的 `data-nav-*`。
 * 交给宿主 Link / 组件 `renderLink` 的参数用它;宿主把参数展开到自己的 `<a>` / 路由 Link 上即可。只是输出,组件的输入属性仍是 `RouterLinkBehavior`。
 */
export type RouterLinkRenderBehavior = RouterLinkBehavior & NavBehaviorAttrs;

const LINK_BEHAVIOR_KEYS = ["prefetch", "scroll", "replace", "target", "rel"] as const;

/**
 * 取出已给值的链接行为字段(未给的字段不出现,宿主 Link 不会收到多余的 `undefined` 键),
 * 并按 `replace` / `scroll` 补上 `data-nav-*` —— 库内所有链接、所有 `renderLink` 参数都经这里,跳转标记只在这一处生成。
 */
export function pickLinkBehavior(source: RouterLinkBehavior): RouterLinkRenderBehavior {
  const picked: Record<string, unknown> = {};
  for (const key of LINK_BEHAVIOR_KEYS) {
    if (source[key] !== undefined) picked[key] = source[key];
  }
  return { ...(picked as RouterLinkBehavior), ...navBehaviorAttrs(source) };
}

/**
 * 组件 `renderLink` 的公共参数(新代码统一用它)。各组件既有的参数类型保持不变,都能对应到这里:
 *
 * | 既有类型 | 对应 |
 * | --- | --- |
 * | `EnterpriseLinkRenderArgs`(TopbarActions / NotificationList / GuardedLink / SignedOutSurface) | 同名字段 |
 * | `EnterpriseBrandSlotRenderLinkArgs` / `ListRowLinkArgs` | `href` `className` `children` (`testId`) |
 * | `StatCardLinkArgs` / `PageBackLinkRenderArgs` | 同上 + `ariaLabel` / `title` |
 * | `RenderNavLink` 参数 | 同上 + `active`;`onNavigate` → `onClick` |
 * | Timeline `renderLink` | `href` `children` |
 *
 * `ariaLabel` 映射到 `RouterLinkProps["aria-label"]`;组件不传 `renderLink` 时用 `renderRouterLink` 渲染。
 * 链接行为字段(`prefetch` / `scroll` / `replace` / `target` / `rel`,见 `RouterLinkBehavior`)原样转交。
 */
export type LinkRenderArgs = RouterLinkRenderBehavior & {
  href: string;
  className?: string;
  children?: ReactNode;
  testId?: string;
  role?: string;
  ariaLabel?: string;
  title?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  /** 导航项是否为当前页;`renderRouterLink` 据此写 `aria-current="page"`。 */
  active?: boolean;
};

export interface NavigateOptions {
  replace?: boolean;
  scroll?: boolean;
}

/** 当前地址;`search` 带不带前导 `?` 都行。 */
export interface RouterLocation {
  pathname: string;
  search: string;
}

export interface EasyRouter {
  /** 宿主的链接组件(如包一层 Next Link);不给时渲染原生 `<a>`。 */
  Link?: ComponentType<RouterLinkHostProps>;
  /** 宿主的程序化跳转;不给时用 `window.location.assign / replace`(整页加载)。 */
  navigate?: (href: string, options?: NavigateOptions) => void;
  /**
   * 宿主的地址钩子(Next:`usePathname()` + `useSearchParams()`),按 React 钩子规则调用。
   * 给了它,地址栏状态服务端首屏正确,并随宿主每次跳转更新;应用生命周期内保持给或不给。
   */
  useLocation?: () => RouterLocation;
  /**
   * 浏览器地址(同源绝对 URL)→ 宿主路由口径的应用内地址(路径 + 查询串 + 锚点,与 `useLocation` / 链接 href 同一口径;
   * Next 适配器去掉 `basePath`)。未保存守卫确认离开后据此记导航意图,外壳才能与当前路径比较。
   * 不给时取 URL 的路径 + 查询串 + 锚点。
   */
  toAppPath?: (url: URL) => string;
  /** 回到上一页(错误页的「返回上一页」);不给时 `window.history.back()`。 */
  back?: () => void;
}

export interface EasyRouterProviderProps {
  router: EasyRouter;
  children: ReactNode;
}

const EasyRouterContext = createContext<EasyRouter | null>(null);

/** 内层按字段覆盖外层:没给的字段沿用外层。 */
function overlayRouter(outer: EasyRouter | null, own: EasyRouter): EasyRouter {
  const given = Object.fromEntries(Object.entries(own).filter(([, value]) => value !== undefined));
  return { ...outer, ...given };
}

/** 路由 Provider:可嵌套,内层按字段覆盖外层(只给 `Link` 时仍沿用外层 `navigate` / `useLocation`)。 */
export function EasyRouterProvider({ router, children }: EasyRouterProviderProps) {
  const outer = useContext(EasyRouterContext);
  const { Link, navigate, useLocation, toAppPath, back } = router;
  const value = useMemo<EasyRouter>(
    () => overlayRouter(outer, { Link, navigate, useLocation, toAppPath, back }),
    [Link, navigate, useLocation, toAppPath, back, outer],
  );
  return <EasyRouterContext.Provider value={value}>{children}</EasyRouterContext.Provider>;
}

function defaultNavigate(href: string, options?: NavigateOptions): void {
  if (options?.replace) window.location.replace(href);
  else window.location.assign(href);
}

/** `useEasyRouter` 的结果:`Link` / `navigate` / `back` 总有值,`useLocation` 只在宿主注入时存在。 */
export type ResolvedEasyRouter = Required<Pick<EasyRouter, "Link" | "navigate" | "toAppPath" | "back">> & Pick<EasyRouter, "useLocation">;

function browserBack(): void {
  window.history.back();
}

/** 缺省的 `toAppPath`:URL 的路径 + 查询串 + 锚点。 */
function browserPath(url: URL): string {
  return `${url.pathname}${url.search}${url.hash}`;
}

/** 当前路由:`Link` / `navigate` 总有值;未注入时为 `RouterLink`(原生 `<a>`)与 `window.location`。 */
export function useEasyRouter(): ResolvedEasyRouter {
  const provided = useContext(EasyRouterContext);
  return useMemo(
    () => ({
      Link: provided?.Link ?? RouterLink,
      navigate: provided?.navigate ?? defaultNavigate,
      useLocation: provided?.useLocation,
      toAppPath: provided?.toAppPath ?? browserPath,
      back: provided?.back ?? browserBack,
    }),
    [provided],
  );
}

/**
 * 原生 `<a>`:有宿主 `navigate`(只注入了跳转、没注入 Link)或要求 `replace` 时接管普通点击,
 * 其余交给浏览器 —— 右键「在新标签页打开」、复制链接始终可用。
 * `data-nav-*`(`RouterLink` 经 `pickLinkBehavior` 补齐)原样写到 DOM:点击被未保存守卫拦下后,确认离开的重新跳转照样带上它们。
 * 也是 Next 适配器整页加载链接的实现(`replace` 时 `location.replace`,与软导航一致)。
 * 是一个忠实的 `<a>`:除 `testId` / 行为字段 / `navigate` 外的属性(含宿主额外给的 aria-* / data-*)原样落到 DOM。
 */
export function NativeLink(props: RouterLinkHostProps & { navigate?: EasyRouter["navigate"] }) {
  // 去掉非 DOM 字段(testId / 行为字段 / 宿主跳转),其余原样落到 <a>:宿主额外给的 aria-* / data-* 一个不丢。
  const { testId, onClick, replace, scroll, prefetch: _prefetch, navigate, ...anchor } = props;
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (!isPlainNavClick(event, anchor.target)) return;
    if (!navigate && !replace) return;
    event.preventDefault();
    (navigate ?? defaultNavigate)(anchor.href, { replace, scroll });
  };
  return <a {...anchor} data-test-id={testId} onClick={handleClick} />;
}

/**
 * 链接:有宿主 `Link` 时渲染它(属性原样转交),否则渲染原生 `<a>`。
 * 直接写 `<RouterLink replace>` 的也经 `pickLinkBehavior` 补上 `data-nav-*`,宿主 Link 展开属性即带到 DOM。
 */
export function RouterLink(props: RouterLinkProps) {
  const provided = useContext(EasyRouterContext);
  const Link = provided?.Link;
  const linkProps = { ...props, ...pickLinkBehavior(props) };
  if (Link) return <Link {...linkProps} />;
  return <NativeLink {...linkProps} navigate={provided?.navigate} />;
}

/**
 * 组件缺省链接:`LinkRenderArgs` → `RouterLink`(EasyRouterProvider 的 Link,没挂时原生 `<a>`)。
 * `dataPart` 写到链接的 `data-part` 上。
 */
export function renderRouterLink(args: LinkRenderArgs, dataPart?: string): ReactNode {
  const { href, className, children, testId, role, ariaLabel, title, onClick, active } = args;
  return (
    <RouterLink
      {...pickLinkBehavior(args)}
      href={href}
      className={className}
      testId={testId}
      role={role}
      aria-label={ariaLabel}
      title={title}
      onClick={onClick}
      data-part={dataPart}
      aria-current={active ? "page" : undefined}
    >
      {children}
    </RouterLink>
  );
}

/* ---------- 地址栏读写(useUrlState / useTableQueryWith 的缺省 history) ---------- */

/** 与 `HistoryAdapter` / `TableHistory` 结构相同,可直接传给它们。 */
export interface RouterHistory {
  pathname: string;
  search: string;
  replace: (href: string) => void;
}

const serverEmpty = () => "";

/** 没有宿主 `useLocation` 时:订阅 `window.location`(popstate + 被包过的 pushState / replaceState)。 */
function useBrowserLocation(): RouterLocation {
  const pathname = useSyncExternalStore(subscribeBrowserLocation, readBrowserPathname, serverEmpty);
  const search = useSyncExternalStore(subscribeBrowserLocation, readBrowserSearch, serverEmpty);
  return { pathname, search };
}

/**
 * 当前地址 + 「替换且不滚动」的写入。
 *
 * 读:宿主 `useLocation` 优先(服务端首屏正确、跟随宿主每次跳转);否则读 `window.location`,
 * 服务端首屏没有地址 —— 需要服务端首屏就对的宿主,给 Provider 传 `useLocation`,或给钩子传显式 adapter。
 * 写:有宿主 `navigate` 时用它(`replace: true, scroll: false`),否则 `history.replaceState`(不整页加载)。
 */
export function useRouterHistory(): RouterHistory {
  const provided = useContext(EasyRouterContext);
  // 选中的钩子在同一棵树里不变(Provider 约定 useLocation 保持给或不给),调用顺序稳定。
  const useLocation = provided?.useLocation ?? useBrowserLocation;
  const { pathname, search } = useLocation();
  const navigate = provided?.navigate;
  return useMemo<RouterHistory>(() => {
    const replace = (href: string) => {
      if (navigate) {
        navigate(href, { replace: true, scroll: false });
        return;
      }
      window.history.replaceState(window.history.state, "", href);
      // 自己的写入同步重读,受控控件同一帧就对上地址栏(包过的 replaceState 另有一次微任务通知,无害)。
      notifyLocation();
    };
    return { pathname, search, replace };
  }, [pathname, search, navigate]);
}
