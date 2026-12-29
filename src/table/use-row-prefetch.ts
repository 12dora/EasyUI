"use client";

/**
 * 表格行「悬停意图」预取:点开详情(侧滑 / 页面)要用的数据,在指针 / 焦点停留一会儿就先取,点开时缓存多半已就绪。
 * 与 `DataTable` / `ClientTable` 的 `onRow` 配合使用(与 `rowHref` / `onRowActivate` 的行激活属性自动合并)。
 *
 * - 指针 / 焦点在同一行上停留满 `ROW_PREFETCH_DWELL_MS` 才预取;离开(mouseleave / blur)或进入别的行即取消:
 *   鼠标快速划过、键盘 Tab 穿过整张表不会对每一行各发一次请求;
 * - 同一时间只有一个待定计时器(整张表共用),卸载或 `prefetch` 变化时清掉;
 * - 返回的 `onRow` 引用只随 `prefetch` 变化:表格不会因此整表重新协调(`prefetch` 请用 `useCallback` 或模块级函数);
 * - 新鲜期由宿主的查询层自己决定(预取只负责「先有内容」,点开时过期照常重取)。
 */
import { useCallback, useEffect, useMemo, useRef, type HTMLAttributes } from "react";

/** 停留多久算「想看这一行」(毫秒)。 */
export const ROW_PREFETCH_DWELL_MS = 150;

/** 不给 `prefetch` 时返回 `undefined`(可直接作 `onRow`,什么都不加)。 */
export function useRowPrefetch<T>(prefetch: ((row: T) => void) | undefined): ((row: T) => HTMLAttributes<HTMLElement>) | undefined {
  const timer = useRef<number | null>(null);
  const cancel = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);
  // prefetch 变化(含变为 undefined)时清掉待定计时器: 旧计时器闭包里是旧 prefetch, 且 onRow 已换掉、离开事件不再会取消它。
  useEffect(() => cancel, [prefetch, cancel]);
  return useMemo(() => {
    if (!prefetch) return undefined;
    const arm = (row: T) => {
      cancel();
      timer.current = window.setTimeout(() => {
        timer.current = null;
        prefetch(row);
      }, ROW_PREFETCH_DWELL_MS);
    };
    return (row: T) => ({ onMouseEnter: () => arm(row), onMouseLeave: cancel, onFocus: () => arm(row), onBlur: cancel });
  }, [prefetch, cancel]);
}
