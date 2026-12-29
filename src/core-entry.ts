/**
 * `@easy-enterprise/ui/core`：根入口里「只有根入口才有」的应用级基础件——
 * 根部 Provider（EasyUIProvider / UiLocaleProvider / ControlSizeProvider / RowSpacingProvider / MotionPolicy）、
 * 对应的 hook、双语文案工具（mergeLabels / defaultLabelsOf …）与常量。
 * 直接从源模块转出（不经 ../index），所以只加载这一小片，不会拉进整个库。
 * 根入口行为不变；`easyui-codemod subpath-imports` 会把这些名字改写到这里。
 */

export {
  UI_LOCALES,
  defaultLabelsOf,
  mergeLabels,
  resolveUiLocale,
  uiLocaleOf,
  type BilingualLabels,
  type UiLocale,
} from "./label-locale";
export * from "./row-spacing";
export { useDefaultLabels } from "./use-default-labels";
export { EasyUIProvider, type EasyUIProviderProps } from "./easy-ui-provider";
export * from "./appearance";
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
