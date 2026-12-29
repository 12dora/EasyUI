"use client";

import type { ReactNode } from "react";

import { useControlSize, type ControlSize } from "../control-size";
import { CONTROL_TEXT_INSET_CLASS } from "../control-class-tokens";
import { useFieldContext } from "./field-context";

export interface ControlTextProps {
  children: ReactNode;
  /** 尺寸档;缺省取所在 `Field` 的 `size`,再取最近的 `ControlSizeProvider`(Toolbar、FilterBar 已设定),都没有时 md。 */
  size?: ControlSize;
  className?: string;
  testId?: string;
}

/**
 * 各档:最小高度 = 控件高度;水平内边距取控件内文字起点(`CONTROL_TEXT_INSET_CLASS`,与 antd 适配件对齐)。
 * 类名必须是完整字面量,Tailwind 才扫得到。`2xs` 粗指针下回到 sm。
 */
const SIZE_CLASS: Readonly<Record<ControlSize, string>> = {
  "2xs": "min-h-4 text-micro pointer-coarse:min-h-6 pointer-coarse:text-body",
  sm: "min-h-6 text-body",
  md: "min-h-8 text-body",
  lg: "min-h-10 text-body-plus",
};

/**
 * 只读文字,与同行控件同一条线:占一个控件高并垂直居中,文字起点与控件内文字对齐。
 * 用于「同一列里有的行是下拉 / 输入框、有的行是固定文字」(EditableTable 的编辑器返回它,不必整列设 `cell: "display"`),
 * 长文字在里面放 `<TruncatedText>`(单行省略 + 全文浮层)。也可放进 `FormField` / `Field` 控件槽、`Toolbar` 与 `FilterBar` 行。
 */
export function ControlText({ children, size, className = "", testId }: ControlTextProps) {
  // 自身 size → 所在 Field 的 size → ControlSizeProvider → md(与控件同一顺序);不认领控件槽。
  const field = useFieldContext();
  const resolved = useControlSize(size ?? field?.size);
  return (
    <span
      data-part="control-text"
      data-size={resolved}
      data-test-id={testId}
      className={`flex min-w-0 items-center text-ink ${SIZE_CLASS[resolved]} ${CONTROL_TEXT_INSET_CLASS[resolved]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
