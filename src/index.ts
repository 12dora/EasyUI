/**
 * Shared Easy Enterprise UI package: the barrel entry (`@easy-enterprise/ui`).
 *
 * Hosts consume the published tarball and compile the TypeScript sources directly.
 * Import the visual language via `@easy-enterprise/ui/theme.css`, then pick the
 * primitives, shell and enterprise surfaces the host needs. Prefer the narrower
 * subpath entries listed in package.json `exports` (see api-surface.json for each
 * entry's names); antd-backed and feature entries (`./table`, `./antd`, `./charts`,
 * `./rich-text`, `./file-browser`, `./next`, …) are deliberately not re-exported here, nor are the
 * heavy primitives that live on their own subpaths (`./primitives/date-calendar`, `schedule-calendar`,
 * `remote-screen`, `saved-filters`, `designer-workspace`, `version-history-drawer`, `attachment-field`).
 *
 *   - control geometry tokens (form-control height / radius contract)
 *   - motion tokens (easing curves / durations / MOTION.* presets)
 *   - toast bus + `toast.*` API
 *   - row spacing (the account-level form-rhythm preference)
 *   - format (dates, money, numbers)
 *   - primitives/ (Button, Field, Badge, Dialog, PageHeader, …)
 *   - shell/ (AppShell, Sidebar, Topbar)
 *   - enterprise/ (auth, settings and account surfaces)
 *   - data/ (useAsyncData, useOptimisticList, useLongTask)
 *   - templates/ (List/Detail/Workbench/Settings/Form page templates)
 *   - icons/ (Icon + glyph set)
 *   - clock · url · errors · permission · search · router · appearance
 */

export * from "./control-tokens";
export { BREAKPOINTS_REM, ANTD_SCREEN_TOKEN, type ViewportBreakpoint } from "./breakpoints";
export * from "./motion";
export * from "./toast";
export * from "./row-spacing";
export * from "./amount-scale";
export * from "./amount-scale-labels";
export * from "./weight-scale";
export * from "./weight-scale-labels";
export * from "./format";
export * from "./primitives";
export * from "./shell";
export * from "./enterprise";
export * from "./data";
export * from "./templates";
export * from "./icons";
export * from "./clock-entry";
export * from "./url";
export * from "./errors";
export * from "./permission";
export * from "./search";
export {
  UI_LOCALES,
  defaultLabelsOf,
  mergeLabels,
  resolveUiLocale,
  uiLocaleOf,
  type BilingualLabels,
  type UiLocale,
} from "./label-locale";
export * from "./router";
export * from "./appearance";
export { useDefaultLabels } from "./use-default-labels";
export { EasyUIProvider, type EasyUIProviderProps } from "./easy-ui-provider";
export { TableDefaultsProvider, useTableDefaults, DEFAULT_TABLE_DEFAULTS, type TableDefaults, type TableDefaultsProviderProps } from "./table-defaults";
export { CONTROL_SIZE_HEIGHT_CLASS, CONTROL_SIZE_PX, standardControlSize } from "./control-size-tokens";
export {
  ControlSizeProvider,
  ControlSizeBoundary,
  useControlSizeScope,
  useControlSize,
  useStandardControlSize,
  type ControlSize,
  type StandardControlSize,
  type ControlSizeProviderProps,
} from "./control-size";
export { UiLocaleProvider, useUiLocale, type UiLocaleProviderProps } from "./ui-locale";
// 纯数据,服务端组件也能取;组件本身在 ./enterprise-local-accounts(客户端,依赖 antd)。
export { LOCAL_ACCOUNTS_LABEL_CATALOG } from "./enterprise-local-accounts/local-accounts-labels";
// 运营数据文案同理;组件在 ./enterprise-usage。
export { ENTERPRISE_USAGE_LABEL_CATALOG } from "./enterprise-usage/usage-labels";
// 公司日历文案同理;组件在 ./enterprise-calendar。
export { ENTERPRISE_CALENDAR_LABEL_CATALOG } from "./enterprise-calendar/calendar-labels";
export {
  COLOR,
  STATUS_COLOR,
  NAVY_ACTION,
  COLOR_CSS_VAR,
  STATUS_CSS_VAR,
  RADIUS,
  SHADOW,
  FONT,
  TYPE_SCALE,
  LABEL_FONT_WEIGHT,
  DENSITY_SCALE,
  DENSITY_CSS_VAR,
  EASING,
  hexToRgb,
  toCssChannels,
  withAlpha,
  toCubicBezier,
  appearanceTokens,
  type AppearanceTokens,
  type ColorToken,
  type StatusColorToken,
} from "./tokens";
export {
  MOTION_DOM_ATTRIBUTE,
  MOTION_SUBTLE_FACTOR,
  motionDomLevel,
  useMotionDomLevel,
  useInsideMotionPolicy,
  type MotionDomLevel,
  type MotionPolicyProps,
  MOTION_PRESETS,
  MotionEntryScope,
  MotionPolicy,
  motionDelayMs,
  motionStyle,
  registerMotionPreset,
  resolveMotionSpec,
  useEntryOnce,
  useMotion,
  useMotionLevel,
  type MotionCategory,
  type MotionLevel,
  type MotionPresetTable,
  type MotionProp,
  type MotionSpec,
} from "./motion-policy";
