"use client";

/**
 * The single antd `ConfigProvider` shared by every Easy* host — the locale pack
 * is the only thing the two locale wrappers add on top.
 *
 * **Never nest a second cssVar `ConfigProvider` inside this one.** `cssVar: {}`
 * makes antd emit its `--ant-*` custom properties at runtime; a nested provider
 * emits a second copy and the two fight over the same variables (and over
 * `hashed: false`'s unhashed class names). Page-level theming goes through the
 * `token` / `components` props here, not through another provider.
 *
 * 默认用 `@ant-design/cssinjs` 的 `<StyleProvider layer>` 把 antd 的样式包进
 * `@layer antd`。宿主 globals.css 必须**第一行**引入层序声明(在 tailwindcss 之前):
 *
 *   @import "@easy-enterprise/ui/layers.css";   // @layer theme, base, antd, components, utilities;
 *   @import "tailwindcss";
 *
 * 这样 antd 排在 base 之后、components / utilities 之前:Tailwind 工具类不用 `!` 就能覆盖
 * antd(全局 `a` 颜色、Tag 外边距、单元格对齐……)。没引层序文件的宿主,`antd` 层会排到
 * 最后、反过来压住工具类 —— 尚未就绪的宿主传 `layer={false}`,恢复以前的无层注入。
 */

import { StyleProvider } from "@ant-design/cssinjs";
import { App, ConfigProvider, type ThemeConfig } from "antd";
import type { Locale } from "antd/es/locale";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";

import { useAppearance } from "../appearance/appearance-provider";
import { appearanceTokens } from "../tokens";
import { useResolvedRowSpacing } from "../row-spacing";
import { quieterMotionLevel, useDocumentMotionLevel, useMotionLevel } from "../motion-policy";
import { usePrefersReducedMotion } from "../primitives/use-prefers-reduced-motion";
import { AntdControlSizeScope } from "./antd-control-size";
import { EASY_ANTD_DARK_ALGORITHM } from "./dark-algorithm";
import { FORM_VALIDATE_MESSAGES_CATALOG } from "./form-validate-messages-labels";
import { isChineseLocale, isEnglishLocale, uiLocaleOf, type UiLocale } from "../label-locale";
import { UiLocaleProvider } from "../ui-locale";
import { EASY_APPEARANCE_RADIUS, createEasyAntdAppearanceComponents, createEasyAntdAppearanceToken, isDarkAppearance } from "./appearance-token";
import {
  EASY_ANTD_COMPONENTS,
  EASY_ANTD_WAVE,
  MOTION_OFF,
  createEasyAntdThemeWith,
  easyAntdFormToken,
  easyAntdMotionToken,
  easyRadiusCssVars,
  type EasyAntdRadius,
  type EasyAntdToken,
} from "./theme";

export interface EasyAntdThemeProps {
  children: ReactNode;
  /** Token overrides merged over `EASY_ANTD_THEME_TOKEN` (see `createEasyAntdTheme`). */
  token?: EasyAntdToken;
  /**
   * 圆角单一开关:同时写 antd token(borderRadius* / borderRadiusLG)与包裹层上的 CSS 变量
   * `--radius-control` / `--radius-surface`(display:contents),原生 EasyUI 控件与 antd 一致。
   * 缺省 antd 取外观圆角(控件 6px / 卡片 8px,与 theme.css 的 `--radius-*` 缺省一致),不加包裹层。`token` 里显式写的 borderRadius* 仍然最后生效。
   */
  radius?: EasyAntdRadius;
  /** Per-component antd token overrides, shallow-merged per component over `EASY_ANTD_COMPONENTS` + the appearance component tokens (Form 间距 / 标签字号). */
  components?: ThemeConfig["components"];
  /**
   * Mount antd's `<App component={false}>` so `App.useApp()` works (message /
   * notification / modal bound to the theme).
   *
   * Off by default: with `cssVar` enabled antd itself warns about
   * `component={false}` ("ensure `component` is assigned a valid React
   * component string"), which in Next dev surfaces as a console error on every
   * page. Opt in only when the host actually calls `App.useApp()`.
   */
  withApp?: boolean;
  /**
   * 把 antd 样式注入 `@layer antd`(默认 true)。`false` = 不包 StyleProvider,
   * 沿用外层上下文(通常是无层注入),给还没在 globals.css 引入 `layers.css` 的宿主过渡用。
   */
  layer?: boolean;
  /**
   * 库内组件默认文案的语言(`UiLocaleProvider`)。缺省按 antd 语言包推断(`en*` → 英文、`zh*` → 中文),
   * 所以挂了 `EasyAntdProviderZh` / `EasyAntdProviderEn` 的宿主不必再给各组件传 `locale`;
   * 语言包认不出时不提供(各组件保持历史缺省)。
   */
  uiLocale?: UiLocale;
  /**
   * antd `Button` 的全局配置,与 antd `ConfigProvider button` 同形。`autoInsertSpace`:两个汉字之间是否自动插空格(「确 定」),
   * 缺省 antd 原生行为(插);想与原生 EasyUI `Button`(从不插空格)一致的宿主传 `{ autoInsertSpace: false }`,
   * 不要再嵌一层 antd `ConfigProvider` 只为这一个开关。
   */
  button?: { autoInsertSpace?: boolean };
}

/** 显式 `uiLocale` 优先;否则从 antd 语言包的 `locale` 字段(`en` / `zh-cn` …)推断,认不出返回 undefined。 */
function uiLocaleFromAntd(uiLocale: UiLocale | undefined, locale: Locale): UiLocale | undefined {
  if (uiLocale) return uiLocale;
  const code = locale.locale?.toLowerCase() ?? "";
  return isEnglishLocale(code) || isChineseLocale(code) ? uiLocaleOf(code) : undefined;
}

