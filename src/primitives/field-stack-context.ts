"use client";

/**
 * `FieldStackRow` → 行内 Field 的连线:行的可见标签替代 Field 自己的标签。
 * 行内的 Field / FormField 没写 `label` 时,控件登记的 id 同时报给行(行标签的 `htmlFor` 指过去),
 * 不可被 `<label for>` 关联的控件经 `labelId` 走 `aria-labelledby`。Field 在自己的子树里把它清空,只有最近一层接上。
 */

import { createContext, useContext, useEffect, useLayoutEffect } from "react";

import type { FieldClaimOptions } from "./field-context";

export interface FieldStackRowContextValue {
  /** 行标签元素的 id。 */
  labelId: string;
  /** 控件登记实际 id;返回注销函数。 */
  claim: (id: string, options?: FieldClaimOptions) => () => void;
}

const FieldStackRowContext = createContext<FieldStackRowContextValue | null>(null);

/** FieldStackRow 提供;Field 以 `null` 切断,不穿进更深的 Field。 */
export const FieldStackRowProvider = FieldStackRowContext.Provider;

export function useFieldStackRow(): FieldStackRowContextValue | null {
  return useContext(FieldStackRowContext);
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * 行内 Field 的兜底登记:控件自己不登记(原生 `<input>`、裸 antd 控件,id 由 Field 直接写上)时,
 * 把 Field 预期的控件 id 报给行,行标签照样指向它。`id` 为 undefined(已有控件登记、或不在行里)时不登记。
 */
export function useRowFallbackClaim(row: FieldStackRowContextValue | null, id: string | undefined): void {
  useIsomorphicLayoutEffect(() => (row && id ? row.claim(id) : undefined), [row, id]);
}
