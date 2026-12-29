"use client";

/**
 * `FormField hidden` 登记处:哪些字段名在某个 Form 里是「只登记不渲染」的。
 * - `useServerErrors` 据此回填后的聚焦跳过隐藏字段(报错照常写进字段,不进 `unmatched`);
 * - `useFormErrorSummary` 据此:隐藏字段的报错列进汇总(标签取登记时的 `label`),滚动 / 聚焦时跳过它。
 * 键是 Form 底层 store 的 `getFieldsError` 函数:`Form.useForm()` 返回的实例与 `FormField` 拿到的字段上下文是两个展开出来的对象,
 * 但方法引用相同;store 随 Form 卸载回收,登记处跟着回收。
 */

import { useEffect } from "react";

type NamePath = ReadonlyArray<string | number>;

/** 能认出同一个 Form 的最小形状。 */
interface FormIdentity {
  getFieldsError: object;
}

interface Entry {
  count: number;
  label?: string;
}

const registry = new WeakMap<object, Map<string, Entry>>();

const keyOf = (path: NamePath) => JSON.stringify(path.map(String));

function mark(form: FormIdentity, path: NamePath, label: string | undefined): () => void {
  const key = keyOf(path);
  const entries = registry.get(form.getFieldsError) ?? new Map<string, Entry>();
  registry.set(form.getFieldsError, entries);
  const current = entries.get(key);
  entries.set(key, { count: (current?.count ?? 0) + 1, label: label ?? current?.label });
  return () => {
    const entry = entries.get(key);
    if (!entry) return;
    if (entry.count > 1) entries.set(key, { ...entry, count: entry.count - 1 });
    else entries.delete(key);
  };
}

/** 该路径在这个 Form 里是否由 `FormField hidden` 登记(且仍挂载)。 */
export function isHiddenField(form: FormIdentity, path: NamePath): boolean {
  return registry.get(form.getFieldsError)?.has(keyOf(path)) ?? false;
}

/** 隐藏字段登记时给的标签(汇总条目用);没给为 undefined。 */
export function hiddenFieldLabel(form: FormIdentity, path: NamePath): string | undefined {
  return registry.get(form.getFieldsError)?.get(keyOf(path))?.label;
}

/** `FormField hidden` 的渲染函数里挂这个:挂载期间登记、卸载撤销。不渲染任何 DOM。 */
export function HiddenFieldMark({ form, path, label }: { form: FormIdentity; path: NamePath; label?: string }): null {
  const key = keyOf(path);
  useEffect(() => mark(form, JSON.parse(key) as NamePath, label), [form, key, label]);
  return null;
}
