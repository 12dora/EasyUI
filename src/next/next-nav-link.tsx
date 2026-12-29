"use client";

/**
 * 导航链接(侧栏 / 抽屉 / 底栏 / 宿主自建导航)的 Next 实现:路由适配器的 Link + 意图通道。
 *
 * - 链接本体就是 `useEasyRouter().Link`(`NextEasyUIProvider` / `useNextEasyRouter` 建的适配器 Link),与库内
 *   其它链接、`NavIntentLink` 同一套规则:命中 `fullLoad` 的目标落成原生 `<a>`、浏览器整页加载,其余走 `next/link`。
 *   树上没挂路由 Provider 时用不带整页规则的适配器 Link(`NextDefaultLink`)。宿主不需要为整页加载的路由另备链接。
 * - 适配器 Link 收到 `prefetch={false}`:一屏几十个入口不在首屏同时打出 RSC 请求;指针移入 / 键盘聚焦时才预取,
 *   真要点的那一个在点下去之前就开始加载了。外层 `NavIntentProvider` 给了 `onPrefetch` 时交给它
 *   (宿主预热数据 / `PrefetchKind.FULL`),否则 `router.prefetch(href)`(整页加载的目标不预取);同一次接触只预取一次。
 * - 点击:先调 `onNavigate(event)`(外壳的副作用;宿主拦截写在这里,先 `preventDefault()`),
 *   再按普通左键点击经 `NavIntentProvider onIntent` 记意图(已被拦下的点击不记;同一次点击外壳也记过时不重复)。
 *   两者都先于链接自己的导航处理。单独使用(不经外壳 `renderLink`)也一样预取、记意图。
 * - 下载链接(`download`)是原生 `<a download>`:浏览器下载、当前页不导航,不预取、不记意图。
 */

import { useRouter, usePathname } from "next/navigation";
import type { MouseEvent, ReactElement, ReactNode } from "react";

import { pickLinkBehavior, RouterLink, useEasyRouter, type RouterLinkBehavior } from "../router/router";
import { navIntentTarget, useNavIntentChannel } from "../shell/nav-intent-context";
import type { RenderNavLink } from "../shell/nav-model";
import { NextDefaultLink, nextFullLoadRuleOf } from "./next-router";

export interface NextNavLinkProps extends RouterLinkBehavior {
  href: string;
  className?: string;
  testId?: string;
  /** 下载链接(原生 `<a download>`:浏览器下载,当前页不导航;不预取、不记意图)。 */
  download?: boolean | string;
  /** 当前页:写 `aria-current="page"`。 */
  active?: boolean;
  children: ReactNode;
  /**
   * 点击处理(外壳交来的关抽屉等副作用,或宿主的拦截);每次点击都调,先于意图判断与链接自己的导航。
   * 拦截时先 `event.preventDefault()`:这次点击不记意图,链接也不导航(整页加载的链接同样拦得住)。
   */
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
  /**
   * 缺省 `true`:移入 / 聚焦时预取,链接本身不预取。
   * `false`:不做意图预取,`prefetch` 属性交给路由 Link(省略即适配器缺省:`useNextEasyRouter({ prefetch })`,
   * 再省略就是 Next 缺省 —— 进入视口预取)。
   */
  intentPrefetch?: boolean;
}

/** 当前路由适配器的 Link;没挂 Provider(`useEasyRouter` 退回原生 `RouterLink`)时用 `NextDefaultLink`。 */
function useAdapterLink() {
  const { Link } = useEasyRouter();
  return Link === RouterLink ? NextDefaultLink : Link;
}

type DownloadLinkProps = Pick<NextNavLinkProps, "href" | "className" | "testId" | "active" | "children" | "onNavigate" | "target" | "rel"> & {
  download: true | string;
};

/** 下载链接:原生 `<a download>`,点击只调 `onNavigate`(外壳副作用),不记意图。 */
function DownloadLink({ href, className, testId, active, children, onNavigate, target, rel, download }: DownloadLinkProps): ReactElement {
  return (
    <a href={href} download={download} target={target} rel={rel} aria-current={active ? "page" : undefined} className={className} data-test-id={testId} onClick={onNavigate}>
      {children}
    </a>
  );
}

/** 意图通道;整页加载的目标拿不到 RSC 软导航,预取它白打请求,所以不给 `router.prefetch` 兜底。 */
function useNavIntent(Link: unknown, href: string, target: string | undefined) {
  const router = useRouter();
  const pathname: string | null = usePathname();
  const fullLoad = nextFullLoadRuleOf(Link)?.(pathname ?? "", href) ?? false;
  const fallbackPrefetch = fullLoad ? undefined : (to: string) => router.prefetch(to);
  return navIntentTarget(useNavIntentChannel(), href, target, fallbackPrefetch);
}

export function NextNavLink(props: NextNavLinkProps): ReactElement {
  const { href, className, testId, active, children, onNavigate, intentPrefetch = true, prefetch: linkPrefetch, download, ...behavior } = props;
  const Link = useAdapterLink();
  const intent = useNavIntent(Link, href, behavior.target);
  if (download !== undefined && download !== false) return <DownloadLink {...props} download={download} />;
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onNavigate?.(event);
    intent.onLinkClick(event);
  };
  const prefetch = intentPrefetch ? { ...intent.prefetchHandlers, prefetch: false } : { prefetch: linkPrefetch };
  return (
    <Link {...pickLinkBehavior(behavior)} {...prefetch} href={href} aria-current={active ? "page" : undefined} className={className} testId={testId} onClick={handleClick}>
      {children}
    </Link>
  );
}

/**
 * 外壳 `renderLink` 用的 Next 渲染函数(模块级常量,引用永远不变):`NavModel` 链接 → `NextNavLink`。
 * 链接行为字段(`scroll` / `replace` / `target` / `rel`)原样转交;`prefetch` 由意图预取接管;
 * 整页加载规则跟路由适配器(`NextEasyUIProvider fullLoad`)走,与 `NavIntentLink` 一致。
 * 导航意图 / 预取钩子挂 `NavIntentProvider`;未保存提示由 `UnsavedChangesProvider`(`linkGuard`)统一拦截,不用包链接。
 */
export const renderNextNavLink: RenderNavLink = (args) => <NextNavLink {...args} />;
