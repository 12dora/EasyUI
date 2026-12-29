"use client";

/**
 * 组件默认文案的统一取值:库内 `*_LABEL_CATALOG` 按 组件 `locale` → `UiLocaleProvider` → 缺省语言 取一份,
 * 宿主 `labels` 逐键覆盖(值为 `undefined` 的键不覆盖,`""` 照常覆盖)。
 */

import { useMemo, useRef } from "react";
import { defaultLabelsOf, mergeLabels, resolveUiLocale, type BilingualLabels, type UiLocale } from "./label-locale";
import { useUiLocale } from "./ui-locale";

type LabelOverrides<T> = Partial<T> | null | undefined;

/** 键集合相同且每个值 `Object.is` 相等。 */
function shallowEqual<T extends object>(a: LabelOverrides<T>, b: LabelOverrides<T>): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a) as (keyof T)[];
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && Object.is(a[key], b[key]));
}

/**
 * 宿主多半传内联字面量(每次渲染新对象):与上一次浅相等时沿用上一次的对象,
 * 让下游按身份比较的 memo / useMemo 不失效。库内取文案的 hook 共用。
 */
export function useShallowStableLabels<T extends object>(labels: LabelOverrides<T>): LabelOverrides<T> {
  const ref = useRef(labels);
  if (!shallowEqual(ref.current, labels)) ref.current = labels;
  return ref.current;
}

/** 组件内取文案:`labels` 可缺省、可只给部分键。目录 / 语言不变且 `labels` 浅相等时返回同一个对象。 */
export function useDefaultLabels<T extends object>(
  catalog: BilingualLabels<T>,
  labels?: Partial<T> | null,
  locale?: string | null,
  fallback: UiLocale = "zh-CN",
): T {
  const resolved = resolveUiLocale(locale, useUiLocale(), fallback);
  const stable = useShallowStableLabels(labels);
  return useMemo(() => mergeLabels(defaultLabelsOf(catalog, resolved), stable), [catalog, resolved, stable]);
}
