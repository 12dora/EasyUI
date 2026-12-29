/**
 * useStickyStuck 的内部算式(不从公开子路径导出,只供 hook 与测试用)。
 */

/** 静止态的容差(px):吸顶线上方 1px 才算贴住,0.5px 以内的舍入误差不算。 */
const STUCK_TOLERANCE_PX = 0.5;

/** root 顶边的 rootMargin:收进上内边距,再放回容差(没有内边距时为正值,向外扩 0.5px)。 */
export function stickyRootMargin(inset: number): string {
  return `${STUCK_TOLERANCE_PX - inset}px 0px 0px 0px`;
}
