"use client";

import { useState } from "react";

import { useEscapeCapture } from "./escape-capture";

/** 弹层控件(antd DatePicker / RangePicker 等)的开合 props:受控 `open` 可选,`onOpenChange` 照常回调。 */
export interface PopupOpenProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * 让 antd 弹层控件的面板进 Esc 层栈:跟踪开合(受控时跟 `open`,否则自己记),面板展开期间登记一层,
 * Esc 先收面板,下一次才轮到所在的对话框 / 侧滑。antd 弹层自己的 Esc 靠 window 冒泡监听,层栈在捕获阶段先消费,收不到。
 * 返回值展开到控件上(之后控件变为受控 `open`);`enabled=false` 时返回空对象、不入栈。
 */
export function usePopupEscape(props: PopupOpenProps, enabled = true): PopupOpenProps {
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = props.open !== undefined;
  const open = controlled ? props.open === true : ownOpen;
  const onOpenChange = (next: boolean) => {
    if (!controlled) setOwnOpen(next);
    props.onOpenChange?.(next);
  };
  useEscapeCapture(enabled && open, () => onOpenChange(false));
  return enabled ? { open, onOpenChange } : {};
}
