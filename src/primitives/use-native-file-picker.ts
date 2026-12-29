"use client";

import { useCallback, useRef, type ChangeEvent, type CSSProperties, type InputHTMLAttributes, type RefObject } from "react";

export interface NativeFilePickerOptions {
  accept?: string;
  multiple?: boolean;
  capture?: "user" | "environment";
  disabled?: boolean;
  /** 默认 true(纯辅助控件,由可见按钮代言);输入框本身就是带 label 的表单控件时传 false。 */
  ariaHidden?: boolean;
  onPicked: (files: File[]) => void;
}

export interface NativeFilePicker {
  inputProps: InputHTMLAttributes<HTMLInputElement> & { ref: RefObject<HTMLInputElement | null> };
  open: () => void;
}

/**
 * 视觉隐藏但仍「在布局里」:iOS WKWebView / 钉钉 WebView 对 display:none 的文件框
 * 会忽略程序化 click(),所以不能用 `hidden` / `className="hidden"`。
 */
const NATIVE_FILE_INPUT_STYLE: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  border: 0,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
  opacity: 0,
  pointerEvents: "none",
};

/** 隐藏的原生文件框 + open();每次选完清空 value,重选同一个文件也会触发。 */
export function useNativeFilePicker(options: NativeFilePickerOptions): NativeFilePicker {
  const { accept, multiple, capture, disabled, ariaHidden = true, onPicked } = options;
  const ref = useRef<HTMLInputElement | null>(null);
  const pickedRef = useRef(onPicked);
  pickedRef.current = onPicked;

  const onChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    pickedRef.current(files);
  }, []);
  const open = useCallback(() => {
    if (disabled) return;
    ref.current?.click();
  }, [disabled]);

  return {
    inputProps: {
      ref,
      type: "file",
      accept,
      multiple,
      capture,
      disabled,
      onChange,
      tabIndex: -1,
      "aria-hidden": ariaHidden || undefined,
      className: "easy-visually-hidden",
      style: NATIVE_FILE_INPUT_STYLE,
    },
    open,
  };
}
