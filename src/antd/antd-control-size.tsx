"use client";

/**
 * antd 侧的控件尺寸桥:`ControlSize` → `ConfigProvider componentSize`。
 * FilterBar 等容器经 `SizedControls` 调用它,子树里宿主自己写的 antd Select / DatePicker 也随之变成 small。
 * 只设 componentSize,不带 theme,不会再注入一份 `--ant-*` 变量。
 */

import { ConfigProvider } from "antd";
import type { ReactNode } from "react";

import { ANTD_CONTROL_SIZE } from "../control-size-tokens";
import { ControlSizeBridgeProvider, type ControlSizeBridgeProps } from "../primitives/control-size-bridge";

function AntdControlSizeBridge({ size, children }: ControlSizeBridgeProps) {
  return <ConfigProvider componentSize={ANTD_CONTROL_SIZE[size]}>{children}</ConfigProvider>;
}

/**
 * 给子树注册 antd 尺寸桥。`EasyAntdConfig` 已默认包这一层;
 * 没挂 EasyAntdConfig、自己管 antd ConfigProvider 的宿主,在其内侧包一次即可。
 */
export function AntdControlSizeScope({ children }: { children: ReactNode }) {
  return <ControlSizeBridgeProvider bridge={AntdControlSizeBridge}>{children}</ControlSizeBridgeProvider>;
}
