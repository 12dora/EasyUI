/**
 * EasyUI 路由层 — 宿主注入链接组件与跳转,库内从不 import 路由。
 *
 *   import { EasyRouterProvider, RouterLink, useEasyRouter } from "@easy-enterprise/ui/router";
 *
 * 适配写法见 `router.tsx` 顶部注释;不挂 Provider 时退回原生 `<a>` 与 `window.location`。
 */

export {
  EasyRouterProvider,
  RouterLink,
  useEasyRouter,
  useRouterHistory,
  type EasyRouter,
  type EasyRouterProviderProps,
  type NavigateOptions,
  type RouterHistory,
  type RouterLocation,
  type RouterLinkProps,
  type ResolvedEasyRouter,
  renderRouterLink,
  type LinkRenderArgs,
  type RouterLinkBehavior,
  type RouterLinkHostProps,
  type RouterLinkRenderBehavior,
} from "./router";
export { isPlainNavClick, type NavClickEvent } from "./plain-nav-click";
