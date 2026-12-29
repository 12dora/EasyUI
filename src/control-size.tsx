"use client";

/**
 * 控件尺寸:sm / md / lg = 24 / 32 / 40 px,半高 2xs = 16 px(取自 `CONTROL`;2xs 仅桌面细指针,粗指针按 sm)。
 *
 * 解析顺序:组件 `size` 属性 → 最近的 `ControlSizeProvider` → "md"。
 * 筛选栏、工具栏这类紧凑区域在外层挂一次 Provider,里面的输入框、下拉、按钮不必逐个传 `size`。
 */

import { createContext, useContext, useMemo, type ReactNode } from "react";

import { standardControlSize, type ControlSize, type StandardControlSize } from "./control-size-tokens";

export { CONTROL_SIZE_HEIGHT_CLASS, CONTROL_SIZE_PX, standardControlSize, type ControlSize, type StandardControlSize } from "./control-size-tokens";

interface ControlSizeScope {
  /** 当前子树的尺寸;undefined = 未设定(按 md)。 */
  size?: ControlSize;
  /** 应用级尺寸(`scope="app"` 的 Provider,EasyUIProvider 即是);浮层边界回到它。 */
  app?: ControlSize;
}

const ControlSizeContext = createContext<ControlSizeScope>({});

export interface ControlSizeProviderProps {
  size: ControlSize;
  /**
   * `local`(默认)= 局部区域(筛选栏、工具栏);`app` = 整个应用的基准尺寸。
   * 弹窗 / 抽屉 / 浮层经 `ControlSizeBoundary` 回到最近的 app 尺寸,不继承触发它的局部区域。
   */
  scope?: "app" | "local";
  children: ReactNode;
}

/** 为子树设定控件尺寸;可嵌套,内层优先。 */
export function ControlSizeProvider({ size, scope = "local", children }: ControlSizeProviderProps) {
  const parent = useContext(ControlSizeContext);
  const value = useMemo(() => ({ size, app: scope === "app" ? size : parent.app }), [size, scope, parent.app]);
  return <ControlSizeContext.Provider value={value}>{children}</ControlSizeContext.Provider>;
}

/** 当前尺寸与应用级尺寸(都可能未设定);尺寸桥用它判断边界处是否需要复位第三方库。 */
export function useControlSizeScope(): Readonly<ControlSizeScope> {
  return useContext(ControlSizeContext);
}

/**
 * 浮层边界:子树尺寸回到应用级(未设定则 md)。Portal / Dialog / SlideOver 已内置,
 * 筛选栏里打开的弹窗因此不会整窗变成 sm。
 */
export function ControlSizeBoundary({ children }: { children: ReactNode }) {
  const { app } = useContext(ControlSizeContext);
  const value = useMemo(() => ({ size: app, app }), [app]);
  return <ControlSizeContext.Provider value={value}>{children}</ControlSizeContext.Provider>;
}

/** 组件 `size` 属性 → 最近的 Provider → "md"。 */
export function useControlSize(prop?: ControlSize): ControlSize {
  const inherited = useContext(ControlSizeContext);
  return prop ?? inherited.size ?? "md";
}

/** 同 `useControlSize`,但半高档按 sm 解析:不原生支持 `2xs` 的组件用它(见 `standardControlSize`)。 */
export function useStandardControlSize(prop?: ControlSize): StandardControlSize {
  return standardControlSize(useControlSize(prop));
}
