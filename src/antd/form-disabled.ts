"use client";

import { ConfigProvider } from "antd";

/** 自身 `disabled` 优先,否则跟随 antd Form / ConfigProvider 的禁用。 */
export function useFormDisabled(own: boolean | undefined): boolean | undefined {
  const { componentDisabled } = ConfigProvider.useConfig();
  return own ?? componentDisabled;
}
