"use client";

/**
 * 应用级界面语言: 宿主在根部挂一次 `UiLocaleProvider`, 库内所有带默认文案的组件
 * (PermissionProvider、UnsavedChangesProvider、表格 / 手机卡片、日期区间表头、DemoRoleSwitch …)
 * 不必再逐个传 `locale`。组件自己的 `locale` 属性仍优先; 没有 Provider 时各组件保持历史缺省。
 * `EasyAntdProviderZh` / `EasyAntdProviderEn` 已自动提供, 挂了 antd Provider 的宿主无需重复挂。
 */

import { createContext, useContext, type ReactNode } from "react";

import { uiLocaleOf, type UiLocale } from "./label-locale";

const UiLocaleContext = createContext<UiLocale | undefined>(undefined);

export interface UiLocaleProviderProps {
  /** 界面语言(`en*` → 英文, 其余中文), 与组件 `locale` 属性同一口径。 */
  locale: string;
  children: ReactNode;
}

export function UiLocaleProvider({ locale, children }: UiLocaleProviderProps) {
  return <UiLocaleContext.Provider value={uiLocaleOf(locale)}>{children}</UiLocaleContext.Provider>;
}

/** 最近一层 `UiLocaleProvider` 的语言; 没有 Provider 时为 `undefined`(由组件决定历史缺省)。 */
export function useUiLocale(): UiLocale | undefined {
  return useContext(UiLocaleContext);
}
