"use client";

/**
 * EasyUI 路由层的 Next(App Router)适配:把 `next/link` / `next/navigation` 接成 `EasyRouter`。
 * 库内链接、地址栏状态(`useUrlState` / `useTableQueryWith` 省略 history)、程序化跳转都走它。
 *
 * 只在 `@easy-enterprise/ui/next` 入口出现;根入口与其它入口一律不牵连 `next`(体积门禁有禁用规则)。
 *
 * `useLocation` 读 `useSearchParams`:只有用到地址栏状态的页面才会调用它。那些页面应在 `force-dynamic`
 * 段下(服务端拿到真实查询串);静态页若要用,需包一层 Suspense。
 */

import NextLink from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, type ComponentType } from "react";

import { NativeLink, pickLinkBehavior, type EasyRouter, type NavigateOptions, type RouterLinkHostProps, type RouterLocation } from "../router/router";

/** 判断 `from → to` 这次跳转是否必须整页加载(如目标页 CSP 与当前页不同)。`from` 为当前路径,`to` 为目标 href。 */
export type NextFullLoadRule = (from: string, to: string) => boolean;

export interface NextEasyRouterOptions {
  /**
   * 链接没传 `prefetch` 时的缺省值。省略 = Next Link 自己的缺省(视口内预取);
   * 库内链接多为表格行 / 卡片按钮、不想逐行预取时传 `false`。链接显式传的值始终优先。
   */
  prefetch?: boolean;
  /**
   * 整页加载规则:命中时链接落成原生 `<a>`、`navigate` 改用 `window.location.assign / replace`。
   * 应为稳定引用(模块级函数),否则每次渲染都会换一个 Link 组件。
   */
  fullLoad?: NextFullLoadRule;
  /**
   * 只改查询串 / hash 的程序化跳转(`navigate`,含 `useRouterHistory`、`useUrlState`、表格查询写回)不走 App Router 导航,
   * 改用 `window.history.replaceState / pushState`:Next(≥ 14.1)把原生 History 接进路由,`useSearchParams` / `usePathname`
   * 当帧更新,不向服务端重取页面(force-dynamic 段的 RSC 往返正是页签 / 筛选切换的主要延迟)。
   * 浅跳转不滚动(忽略 `scroll`)。只在没有 Server Component 读 `searchParams` 的应用里开启 —— 否则这些服务端内容不会随之刷新。
   * 是否同一页面在 `navigate` 时按浏览器地址判断(以 `/` 开头的应用内地址先补上 `basePath`;路径末尾斜杠不计)。
   * 地址完全不变、换页面、跨源、命中 `fullLoad` 的跳转,首次挂载副作用里的跳转(App Router 尚未接管 History),
   * 以及 `<Link>` 点击,仍走 Next 路由。
   */
  shallowQuery?: boolean;
  /**
   * 与 `next.config` 的 `basePath` 相同(如 `/portal`;缺省无前缀)。用于浅跳转判断应用内地址是否同一页面、
   * `navigate` 交给 `fullLoad` 的当前路径(去掉 basePath,与链接读的 `usePathname()` 同一口径),
   * 整页加载(原生 `<a>`、`location.assign / replace`)的应用内目标补上前缀;`navigate` 收到同源绝对地址
   * (浏览器地址,如未保存守卫确认离开后交来的)时按路径段去掉前缀,只用于整页规则判断,跳转仍用原地址;
   * 以及 `toAppPath`(浏览器地址换回应用内地址,导航意图用)。
   * 配了 basePath 却不传时,浅跳转一律退回 Next 路由(结果正确,只是不浅);整页加载会落到不带前缀的地址。
   */
  basePath?: string;
}

/** 适配器 Link → 它的整页加载规则(`NextNavLink` 据此不给整页加载的目标做 RSC 预取)。 */
const FULL_LOAD_RULES = new WeakMap<object, NextFullLoadRule>();

/** 路由 Link 上登记的整页加载规则;不是本适配器建的 Link、或没给 `fullLoad` 时为 `undefined`。 */
export function nextFullLoadRuleOf(link: unknown): NextFullLoadRule | undefined {
  return typeof link === "function" ? FULL_LOAD_RULES.get(link) : undefined;
}

/**
 * 整页加载的目标:以 `/` 开头的应用内地址补上 `basePath`(Next 的 Link / 路由会自己补,原生 `<a>` 与 `location` 不会)。
 * 纯字符串处理,服务端渲染同样可用;其它地址(相对、带源、`//` 开头)原样。
 */
