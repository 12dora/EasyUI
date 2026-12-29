"use client";

/**
 * 服务端字段报错回填 antd Form:`setErrors(apiErrors)` → `form.setFields`,滚到并聚焦第一个出错字段。
 *
 *   const [form] = Form.useForm();
 *   const serverErrors = useServerErrors(form);
 *   async function save(values) {
 *     const result = await api.save(values);
 *     if (result.fieldErrors) serverErrors.setErrors(result.fieldErrors);
 *   }
 *
 * - 两种形状:`[{ field: "items.0.qty" | ["items", 0, "qty"], message }]` 或 `{ "items[0].qty": "数量超出库存" }`;
 *   字符串路径按 `.` / `[n]` 拆开,纯数字段转成下标。
 * - 再次回填时先清掉上一轮仍在的服务端错误;回填后滚到并聚焦表单顺序里第一个出错字段。
 * - 用户改动字段(按字段的 `validateTrigger`,缺省 onChange)或再次提交时,FormField 重新校验(无规则的字段也是),
 *   服务端错误随之清掉,不必手动 `clear()`;`clear()` 用于「不重新提交也要撤掉」的场合(如取消编辑)。
 * - 任何调用时机都可以:事件回调、`await` 之后、`useEffect`(如 `useActionState` 的结果)。FormField 读的是
 *   字段实体自己的 meta,写入后实体自己重渲染,不依赖 antd 的状态缓存;Form.List 插行 / 移行后错误跟着行走。
 * - 表单里没有登记的字段(服务端返回了界面未渲染的字段)不写入,作为 `unmatched` 返回,由宿主放进表单顶部提示。
 *   `FormField hidden` 登记的字段是已登记字段:报错只写进字段(`useFormErrorSummary` 的汇总据此列出它),不在 `unmatched` 里重复;
 *   它没有行内位置,回填后的滚动 / 聚焦跳过它,落在第一个可见出错字段。
 */

import type { FormInstance } from "antd";
import { useCallback, useMemo, useRef } from "react";

import { useMotion, type MotionProp } from "../motion-policy";
import { firstVisibleField, scrollToErrorField } from "./form-field-failure";

export type ServerFieldPath = string | ReadonlyArray<string | number>;

export interface ServerFieldError {
  field: ServerFieldPath;
  message: string;
}

/** 列表形或「路径 → 文案」的对象形。 */
export type ServerFieldErrors = ReadonlyArray<ServerFieldError> | Readonly<Record<string, string>>;

export interface UseServerErrorsOptions {
  /** 回填后滚到并聚焦第一个出错字段;缺省 true。 */
  focus?: boolean;
  /** 滚动动效覆盖;`"none"`、MotionPolicy `none` 或系统减少动态时瞬移。 */
  motion?: MotionProp;
}

export interface ServerErrorsResult {
  /** 表单里没有登记对应字段的报错(原样返回;`FormField hidden` 是已登记字段,不在此列)。 */
  unmatched: ServerFieldError[];
}

export interface ServerErrorsController {
  setErrors(errors: ServerFieldErrors): ServerErrorsResult;
  /** 清掉本 hook 写入、仍显示着的服务端错误(Form.List 删行 / 移行后同样认得)。 */
  clear(): void;
}

type FieldPath = (string | number)[];

const SEGMENT = /[^.[\]]+/g;

/** `"items[0].qty"` / `"items.0.qty"` → `["items", 0, "qty"]`;数组原样复制。 */
export function serverFieldPath(field: ServerFieldPath): FieldPath {
  if (typeof field !== "string") return [...field];
  return (field.match(SEGMENT) ?? []).map((part) => (/^\d+$/.test(part) ? Number(part) : part));
}

function toList(errors: ServerFieldErrors): ServerFieldError[] {
  if (Array.isArray(errors)) return [...(errors as ReadonlyArray<ServerFieldError>)];
  return Object.entries(errors as Record<string, string>).map(([field, message]) => ({ field, message }));
}

const keyOf = (path: FieldPath) => JSON.stringify(path.map(String));

/** 同一字段的多条报错合成一项,保持服务端顺序。 */
function groupByField(errors: ServerFieldError[]): Map<string, { messages: string[]; source: ServerFieldError[] }> {
  const grouped = new Map<string, { messages: string[]; source: ServerFieldError[] }>();
  for (const error of errors) {
    const key = keyOf(serverFieldPath(error.field));
    const entry = grouped.get(key) ?? { messages: [], source: [] };
    entry.messages.push(error.message);
    entry.source.push(error);
    grouped.set(key, entry);
  }
  return grouped;
}

/** 已登记字段:键 → antd 里的实际路径(下标是数字还是字符串以表单为准,setFields 按全等匹配);按登记顺序 ≈ 表单顺序。 */
function registeredPaths(form: FormInstance): Map<string, FieldPath> {
  return new Map(form.getFieldsError().map((entry) => [keyOf(entry.name), entry.name] as const));
}

export function useServerErrors(form: FormInstance, options: UseServerErrorsOptions = {}): ServerErrorsController {
  const { focus = true, motion } = options;
  const reduced = useMotion("navigation", motion) === null;
  // 本 hook 写入的错误数组。antd 原样保存这个数组,按引用认:Form.List 删行 / 移行后跟着字段走,
  // 字段重新校验后换成新数组(不再是服务端错误,不清)。
  const writtenRef = useRef(new WeakSet<ReadonlyArray<unknown>>());

  /** 仍显示着本 hook 写入错误的字段。 */
  const stalePaths = useCallback(
    (): FieldPath[] => form.getFieldsError().filter((entry) => writtenRef.current.has(entry.errors)).map((entry) => entry.name),
    [form],
  );

  const clear = useCallback(() => {
    const stale = stalePaths();
    writtenRef.current = new WeakSet();
    if (stale.length > 0) form.setFields(stale.map((name) => ({ name, errors: [] })));
  }, [form, stalePaths]);

  const setErrors = useCallback(
    (errors: ServerFieldErrors): ServerErrorsResult => {
      const known = registeredPaths(form);
      const order = [...known.keys()];
      const unmatched: ServerFieldError[] = [];
      const written = new Map<string, { name: FieldPath; errors: string[] }>();
      for (const [key, entry] of groupByField(toList(errors))) {
        const path = known.get(key);
        if (path) written.set(key, { name: path, errors: entry.messages });
        if (!path) unmatched.push(...entry.source);
      }
      // 上一轮仍在、这一轮没再报的清掉;同一次 setFields 写入,FormField 读到的就是最终结果。
      const cleared = stalePaths()
        .filter((name) => !written.has(keyOf(name)))
        .map((name) => ({ name, errors: [] as string[] }));
      writtenRef.current = new WeakSet(written.size > 0 ? [...written.values()].map((field) => field.errors) : []);
      const fields = [...written.entries()].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b)).map(([, field]) => field);
      if (cleared.length + fields.length > 0) form.setFields([...cleared, ...fields]);
      const target = firstVisibleField(form, fields);
      if (focus && target) scrollToErrorField(form, target.name, reduced);
      return { unmatched };
    },
    [focus, form, reduced, stalePaths],
  );

  return useMemo(() => ({ setErrors, clear }), [setErrors, clear]);
}
