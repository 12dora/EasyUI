"use client";

/**
 * 「万/亿换算显示」—— 一份账号偏好(`amountScale`,缺省开):`<Money readable>` 是否在金额旁给出万 / 亿量级提示。
 *
 * 接线与「重量换算显示」(`./weight-scale`)同一套,见 `./display-scale`:值随身份(`/auth/session` 的 `preferences.amountScale`)到,
 * `AccountPreferenceProvider` 挂上本 Provider,「外观」页读写同一份上下文,改了走 `PATCH /auth/preferences`(只送这一个键)。
 * 老后端的会话里没有这个键时 `available` 为 false:设置页不画开关,功能保持开。没挂 Provider 时同样是「开、不可设置」。
 */

import { createContext, useContext, useMemo } from "react";
import { AmountScaleOnContext } from "./amount-scale-gate";
import { DEFAULT_DISPLAY_SCALE, DEFAULT_DISPLAY_SCALE_STATE, DisplayScaleProvider, type DisplayScaleProviderProps, type DisplayScaleState } from "./display-scale";

export { AmountScaleGate } from "./amount-scale-gate";

export interface AmountScaleValue {
  /** 是否显示万 / 亿换算;缺省 true。 */
  amountScale: boolean;
  /** 写回账号偏好;没有 Provider 时是空实现。 */
  setAmountScale: (next: boolean) => void | Promise<void>;
  /** 正在写回。 */
  saving: boolean;
  /** 会话带了这项偏好(后端认识它):为 false 时设置页不画开关。 */
  available: boolean;
}

/** 缺省开。 */
export const DEFAULT_AMOUNT_SCALE = DEFAULT_DISPLAY_SCALE;

const AmountScaleContext = createContext<DisplayScaleState>(DEFAULT_DISPLAY_SCALE_STATE);

export type AmountScaleProviderProps = Pick<DisplayScaleProviderProps, "value" | "onChange" | "saving" | "available" | "children">;

export function AmountScaleProvider(props: AmountScaleProviderProps) {
  return <DisplayScaleProvider {...props} state={AmountScaleContext} on={AmountScaleOnContext} />;
}

/** 当前开关 + 写回口。 */
export function useAmountScale(): AmountScaleValue {
  const { on, setOn, saving, available } = useContext(AmountScaleContext);
  return useMemo(() => ({ amountScale: on, setAmountScale: setOn, saving, available }), [on, setOn, saving, available]);
}