function withBasePath(href: string, basePath: string): string {
  if (!basePath || !href.startsWith("/") || href.startsWith("//")) return href;
  return href === "/" ? basePath : `${basePath}${href}`;
}

function createNextLink(prefetchDefault: boolean | undefined, fullLoad: NextFullLoadRule | undefined, basePath = ""): ComponentType<RouterLinkHostProps> {
  /**
   * 宿主 Link:`testId` → `data-test-id`;行为字段只转交给了值的(省略即 Next 缺省),连同 `data-nav-*`(`pickLinkBehavior`);
   * 其余属性(aria-* / data-*)原样透传。命中整页加载规则时落成库的原生链接(地址补上 `basePath`):`replace` 照样 `location.replace`。
   */
  function NextEasyLink({ testId, replace, scroll, prefetch, ...anchor }: RouterLinkHostProps) {
    // 不在 App Router 里(单元测试、Pages Router)时没有路径上下文。
    const pathname: string | null = usePathname();
    if (fullLoad?.(pathname ?? "", anchor.href)) {
      return <NativeLink {...anchor} href={withBasePath(anchor.href, basePath)} replace={replace} scroll={scroll} testId={testId} />;
    }
    const behavior = pickLinkBehavior({ replace, scroll, prefetch: prefetch ?? prefetchDefault });
    return <NextLink {...anchor} {...behavior} data-test-id={testId} />;
  }
  if (fullLoad) FULL_LOAD_RULES.set(NextEasyLink, fullLoad);
  return NextEasyLink;
}

/** 树上没挂路由 Provider(或只注入了 `navigate`)时 `NextNavLink` 用的适配器 Link:没有整页规则,预取走 Next 缺省。 */
export const NextDefaultLink = createNextLink(undefined, undefined);

function useNextLocation(): RouterLocation {
  const pathname: string | null = usePathname();
  // 依赖查询串而不是 searchParams 对象:后者每次渲染都是新引用。
  return { pathname: pathname ?? "", search: useSearchParams().toString() };
}

/** 路径比较口径:去掉末尾斜杠(Next 缺省不带),根路径记为 `/`。 */
function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, "") || "/";
}

/** 解析目标:以 `/` 开头的应用内地址先补上 `basePath`(与 Next 路由的解析一致),其余按当前地址解析。 */
function resolveTarget(href: string, basePath: string): URL | null {
  const appRelative = href.startsWith("/") && !href.startsWith("//");
  try {
    return new URL(appRelative ? `${basePath}${href}` : href, window.location.href);
  } catch {
    return null;
  }
}

/**
 * 浅跳转目标:与当前地址同源、同一页面(路径按 `normalizePath` 比较)、查询串或 hash 确有变化时返回要写入的地址,否则 null
 * (完全相同的地址交给 Next:不多压一条历史,保留它对同址导航的刷新语义)。路径沿用当前地址的写法(`/portal` 不变成 `/portal/`)。
 */
function shallowTarget(href: string, basePath: string): string | null {
  const target = resolveTarget(href, basePath);
  const current = window.location;
  if (!target || target.origin !== current.origin || normalizePath(target.pathname) !== normalizePath(current.pathname)) return null;
  if (target.search === current.search && target.hash === current.hash) return null;
  return `${current.pathname}${target.search}${target.hash}`;
}

/** 去掉 `basePath` 前缀(按路径段:`/portal`、`/portal/…`;`/portal-x` 不算);不在 basePath 之下时 null。 */
function stripBasePath(pathname: string, basePath: string): string | null {
  if (!basePath) return pathname;
  if (pathname === basePath) return "/";
  return pathname.startsWith(`${basePath}/`) ? pathname.slice(basePath.length) : null;
}

/**
 * 当前路径,口径同 `usePathname()`:浏览器地址去掉 `basePath` 前缀(语言段保留)。
 * 在 `navigate` 调用的那一刻读地址栏,不读渲染期的 `usePathname()` —— 刚浅跳转过的地址可能还没重渲染进来。
 */
function currentAppPath(basePath: string): string {
  const pathname = window.location.pathname;
  return stripBasePath(pathname, basePath) ?? pathname;
}

const ABSOLUTE_URL = /^[a-z][a-z\d+.-]*:/i;

