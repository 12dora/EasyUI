"use client";

/**
 * 控件内部要往「自己所在字段」写错误时的唯一入口(如 `FieldFilePicker` 拒绝不合规文件)。
 * `FormField` 为所包的控件提供这份上下文:字段名、当前错误、写入 / 清除错误(= `form.setFields`);
 * 不在 `FormField` 里为 null,控件需自行就地显示(不能静默丢掉)。
 * 写入的错误与服务端回填同一种:重新校验、`resetFields` 随之清掉;只收字符串(错误汇总按文字列出)。
 */

import { createContext, useContext } from "react";
import type { ReactNode } from "react";

export interface FormFieldEntity {
  /** 本字段的完整路径(Form.List 内含前缀)。 */
  readonly name: (string | number)[];
  /** 本字段当前的错误(含校验、服务端回填与 `setErrors` 写入的)。 */
  readonly errors: readonly ReactNode[];
  /** 整体替换本字段的错误;空数组即清除。 */
  setErrors(errors: string[]): void;
}

export const FormFieldEntityContext = createContext<FormFieldEntity | null>(null);

/** 所在 `FormField` 的字段实体;裸用(不在 `FormField` 里)为 null。 */
export function useFormFieldEntity(): FormFieldEntity | null {
  return useContext(FormFieldEntityContext);
}
