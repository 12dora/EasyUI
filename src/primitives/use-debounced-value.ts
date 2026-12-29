"use client";

import { useEffect, useState } from "react";

import { SEARCH_INPUT_DEBOUNCE_MS } from "./search-debounce";

/**
 * 去抖后的值:`value` 停止变化 `delayMs`(缺省 `SEARCH_INPUT_DEBOUNCE_MS` = 300)后才更新;首次渲染即为当前值。
 *
 * - 期间再变,重新计时(只交出最后一次);变回已生效的值时撤掉待生效的更新;
 * - `delayMs <= 0` → 与 `value` 同步(同一渲染,不经定时器);
 * - 比较用 `Object.is`:对象 / 数组每次渲染新建会一直重新计时,传原始值或 memo 过的引用。
 *
 * 用途:候选人搜索、联想、按关键字取数(把去抖后的值放进查询 key)。输入框本身要去抖时直接用 `SearchInput`(它自带去抖与回车 / 清除即时生效)。
 */
export function useDebouncedValue<T>(value: T, delayMs: number = SEARCH_INPUT_DEBOUNCE_MS): T {
  const [settled, setSettled] = useState(value);
  const immediate = delayMs <= 0;
  // 同步模式下跟着输入记下生效值(渲染期调整):之后 delay 改成 > 0 时从当前值起算,不回退到旧值。
  if (immediate && !Object.is(settled, value)) setSettled(() => value);
  useEffect(() => {
    if (immediate || Object.is(settled, value)) return undefined;
    const timer = window.setTimeout(() => setSettled(() => value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs, immediate, settled]);
  return immediate ? value : settled;
}
