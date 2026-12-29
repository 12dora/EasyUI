"use client";

/**
 * 控件尺寸桥:把一段局部的 `ControlSize`(如 FilterBar 的 sm)同步给第三方组件库。
 *
 * 根入口不能 import antd(antd 是可选 peer),所以 antd 的 `ConfigProvider componentSize`
 * 由 `@easy-enterprise/ui/antd` 里的 `AntdControlSizeBridge` 实现,经这里的 context 注入;
 * 没注入时 `SizedControls` 只给 `ControlSizeProvider`,原生控件照样跟随。
 */

import { createContext, useContext, type ComponentType, type ReactNode } from "react";

import { ControlSizeProvider, type ControlSize } from "../control-size";

export interface ControlSizeBridgeProps {
  size: ControlSize;
  children: ReactNode;
}

/** 把尺寸翻译给某个组件库的包装组件(如 antd ConfigProvider)。 */
export type ControlSizeBridge = ComponentType<ControlSizeBridgeProps>;

const ControlSizeBridgeContext = createContext<ControlSizeBridge | null>(null);

/** 注册尺寸桥;`EasyAntdConfig` 默认挂 antd 的桥,宿主一般不必自己用。 */
export function ControlSizeBridgeProvider({ bridge, children }: { bridge: ControlSizeBridge | null; children: ReactNode }) {
  return <ControlSizeBridgeContext.Provider value={bridge}>{children}</ControlSizeBridgeContext.Provider>;
}

/** 已注册的尺寸桥;未注册为 null。浮层边界据此复位第三方库尺寸。 */
export function useControlSizeBridge(): ControlSizeBridge | null {
  return useContext(ControlSizeBridgeContext);
}

/** 一段子树统一用 `size`:EasyUI 控件经 ControlSizeProvider,第三方控件经已注册的尺寸桥。 */
export function SizedControls({ size, children }: ControlSizeBridgeProps) {
  const Bridge = useContext(ControlSizeBridgeContext);
  const sized = <ControlSizeProvider size={size}>{children}</ControlSizeProvider>;
  return Bridge ? <Bridge size={size}>{sized}</Bridge> : sized;
}