/** 组件级默认(Form 间距按「行距」档)→ 外观组件 token → 宿主覆盖,逐层按组件浅合并。 */
function mergeComponents(form: object, ...layers: ThemeConfig["components"][]): ThemeConfig["components"] {
  const merged: Record<string, object> = { ...EASY_ANTD_COMPONENTS, Form: form };
  for (const layer of layers) {
    for (const [name, value] of Object.entries(layer ?? {})) {
      merged[name] = { ...(merged[name] ?? {}), ...(value as object) };
    }
  }
  return merged as ThemeConfig["components"];
}

/**
 * 当前外观(`useAppearance()`:预设 × 解析后的明暗 × 强调色)对应的 antd token 与组件 token。
 * 没有 `AppearanceProvider` 时即缺省外观(navy、浅色)。深色叠 antd `darkAlgorithm` 推导派生色(种子色钉回 EasyUI 的值),
 * 显式 token 盖在上面,见 appearance-token.ts / dark-algorithm.ts。
 */
function useAppearanceAntd(): { token: EasyAntdToken; components: ThemeConfig["components"]; algorithm: ThemeConfig["algorithm"] } {
  const { theme, colorScheme, accent } = useAppearance().resolved;
  return useMemo(() => {
    const tokens = appearanceTokens(theme, colorScheme, accent);
    return {
      token: createEasyAntdAppearanceToken(tokens),
      components: createEasyAntdAppearanceComponents(tokens) as ThemeConfig["components"],
      algorithm: isDarkAppearance(tokens) ? EASY_ANTD_DARK_ALGORITHM : undefined,
    };
  }, [theme, colorScheme, accent]);
}

/** antd Form 项间距 / 标签下距跟随「行距」偏好(紧凑 8/4、宽松 16/8),与原生 FormGrid / Field 同值。 */
function useDensityFormToken(): object {
  const density = useResolvedRowSpacing();
  return useMemo(() => easyAntdFormToken(density), [density]);
}

/**
 * antd 的 MotionWrapper 只在 token.motion 第一次与默认值不同时才多包一层 rc-motion Provider,之后不再拆;
 * 若挂载后才从 true 切到 false,多出来的那层会让整个子树重挂(页面状态丢失,档位又被重置)。
 * 首帧先给 motion:false 让这层从挂载起就在,提交后恢复真实值 —— 之后切档位只改值,不改结构。
 */
function useAntdMotionPrimed(): boolean {
  const [primed, setPrimed] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- 首帧之后才恢复真实 motion 值,见上方注释
  useEffect(() => setPrimed(true), []);
  return primed;
}

/** 组合 antd token:kit 默认 → 圆角 → 外观颜色 → 动效级别 → 宿主 token → 系统减少动态(恒关)。 */
function useThemeToken(
  appearance: EasyAntdToken,
  token: EasyAntdToken | undefined,
  radius: EasyAntdRadius | undefined,
): EasyAntdToken {
  // 减少动态时关掉 antd 自带动效:antd 的 `!important` 过渡如今在 @layer antd 里,
  // 而带层的 !important 胜过 theme.css 无层的 reduced-motion !important 兜底,只能从 token 关。
  // 服务端快照恒为 false,水合一致。
  const reducedMotion = usePrefersReducedMotion();
  // 外壳的 MotionPolicy 通常在本 Provider 之下:context 读不到,再取 <html> 镜像,两者取更安静的一方。
  const level = quieterMotionLevel(useMotionLevel(), useDocumentMotionLevel());
  const primed = useAntdMotionPrimed();
  const off = reducedMotion || !primed;
  const overrides = { ...appearance, ...easyAntdMotionToken(level), ...token, ...(off ? MOTION_OFF : {}) };
  return createEasyAntdThemeWith({ radius: radius ?? EASY_APPEARANCE_RADIUS, overrides });
}

export function EasyAntdConfig({
  locale,
  children,
  token,
  radius,
  components,
  withApp = false,
  layer = true,
  uiLocale,
  button,
}: EasyAntdThemeProps & { locale: Locale }) {
  const appearance = useAppearanceAntd();
  const themeToken = useThemeToken(appearance.token, token, radius);
  const form = useDensityFormToken();
  const appLocale = uiLocaleFromAntd(uiLocale, locale);
  const sized = <AntdControlSizeScope>{children}</AntdControlSizeScope>;
  const localized = appLocale ? <UiLocaleProvider locale={appLocale}>{sized}</UiLocaleProvider> : sized;
  const body = radius ? (
    <div data-part="easy-radius" style={{ display: "contents", ...easyRadiusCssVars(radius) } as CSSProperties}>
      {localized}
    </div>
  ) : (
    localized
  );
  const config = (
    <ConfigProvider
      locale={locale}
      wave={EASY_ANTD_WAVE}
      // antd Form 校验文案跟随库的界面语言(「${label}为必填项」);语言包认不出时沿用 antd 语言包自带的。
      form={appLocale ? { validateMessages: FORM_VALIDATE_MESSAGES_CATALOG[appLocale] } : undefined}
      button={button}
      theme={{ cssVar: {}, hashed: false, algorithm: appearance.algorithm, token: themeToken, components: mergeComponents(form, appearance.components, components) }}
    >
      {withApp ? <App component={false}>{body}</App> : body}
    </ConfigProvider>
  );
  // StyleProvider 合并外层上下文(宿主 AntdRegistry 的 SSR cache 照常沿用),只多开 layer。
  return layer ? <StyleProvider layer>{config}</StyleProvider> : config;
}
