"use client";

/**
 * 「换算显示」类账号偏好(金额的万 / 亿、重量的吨 / 万吨)共用的读取端:一份布尔上下文 + 二选一的 Gate。
 * 每项偏好各有自己的上下文与同名 Gate(`amount-scale-gate` / `weight-scale-gate`),判定只在这里写一次;
 * 写端(Provider)见 `./display-scale`。换算只用于中文:`locale`(缺省取 `UiLocaleProvider`,都没有按中文)不是中文时一律关。
 */

import { useContext, type Context, type ReactNode } from "react";
import { isChineseLocale } from "./label-locale";
import { useUiLocale } from "./ui-locale";

export interface DisplayScaleGateProps {
  /** 该项偏好的开关上下文(由对应 Provider 提供;没挂 Provider 时为开)。 */
  on: Context<boolean>;
  /** 关了渲染这个(原样显示)。 */
  off: ReactNode;
  /** 开着渲染这个(带换算提示)。 */
  children: ReactNode;
  locale?: string;
}

/** 开着渲染 `children`,关了或非中文渲染 `off`。两份都是现成元素,调用方本身保持无 hook。 */
export function DisplayScaleGate({ on, off, children, locale }: DisplayScaleGateProps) {
  const uiLocale = useUiLocale();
  const enabled = useContext(on);
  return enabled && isChineseLocale(locale ?? uiLocale ?? "zh") ? children : off;
}
