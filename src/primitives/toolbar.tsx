"use client";

import type { ReactNode, Ref } from "react";

import { standardControlSize, useControlSize, useStandardControlSize, type ControlSize, type StandardControlSize } from "../control-size";
import { BUTTON_LABEL_CAP_CLASS } from "./button-classes";
import { SizedControls } from "./control-size-bridge";

export interface ToolbarProps {
  children: ReactNode;
  /** 指向工具栏根节点(配合 `focusToolbarStart`)。 */
  ref?: Ref<HTMLDivElement>;
  /**
   * 控件档:sm 24px / md 32px / lg 40px。缺省跟随所在 `ControlSizeProvider`(没有 Provider 时 md),
   * 与同页按钮、输入框同高;要更紧凑的筛选行显式 `size="sm"`。
   */
  size?: ControlSize;
  testId?: string;
  className?: string;
}

/**
 * 内联标签的筛选 / 操作行:控件跟随 `size`(缺省 = 上下文控件档),窄工作区自动换行;按钮文字最长 12em 再省略。
 * 与 `FilterBar` 不同:不带已选条件胶囊,标签在控件左侧(`ToolbarField`)而不是压在上方。
 */
export function Toolbar({ children, ref, testId, className = "", size: sizeProp }: ToolbarProps) {
  // 半高 2xs 不是工具栏的档:按 sm。
  const size = standardControlSize(useControlSize(sizeProp));
  return (
    <div
      ref={ref}
      data-part="toolbar"
      data-size={size}
      data-test-id={testId}
      className={`mb-3 flex flex-wrap items-center gap-2 ${BUTTON_LABEL_CAP_CLASS} ${className}`.trim()}
    >
      <SizedControls size={size}>{children}</SizedControls>
    </div>
  );
}

const FOCUSABLE = "input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])";

/** 焦点落到工具栏里第一个可用控件(切换页签 / 打开列表后让键盘用户直接筛选)。 */
export function focusToolbarStart(toolbar: HTMLElement | null): void {
  const target = toolbar?.querySelector<HTMLElement>(FOCUSABLE);
  target?.focus();
}

export interface ToolbarFieldProps {
  label: ReactNode;
  /** 控件 id;给了标签渲染为 `<label htmlFor>`,否则为 `<span>`(控件需自带 aria-label)。 */
  htmlFor?: string;
  children: ReactNode;
  className?: string;
  controlClassName?: string;
  testId?: string;
}

const FIELD_MIN_H: Record<StandardControlSize, string> = { sm: "min-h-6", md: "min-h-8", lg: "min-h-10" };

/** 工具栏里的一项:左侧小号软色标签 + 控件,高度跟随所在 Toolbar 的 size。 */
export function ToolbarField({ label, htmlFor, children, className = "", controlClassName = "", testId }: ToolbarFieldProps) {
  const size = useStandardControlSize();
  const labelClass = "shrink-0 text-caption text-ink-soft";
  return (
    <div data-part="toolbar-field" data-test-id={testId} className={`flex ${FIELD_MIN_H[size]} items-center gap-2 ${className}`.trim()}>
      {htmlFor ? (
        <label htmlFor={htmlFor} data-part="toolbar-label" className={labelClass}>
          {label}
        </label>
      ) : (
        <span data-part="toolbar-label" className={labelClass}>
          {label}
        </span>
      )}
      <div data-part="toolbar-control" className={`min-w-0 ${controlClassName}`.trim()}>
        {children}
      </div>
    </div>
  );
}