/**
 * 只供判断用的应用内地址(整页规则的 `to`):以协议开头的同源绝对地址是浏览器地址(未保存守卫确认离开后交来的就是它),
 * 去掉源、按路径段去掉 `basePath`;同源却不在 `basePath` 之下(本应用之外)时 null。其余(应用内地址、相对、跨源)原样。
 * 结果绝不用来拼跳转地址:`/portal//x` 去掉前缀后是 `//x`(协议相对,会被当成别的站点)。
 */
function appHrefForRules(href: string, basePath: string): string | null {
  if (!ABSOLUTE_URL.test(href)) return href;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (url.origin !== window.location.origin) return href;
  const path = stripBasePath(url.pathname, basePath);
  return path === null ? null : `${path}${url.search}${url.hash}`;
}

/** 浏览器地址 → 应用内地址(`EasyRouter.toAppPath`):去掉 `basePath`(不在其下时原样),加上查询串与锚点。 */
function appPathOf(url: URL, basePath: string): string {
  return `${stripBasePath(url.pathname, basePath) ?? url.pathname}${url.search}${url.hash}`;
}

/**
 * 这次跳转要不要整页加载;要时给出整页打开的地址,否则 null(经 Next 路由 / 浅跳转,目标原样)。
 * 同源绝对地址一律原样打开;应用内地址补上 `basePath`。
 */
function documentTarget(href: string, basePath: string, fullLoad: NextFullLoadRule | undefined): string | null {
  const app = appHrefForRules(href, basePath);
  if (app === null) return href;
  if (!fullLoad?.(currentAppPath(basePath), app)) return null;
  return app === href ? withBasePath(href, basePath) : href;
}

/** 整页加载:`replace` 时不加历史记录。 */
function loadDocument(url: string, replace: boolean | undefined): void {
  if (replace) window.location.replace(url);
  else window.location.assign(url);
}

/** 原生 History 浅跳转;返回是否已处理。 */
function navigateShallow(href: string, replace: boolean | undefined, basePath: string): boolean {
  const target = shallowTarget(href, basePath);
  if (target === null) return false;
  if (replace) window.history.replaceState(null, "", target);
  else window.history.pushState(null, "", target);
  return true;
}

/**
 * 浅跳转的前提:App Router 已经在自己的(更外层的)副作用里接管了 History API。
 * 首次提交的副作用由内向外执行,子组件挂载时写地址会早于接管 —— 那时原生写入既不更新 Next 的钩子,
 * 还会用 null 盖掉该条历史记录里的路由状态。这一批副作用(同步)跑完后的微任务里才放行。
 */
function useHistoryReady() {
  const ready = useRef(false);
  useEffect(() => {
    queueMicrotask(() => {
      ready.current = true;
    });
  }, []);
  return ready;
}

/** Next 路由 → `EasyRouter`;交给 `EasyUIProvider router` 或 `EasyRouterProvider`(`NextEasyUIProvider` 已代劳)。 */
export function useNextEasyRouter(options: NextEasyRouterOptions = {}): EasyRouter {
  const { prefetch, fullLoad, shallowQuery = false, basePath = "" } = options;
  const router = useRouter();
  const ready = useHistoryReady();
  const navigate = useCallback(
    (href: string, navigateOptions?: NavigateOptions) => {
      const replace = navigateOptions?.replace;
      const documentUrl = documentTarget(href, basePath, fullLoad);
      if (documentUrl !== null) {
        loadDocument(documentUrl, replace);
        return;
      }
      // 目标原样交出(浅跳转按浏览器地址判断同一页面;绝对地址 Next 自己解析,不会再补 basePath)。
      if (shallowQuery && ready.current && navigateShallow(href, replace, basePath)) return;
      const scroll = navigateOptions?.scroll;
      if (replace) router.replace(href, { scroll });
      else router.push(href, { scroll });
    },
    [router, fullLoad, shallowQuery, basePath, ready],
  );
  const Link = useMemo(() => createNextLink(prefetch, fullLoad, basePath), [prefetch, fullLoad, basePath]);
  const toAppPath = useCallback((url: URL) => appPathOf(url, basePath), [basePath]);
  const back = useCallback(() => router.back(), [router]);
  return useMemo(() => ({ Link, navigate, useLocation: useNextLocation, toAppPath, back }), [Link, navigate, toAppPath, back]);
}
