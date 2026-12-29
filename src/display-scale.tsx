"use client";

/**
 * 「换算显示」类账号偏好(`amountScale` / `weightScale`,缺省开)共用的写端:状态上下文 + Provider。
 *
 * 与行距 / 表格行高同一套接线:值随身份(`/auth/session` 的 `preferences`)到,`AccountPreferenceProvider` 挂上各自的 Provider,
 * 「外观」页读写同一份上下文,改了走 `PATCH /auth/preferences`(只送这一个键)。老后端的会话里没有这个键时 `available` 为 false:
 * 设置页不画开关,功能保持开。没挂 Provider 时同样是「开、不可设置」。读取端(Gate)见 `./display-scale-gate`。
 */

import { useMemo, type Context, type ReactNode } from "react";

export interface DisplayScaleState {
  /** 是否显示换算;缺省 true。 */
  on: boolean;
  /** 写回账号偏好;没有 Provider 时是空实现。 */
  setOn: (next: boolean) => void | Promise<void>;
  /** 正在写回。 */
  saving: boolean;
  /** 会话带了这项偏好(后端认识它):为 false 时设置页不画开关。 */
  available: boolean;
}

/** 缺省开(各项偏好的缺省值都读这里)。 */
export const DEFAULT_DISPLAY_SCALE = true;

/** 没挂 Provider 时的状态:开、不可设置。 */
export const DEFAULT_DISPLAY_SCALE_STATE: DisplayScaleState = { on: DEFAULT_DISPLAY_SCALE, setOn: () => undefined, saving: false, available: false };

export interface DisplayScaleProviderProps {
  value: boolean;
  onChange: (next: boolean) => void | Promise<void>;
  saving?: boolean;
  /** 会话是否带了这项偏好,缺省 true。 */
  available?: boolean;
  /** 这项偏好的状态上下文(`useXxxScale` 读它)与开关上下文(Gate 读它)。 */
  state: Context<DisplayScaleState>;
  on: Context<boolean>;
  children: ReactNode;
}

export function DisplayScaleProvider({ value, onChange, saving = false, available = true, state, on, children }: DisplayScaleProviderProps) {
  const context = useMemo<DisplayScaleState>(() => ({ on: value, setOn: onChange, saving, available }), [value, onChange, saving, available]);
  const StateContext = state;
  const OnContext = on;
  return (
    <StateContext.Provider value={context}>
      <OnContext.Provider value={value}>{children}</OnContext.Provider>
    </StateContext.Provider>
  );
}
