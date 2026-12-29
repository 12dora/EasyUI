"use client";

/**
 * 「重量换算显示」开关的最小读取端:只有一份布尔上下文与二选一的 Gate。
 * `Quantity` 只引这里(`./primitives` 不必带上 Provider / 设置页那一套);写端见 `./weight-scale`;判定本体见 `./display-scale-gate`。
 */

import { createContext, type ReactNode } from "react";
import { DisplayScaleGate } from "./display-scale-gate";

/** 当前是否显示换算;没挂 Provider 时为开。由 `WeightScaleProvider` 一并提供。 */
export const WeightScaleOnContext = createContext(true);

/**
 * 开着渲染 `children`(带吨 / 万吨提示),关了渲染 `off`(原样重量)。两份都是现成元素,`Quantity` 本身保持无 hook。
 * 换算只用于中文:`locale`(缺省取 `UiLocaleProvider`,都没有按中文)不是中文时同样渲染 `off`。
 */
export function WeightScaleGate({ off, children, locale }: { off: ReactNode; children: ReactNode; locale?: string }) {
  return (
    <DisplayScaleGate on={WeightScaleOnContext} off={off} locale={locale}>
      {children}
    </DisplayScaleGate>
  );
}
