"use client";

// FormLayout 的区内默认值(叶子模块):`Field` 只读这里,不连带 FormLayout 的栅格与吸底操作条;`form-layout` 同名再导出。

import { createContext, useContext } from "react";

/** 标签位置:`top` 上方 / `start` 左侧 / `hidden` 视觉隐藏(只给读屏,如表格单元格里表头已是标签;按 top 排布)。 */
export type FieldLabelPlacement = "top" | "start" | "hidden";

export interface FormLayoutContextValue {
  labelPlacement: FieldLabelPlacement;
}

export const FormLayoutContext = createContext<FormLayoutContextValue | null>(null);

/** Field 读取所在 FormLayout 的默认值;不在 FormLayout 内时为 null。 */
export function useFormLayout(): FormLayoutContextValue | null {
  return useContext(FormLayoutContext);
}
