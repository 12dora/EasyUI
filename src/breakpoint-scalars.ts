/**
 * 断点表(`breakpoints.ts`)的标量部分:根字号换算、媒体查询拼串,以及小入口单独要用的几个阈值。
 * 拆出来是为了体积:`breakpoints.ts` 在模块加载时就算 antd 屏幕 token 等整张表,只要一两个数的组件
 * (折叠步骤)从这里取,不把整张表打进入口。`BREAKPOINTS_REM` 引用这里的常量,数值仍只有一处。
 *
 * 纯数据、零依赖,不带 "use client",可从任何入口 / 服务端读取。
 */

/** 缺省根字号(px):浏览器默认值。只有需要 px 的场合(antd 屏幕 token、Playwright 视口)才用它换算。 */
export const DEFAULT_ROOT_FONT_PX = 16;

/** 视口 `sm`(Tailwind `sm:`,40rem):折叠步骤窄于它按手机 / 钉钉取档。= `BREAKPOINTS_REM.viewport.sm`。 */
export const VIEWPORT_SM_REM = 40;

/** 折叠步骤的宽窄分界:容器内容宽 ≤ 它可见 5 步,更宽 7 步。= `BREAKPOINTS_REM.stepsFoldWide`。 */
export const STEPS_FOLD_WIDE_REM = 30;

/** 当前根字号(px);服务端 / 读不到 / 解析失败时按 16。rem 断点换算成 px 比较时读它,跟上用户改的浏览器字号。 */
export function readRootFontPx(): number {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") return DEFAULT_ROOT_FONT_PX;
  const size = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(size) && size > 0 ? size : DEFAULT_ROOT_FONT_PX;
}

/** `(min-width: Nrem)`:视口 ≥ N。 */
export function minWidthQuery(rem: number): string {
  return `(min-width: ${rem}rem)`;
}

/**
 * `not all and (min-width: Nrem)`:视口 < N,是 `minWidthQuery(N)` 的精确补集(没有小数像素缝)。
 * 用 Level 3 语法而不是 `(width < N)`,JS 与 CSS 共用同一条各引擎都能解析的查询串。
 */
export function belowWidthQuery(rem: number): string {
  return `not all and ${minWidthQuery(rem)}`;
}

/** rem → px(按给定根字号,缺省 16);只用于必须给 px 的外部接口。 */
export function remToPx(rem: number, rootFontPx: number = DEFAULT_ROOT_FONT_PX): number {
  return rem * rootFontPx;
}
