"use client";

/**
 * Chinese antd environment.
 *
 * Exported separately so a host can load *only* the active locale pack
 * (`next/dynamic(() => import("@easy-enterprise/ui/antd/provider-zh"), { ssr: true })`);
 * `ssr: true` keeps the server HTML and the hydrated tree on the same locale.
 */

import zhCN from "antd/locale/zh_CN";

import { registerDayjsZh } from "./dayjs-zh";
import { EasyAntdConfig, type EasyAntdThemeProps } from "./easy-antd-config";

// 日期面板的中文月份 / 星期来自 dayjs 语言表;显式登记,不依赖宿主打包配置(见 dayjs-zh.ts)。
registerDayjsZh();

export function EasyAntdProviderZh(props: EasyAntdThemeProps) {
  // 渲染路径上再登记一次(幂等):即使宿主打包把模块顶层语句挪走,挂载 Provider 时也一定执行。
  registerDayjsZh();
  return <EasyAntdConfig {...props} locale={zhCN} />;
}
