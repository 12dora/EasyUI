"use client";

/**
 * 选择器下拉底部「新建」入口的键盘路径(`FieldSelect` / `EntityPicker` 共用):
 * 下拉开着时在搜索框按 Tab 把焦点移到入口按钮 —— rc-select 的 Tab 本会选中当前高亮项、没有选项时直接关下拉,键盘就到不了入口;
 * 按钮上 Shift+Tab 回搜索框,Tab 关下拉并把焦点放回搜索框、不拦默认行为(浏览器从搜索框 Tab 到下一个字段),Esc 关下拉并回搜索框(焦点不在 combobox 上时全库 Esc 层栈不会让给 antd,这里自己登记一层)。
 * 焦点留在下拉内,rc-select 失焦时不关下拉。
 */
import { useCallback, useLayoutEffect, useRef, useState } from "react";

import { useEscapeCapture } from "../primitives/escape-capture";
import { isImeKeyEvent } from "../primitives/ime";

export interface CreateKeyboardInput {
  /** 有「新建」入口且下拉开着。 */
  active: boolean;
  close(): void;
}

export interface CreateKeyboard {
  /** 挂到包住 Select 的元素(或 Select 的 `nativeElement`)上:在那里以捕获阶段截下 Tab,先于 rc-select。 */
  setRoot(element: HTMLElement | null): void;
  /** 交给 `SelectCreateFooter buttonRef`。 */
  buttonRef: { current: HTMLButtonElement | null };
  /** 交给 `SelectCreateFooter onReturn`。 */
  focusInput(): void;
  /** 交给 `SelectCreateFooter onLeave`:关下拉、焦点回搜索框(默认 Tab 由浏览器从那里继续)。 */
  leave(): void;
  /** 交给 `SelectCreateFooter onFocusChange`。 */
  onFooterFocus(focused: boolean): void;
}

export function useCreateKeyboard({ active, close }: CreateKeyboardInput): CreateKeyboard {
  const root = useRef<HTMLElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const activeRef = useRef(active);
  const closeRef = useRef(close);
  useLayoutEffect(() => {
    activeRef.current = active;
    closeRef.current = close;
  });
  const [footerFocused, setFooterFocused] = useState(false);
  const focusInput = useCallback(() => {
    root.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, []);
  const leave = useCallback(() => {
    closeRef.current();
    focusInput();
  }, [focusInput]);
  // 下拉关掉时按钮只是被藏起来、不一定失焦:只认下拉开着时的焦点,免得 Esc 层一直挂着。
  useEscapeCapture(active && footerFocused, () => {
    close();
    focusInput();
  });
  const listener = useRef((event: KeyboardEvent) => {
    const button = buttonRef.current;
    if (!activeRef.current || !button || event.key !== "Tab" || event.shiftKey || isImeKeyEvent(event)) return;
    event.preventDefault();
    event.stopPropagation();
    button.focus();
  });
  const setRoot = useCallback((element: HTMLElement | null) => {
    root.current?.removeEventListener("keydown", listener.current, true);
    root.current = element;
    element?.addEventListener("keydown", listener.current, true);
  }, []);
  return { setRoot, buttonRef, focusInput, leave, onFooterFocus: setFooterFocused };
}
