"use client";

/**
 * 全应用的列宽预算默认值:外壳上挂一次 `TableWidthBudgetProvider`, 下面所有 `DataTable` /
 * `ClientTable` / `DataTableShell` 都按它来(比如统一 `onOverflow` 上报, 或整站 `false` 关掉)。
 * 表格自己的 `widthBudget` 属性优先(见 `resolveWidthBudget`)。
 */
import { createContext, useContext, type ReactNode } from "react";

import type { WidthBudget } from "./width-budget";

/** 没挂 Provider:开发期提示, 不上报。 */
const TableWidthBudgetContext = createContext<WidthBudget | false>({});

export interface TableWidthBudgetProviderProps {
  /** 默认配置;`false` 关掉整片区域的列宽预算(单个表格仍可用属性重新打开)。 */
  value: WidthBudget | false;
  children: ReactNode;
}

export function TableWidthBudgetProvider({ value, children }: TableWidthBudgetProviderProps) {
  return <TableWidthBudgetContext.Provider value={value}>{children}</TableWidthBudgetContext.Provider>;
}

/** 当前区域的列宽预算默认值(没挂 Provider 时是 `{}`)。 */
export function useTableWidthBudget(): WidthBudget | false {
  return useContext(TableWidthBudgetContext);
}
