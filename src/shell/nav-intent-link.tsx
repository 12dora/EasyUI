"use client";

import type { MouseEvent } from "react";

import { RouterLink, pickLinkBehavior, type LinkRenderArgs } from "../router/router";
import { navIntentTarget, useNavIntentChannel } from "./nav-intent-context";

export interface NavIntentLinkProps extends LinkRenderArgs {
  /** 写到链接的 `data-part` 上。 */
  dataPart?: string;
}

/**
 * 路由无关的导航链接:`RouterLink`(EasyRouterProvider 的 Link,没挂时原生 `<a>`)+ 意图通道。
 * 指针移入 / 聚焦经 `NavIntentProvider onPrefetch` 预取;点击先调 `onClick`(外壳的 `onNavigate`,宿主拦截写在这里),
 * 再按 `isPlainNavClick` 记意图 —— 被拦下(已 `preventDefault()`)的点击不记。
 * 外壳与底栏缺省就用它;宿主换路由时把 `EasyRouterProvider` 的 Link 换掉即可,不必自写 `renderLink`。
 */
export function NavIntentLink({ onClick, dataPart, ...args }: NavIntentLinkProps) {
  const { href, className, children, testId, role, ariaLabel, title, active } = args;
  const intent = navIntentTarget(useNavIntentChannel(), href, args.target);
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    intent.onLinkClick(event);
  };
  return (
    <RouterLink
      {...pickLinkBehavior(args)}
      {...intent.prefetchHandlers}
      href={href}
      className={className}
      testId={testId}
      role={role}
      aria-label={ariaLabel}
      title={title}
      onClick={handleClick}
      data-part={dataPart}
      aria-current={active ? "page" : undefined}
    >
      {children}
    </RouterLink>
  );
}
