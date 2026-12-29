"use client";

/**
 * Next 宿主的根 Provider:`useNextEasyRouter` + `EasyUIProvider`(语言 / 路由 / 时钟 …)+ 库内 `Toaster`。
 * 等价于各宿主原来手写的 `AppProviders`;错误上报(`ErrorReporterProvider`)取决于宿主的会话与上报通道,
 * 不在这里 —— 需要时包在 `children` 外层即可。
 */

import type { ReactNode } from "react";

import { EasyUIProvider, type EasyUIProviderProps } from "../easy-ui-provider";
import { Toaster } from "../primitives/toaster";
import { useNextEasyRouter, type NextEasyRouterOptions } from "./next-router";

export interface NextEasyUIProviderProps extends Omit<EasyUIProviderProps, "router" | "locale" | "children">, NextEasyRouterOptions {
  /** 界面语言(通常取 `[locale]` 路由段)。 */
  locale: string;
  children: ReactNode;
}

export function NextEasyUIProvider({ prefetch, fullLoad, shallowQuery, basePath, children, ...providerProps }: NextEasyUIProviderProps) {
  const router = useNextEasyRouter({ prefetch, fullLoad, shallowQuery, basePath });
  return (
    <EasyUIProvider {...providerProps} router={router}>
      {children}
      <Toaster />
    </EasyUIProvider>
  );
}
