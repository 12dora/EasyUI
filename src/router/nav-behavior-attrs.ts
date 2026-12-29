/**
 * 链接的 `replace` / `scroll` 写到 DOM 上(`data-nav-replace` / `data-nav-scroll="false"`),
 * 让与路由框架无关的代码(未保存守卫的站内链接拦截)从被点的 `<a>` 读回来。
 *
 * 为什么需要:这两个是 React 属性,不是 HTML 属性。守卫在捕获阶段 `preventDefault()` 之后,
 * 链接自己的跳转不再执行,确认离开后的重新跳转只有 DOM 可读 —— 没有这道标记,
 * `replace` 的链接会多出一条历史记录,`scroll={false}` 的链接会滚回顶部。
 *
 * 只有给了值才写(`replace` 为真 / `scroll` 为 `false`):省略即宿主路由缺省,读回来也是省略。
 */

import type { NavigateOptions } from "./router";

export interface NavBehaviorAttrs {
  "data-nav-replace"?: "";
  "data-nav-scroll"?: "false";
}

/** 库内渲染的 `<a>`(原生链接、Next 适配器 Link)展开到元素上的标记。 */
export function navBehaviorAttrs({ replace, scroll }: NavigateOptions): NavBehaviorAttrs {
  const attrs: NavBehaviorAttrs = {};
  if (replace) attrs["data-nav-replace"] = "";
  if (scroll === false) attrs["data-nav-scroll"] = "false";
  return attrs;
}

/** 从被点的 `<a>` 读回跳转选项;一个标记都没有时 `undefined`(重新跳转按宿主缺省 push)。 */
export function navOptionsOf(anchor: Element): NavigateOptions | undefined {
  const options: NavigateOptions = {};
  if (anchor.hasAttribute("data-nav-replace")) options.replace = true;
  if (anchor.getAttribute("data-nav-scroll") === "false") options.scroll = false;
  return options.replace || options.scroll === false ? options : undefined;
}

