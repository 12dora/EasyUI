"use client";

/**
 * 列设置的分包入口(`column-settings-lazy.tsx` 按需加载):挂载时接过加载期间入口上的交接 ——
 * 入口持有焦点时把焦点交给真按钮;激活过就打开浮层(与点真按钮同一条路径)。
 */

import { useEffect, useRef } from "react";

import { ColumnSettings } from "./column-settings";
import type { LazyColumnSettingsProps } from "./column-settings-lazy";

export function HandoffColumnSettings({ handoff, ...props }: LazyColumnSettingsProps) {
  const slot = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    const button = slot.current?.querySelector<HTMLButtonElement>("button[aria-haspopup='dialog']");
    if (handoff.focus) button?.focus();
    // 与用户点真按钮同一条路径(按钮自己持有开合状态)
    if (handoff.open) button?.click();
    handoff.open = false;
    handoff.focus = false;
  }, [handoff]);
  // contents:不产生盒子,只用来找到真按钮
  return (
    <span ref={slot} className="contents">
      <ColumnSettings {...props} />
    </span>
  );
}
