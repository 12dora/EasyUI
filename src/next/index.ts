/**
 * Next(App Router)适配入口 — `next >= 16` 为可选 peer,只有这个入口 import `next/*`。
 *
 *   import { NextEasyUIProvider } from "@easy-enterprise/ui/next";
 *
 * 本目录只按相对路径引用库内模块(不经 `../index`),根入口与其它入口也绝不引用本目录。
 */

export { NextEasyUIProvider, type NextEasyUIProviderProps } from "./next-provider";
export { useNextEasyRouter, type NextEasyRouterOptions, type NextFullLoadRule } from "./next-router";
export { useNextErrorRetry } from "./next-error-retry";
export { NextNavLink, renderNextNavLink, type NextNavLinkProps } from "./next-nav-link";
export { isPlainNavClick, type NavClickEvent } from "../router/plain-nav-click";
