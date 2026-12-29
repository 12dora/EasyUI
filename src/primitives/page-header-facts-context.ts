"use client";

import { createContext, useContext } from "react";

/**
 * 「当前在页头关键事实行(`PageHeader facts`)里」。`PageHeader` 在 `facts` 外包一层 Provider,
 * `DescriptionList` 读它决定缺省:未写的 `layout` 缺省 `inline`、`size` 缺省 `sm`,名与值同用 13px 常规字重。
 * 页头之外缺省 `false`,`DescriptionList` 一切照旧。内部使用,不进公共出口。
 * 只管事实行本身:浮层(`LayerBoundary`)与每项的值(`dd` 内可嵌套别的列表 / 浮层)里用 `value={false}` 复位,避免缺省泄漏到事实行之外。
 */
const PageHeaderFactsContext = createContext(false);

export const PageHeaderFactsProvider = PageHeaderFactsContext.Provider;

export function useInPageHeaderFacts(): boolean {
  return useContext(PageHeaderFactsContext);
}
