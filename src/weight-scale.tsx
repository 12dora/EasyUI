"use client";

/**
 * 「重量换算显示」—— 一份账号偏好(`weightScale`,缺省开):`<Quantity weight readable>` / 数量列的 `weight` + `readable`
 * 是否在重量旁给出吨 / 万吨提示。接线与「万/亿换算显示」(`./amount-scale`)同一套,见 `./display-scale`;
 * 老后端的会话里没有 `weightScale` 键时 `available` 为 false:设置页不画开关,功能保持开。没挂 Provider 时同样是「开、不可设置」。
 */

import { createContext, useContext, useMemo } from "react";
import { DEFAULT_DISPLAY_SCALE, DEFAULT_DISPLAY_SCALE_STATE, DisplayScaleProvider, type DisplayScaleProviderProps, type DisplayScaleState } from "./display-scale";
import { WeightScaleOnContext } from "./weight-scale-gate";

export { WeightScaleGate } from "./weight-scale-gate";

export interface WeightScaleValue {
  /** 是否显示吨 / 万吨换算;缺省 true。 */
  weightScale: boolean;
  /** 写回账号偏好;没有 Provider 时是空实现。 */
  setWeightScale: (next: boolean) => void | Promise<void>;
  /** 正在写回。 */
  saving: boolean;
  /** 会话带了这项偏好(后端认识它):为 false 时设置页不画开关。 */
  available: boolean;
}

/** 缺省开。 */
export const DEFAULT_WEIGHT_SCALE = DEFAULT_DISPLAY_SCALE;

const WeightScaleContext = createContext<DisplayScaleState>(DEFAULT_DISPLAY_SCALE_STATE);

export type WeightScaleProviderProps = Pick<DisplayScaleProviderProps, "value" | "onChange" | "saving" | "available" | "children">;

export function WeightScaleProvider(props: WeightScaleProviderProps) {
  return <DisplayScaleProvider {...props} state={WeightScaleContext} on={WeightScaleOnContext} />;
}

/** 当前开关 + 写回口。 */
export function useWeightScale(): WeightScaleValue {
  const { on, setOn, saving, available } = useContext(WeightScaleContext);
  return useMemo(() => ({ weightScale: on, setWeightScale: setOn, saving, available }), [on, setOn, saving, available]);
}
