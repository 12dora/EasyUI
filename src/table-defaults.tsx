"use client";

/**
 * 表格缺省 —— 宿主级的列表观感默认值:长文本截几行、空单元格占位、卡片是否隐藏空字段。
 *
 * 放在主包(不依赖 antd),`EasyUIProvider` 才能直接挂它;表格入口另行再导出。
 * 没挂 Provider 时等于库内缺省(1 行 / 「—」/ 隐藏),行为不变。
 * 优先级:单列 / 单表显式参数 > 最近一层 Provider > 外层 Provider > 库内缺省。
 * 嵌套时逐键合并:内层没给的键沿用外层。
 */

import { createContext, useContext, useMemo, type ReactNode } from "react";

export interface TableDefaults {
  /** `withEllipsis` 未传 `lines` 时最多几行,缺省 1。 */
  ellipsisLines?: 1 | 2;
  /** 列预设(日期 / 金额 / 数量 / 状态 / 人员)的空值占位,缺省「—」;列上的 `fallback` 优先。 */
  emptyPlaceholder?: ReactNode;
  /** `DataTable` / `ClientTable` / `TableCards` 卡片是否隐藏空字段,缺省 `true`;表格属性优先。 */
  hideEmptyFields?: boolean;
}

/** 库内缺省。 */
export const DEFAULT_TABLE_DEFAULTS = { ellipsisLines: 1, emptyPlaceholder: "—", hideEmptyFields: true } as const;

const TableDefaultsContext = createContext<TableDefaults>({});

export interface TableDefaultsProviderProps extends TableDefaults {
  children: ReactNode;
}

export function TableDefaultsProvider({ ellipsisLines, emptyPlaceholder, hideEmptyFields, children }: TableDefaultsProviderProps) {
  const outer = useContext(TableDefaultsContext);
  const value = useMemo<TableDefaults>(
    () => ({
      ellipsisLines: ellipsisLines ?? outer.ellipsisLines,
      emptyPlaceholder: emptyPlaceholder ?? outer.emptyPlaceholder,
      hideEmptyFields: hideEmptyFields ?? outer.hideEmptyFields,
    }),
    [ellipsisLines, emptyPlaceholder, hideEmptyFields, outer],
  );
  return <TableDefaultsContext.Provider value={value}>{children}</TableDefaultsContext.Provider>;
}

/** 当前生效的表格缺省(未配置的键为 `undefined`,调用方自己 `??` 库内缺省)。 */
export function useTableDefaults(): TableDefaults {
  return useContext(TableDefaultsContext);
}

/** 卡片是否隐藏空字段:表格属性 > Provider > `true`。 */
export function useHideEmptyFields(prop: boolean | undefined): boolean {
  const defaults = useTableDefaults();
  return prop ?? defaults.hideEmptyFields ?? DEFAULT_TABLE_DEFAULTS.hideEmptyFields;
}
