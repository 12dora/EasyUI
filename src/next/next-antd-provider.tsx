"use client";

/**
 * antd 环境的 Next 版:只把当前语言的 locale pack 带进壳层 bundle(`EasyAntdProvider` 会同时拉入两份)。
 * 两个语言的 `dynamic()` 都在模块级声明(切语言时另一份还能挂上);`ssr: true` 让服务端 HTML 与 hydrate
 * 用同一份 locale,首帧文案不闪。
 *
 * 入口 `@easy-enterprise/ui/next/antd`(而不是 `./next`):`antd` 是可选 peer,只用路由适配的宿主不该为它付体积。
 */

import dynamic from "next/dynamic";
import type { ReactElement } from "react";

import type { EasyAntdThemeProps } from "../antd/easy-antd-config";
import { uiLocaleOf } from "../label-locale";

const ProviderZh = dynamic<EasyAntdThemeProps>(() => import("../antd/provider-zh").then((m) => m.EasyAntdProviderZh), { ssr: true });
const ProviderEn = dynamic<EasyAntdThemeProps>(() => import("../antd/provider-en").then((m) => m.EasyAntdProviderEn), { ssr: true });

export interface NextEasyAntdProviderProps extends EasyAntdThemeProps {
  /** 界面语言(如 `[locale]` 路由段),不是 antd 的 `Locale` 对象:`en*` → 英文,其余 → 中文(与 `EasyAntdProvider` 共用 `uiLocaleOf`)。 */
  locale: string;
}

/**
 * 切语言时两份 provider 是不同组件:旧子树卸载、新语言包按需加载完才重新挂载(子树本地状态不保留);
 * 语言通常来自路由段,切换本就是一次整树导航,这里不为此多保留一份。
 *
 * 在受保护壳 / 需要 antd 的页面外**只包一层**;不要再嵌套带 `cssVar` 的 `ConfigProvider`
 * (主题走 `token` / `components` / `radius`)。
 */
export function NextEasyAntdProvider({ locale, ...theme }: NextEasyAntdProviderProps): ReactElement {
  return uiLocaleOf(locale) === "en" ? <ProviderEn {...theme} /> : <ProviderZh {...theme} />;
}
