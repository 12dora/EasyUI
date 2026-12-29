"use client";

/**
 * 应用级 Provider:宿主根部挂一次,把语言、路由、时钟、动效、控件尺寸一并交给 EasyUI。
 *
 * 只是组合,不新增行为 —— 等价于按需嵌套 `UiLocaleProvider` / `EasyRouterProvider` /
 * `AppClockProvider` / `MotionPolicy` / `ControlSizeProvider` / `TableDefaultsProvider` / `SkeletonDelayProvider` / `AppearanceProvider`;某个属性不给,对应那一层就不挂
 * (沿用外层或库内缺省)。各组件自己的属性仍然优先。
 * 层数随属性「给 / 不给」变化时子树会重新挂载,所以属性应在应用生命周期内保持给或不给。
 */

import type { ReactNode } from "react";

import { AppearanceProvider, type AppearanceProviderProps } from "./appearance/appearance-provider";
import type { AppClock } from "./clock-core";
import { AppClockProvider } from "./clock";
import { ControlSizeProvider, standardControlSize, type ControlSize } from "./control-size";
import { MotionPolicy, type MotionLevel } from "./motion-policy";
import { SkeletonDelayProvider } from "./primitives/skeleton-delay";
import { EasyRouterProvider, type EasyRouter } from "./router/router";
import { TableDefaultsProvider, type TableDefaults } from "./table-defaults";
import { UiLocaleProvider } from "./ui-locale";

export interface EasyUIProviderProps {
  /** 界面语言(`en*` → 英文,其余中文),喂给 `UiLocaleProvider`。 */
  locale?: string;
  /** 宿主路由(链接组件 + 跳转),喂给 `EasyRouterProvider`。 */
  router?: EasyRouter;
  /** 应用时钟(演示固定日期、冻结时间、非默认时区),喂给 `AppClockProvider`。 */
  clock?: AppClock;
  /** 动效档位,喂给 `MotionPolicy`(Provider / 外壳一律叫 `motionLevel`,叶子组件叫 `motion`)。 */
  motionLevel?: MotionLevel;
  /** 控件尺寸,喂给 `ControlSizeProvider scope="app"`(浮层边界回到它);半高 2xs 只用于局部(`FieldStack`),给了按 sm。 */
  size?: ControlSize;
  /** 表格缺省(截断行数 / 空值占位 / 卡片隐藏空字段),喂给 `TableDefaultsProvider`。 */
  tableDefaults?: TableDefaults;
  /** 骨架屏缺省延迟(毫秒),喂给 `SkeletonDelayProvider`;测试里传 0 跳过延迟。组件自己的 `delayMs` 优先。 */
  skeletonDelayMs?: number;
  /** 外观(全站 + 个人主题 / 强调色 / 明暗),喂给 `AppearanceProvider`;外壳的 `AccountPreferenceProvider` 会再挂一层带上个人偏好。 */
  appearance?: Omit<AppearanceProviderProps, "children">;
  children: ReactNode;
}

export function EasyUIProvider({ locale, router, clock, motionLevel, size, tableDefaults, skeletonDelayMs, appearance, children }: EasyUIProviderProps) {
  let node = children;
  if (appearance) node = <AppearanceProvider {...appearance}>{node}</AppearanceProvider>;
  if (skeletonDelayMs !== undefined) node = <SkeletonDelayProvider delayMs={skeletonDelayMs}>{node}</SkeletonDelayProvider>;
  if (tableDefaults) node = <TableDefaultsProvider {...tableDefaults}>{node}</TableDefaultsProvider>;
  if (size) node = <ControlSizeProvider size={standardControlSize(size)} scope="app">{node}</ControlSizeProvider>;
  if (motionLevel) node = <MotionPolicy level={motionLevel}>{node}</MotionPolicy>;
  if (clock) node = <AppClockProvider clock={clock}>{node}</AppClockProvider>;
  if (router) node = <EasyRouterProvider router={router}>{node}</EasyRouterProvider>;
  if (locale) node = <UiLocaleProvider locale={locale}>{node}</UiLocaleProvider>;
  return <>{node}</>;
}
