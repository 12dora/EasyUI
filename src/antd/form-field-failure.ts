"use client";

/**
 * 校验失败后的「汇总 + 滚动聚焦」,库里唯一的一套(`useServerErrors` 的回填聚焦也走这里的 `scrollToErrorField`)。
 *
 *   const [form] = Form.useForm();
 *   const failure = useFormErrorSummary(form);
 *   <FormErrorSummary title="请修正以下问题" {...failure.summaryProps} />
 *   <Form form={form} onFinishFailed={failure.onFinishFailed} onFieldsChange={failure.onFieldsChange}>…</Form>
 *
 * - 不要再给 Form 写 `scrollToFirstError`:antd 按表单顺序滚向第一个出错字段,若它是 `FormField hidden`(没有 DOM)
 *   就是空操作,后面真正可见的出错字段也被跳过。`onFinishFailed` 改为跳过隐藏字段,落在第一个可见出错字段。
 * - 汇总列出全部出错字段:可见字段点一项滚到并聚焦它;隐藏字段没有控件可去,条目是纯文字,标签取 `FormField hidden` 的 `label`。
 * - 服务端回填(`useServerErrors(form).setErrors`)之后调用 `show()` 把当时的全部错误(含隐藏字段)列出来。
 */

import type { FormInstance } from "antd";
import { useCallback, useMemo, useState } from "react";

import { useMotion, type MotionProp } from "../motion-policy";
import type { FormErrorSummaryItem } from "../primitives/form-error-summary";
import { hiddenFieldLabel, isHiddenField } from "./form-field-hidden";

type FieldPath = ReadonlyArray<string | number>;

/** 表单顺序里第一个可见(非 `FormField hidden`)的字段;全是隐藏字段时为 undefined。 */
export function firstVisibleField<T extends { name: FieldPath }>(form: FormInstance, fields: ReadonlyArray<T>): T | undefined {
  return fields.find((field) => !isHiddenField(form, field.name));
}

/** 滚到并聚焦一个出错字段;`reduced` = 瞬移(无动效)。 */
export function scrollToErrorField(form: FormInstance, name: FieldPath, reduced: boolean): void {
  form.scrollToField(name as (string | number)[], { focus: true, block: "center", behavior: reduced ? "auto" : "smooth" });
}

/**
 * 当前全部出错字段 → 汇总条目(表单顺序),库里唯一的一套条目构造(`StepsForm` 每步汇总同用)。
 * 可见字段的条目点击滚到并聚焦它;隐藏字段没有控件可去,条目是纯文字。
 * 隐藏字段的 `label` 只在文案里还没带字段名时当前缀(默认文案「${label}为必填项」已含,再加前缀就重复了)。
 */
export function formErrorSummaryItems(form: FormInstance): FormErrorSummaryItem[] {
  return form
    .getFieldsError()
    .filter((entry) => entry.errors.length > 0)
    .map((entry) => {
      const message = String(entry.errors[0]);
      if (!isHiddenField(form, entry.name)) return { message, onSelect: (reduced: boolean) => scrollToErrorField(form, entry.name, reduced) };
      const label = hiddenFieldLabel(form, entry.name);
      return { label: label && !message.includes(label) ? label : undefined, message };
    });
}

/** 此刻是否有可见的出错字段(有 = 提交失败后焦点归它,汇总标题不抢)。 */
function hasVisibleError(form: FormInstance): boolean {
  return firstVisibleField(form, form.getFieldsError().filter((entry) => entry.errors.length > 0)) !== undefined;
}

export interface UseFormErrorSummaryOptions {
  /** 提交失败后滚到并聚焦第一个可见出错字段;缺省 true。 */
  focus?: boolean;
  /** 滚动动效覆盖;`"none"`、MotionPolicy `none` 或系统减少动态时瞬移。 */
  motion?: MotionProp;
}

export interface FormErrorSummaryController {
  /**
   * 直接展开到 `FormErrorSummary`:条目、重新聚焦标题的键,以及 `autoFocus`。
   * `autoFocus` 逐次提交算:`focus` 开着且这一轮真有可见出错字段获得了焦点时为 false(焦点归字段,标题不抢);
   * 只有隐藏字段出错(没有字段可去)时为 true,焦点落到汇总标题,读屏与键盘用户才知道提交失败了。
   */
  summaryProps: { errors: FormErrorSummaryItem[]; focusKey: number; autoFocus: boolean };
  /** 接到 antd `Form` 的 `onFinishFailed`。 */
  onFinishFailed: (info: { errorFields: ReadonlyArray<{ name: FieldPath }> }) => void;
  /** 接到 antd `Form` 的 `onFieldsChange`:改对的字段从汇总里消失(没出过汇总时不动)。 */
  onFieldsChange: () => void;
  /** 列出此刻的全部错误并让汇总重新聚焦(服务端回填之后调用)。 */
  show: () => void;
  /** 收起汇总。 */
  hide: () => void;
}

interface SummaryState {
  items: FormErrorSummaryItem[];
  attempt: number;
  /** 这一轮是否有可见字段拿到焦点。 */
  fieldFocused: boolean;
}

const EMPTY: FormErrorSummaryItem[] = [];

export function useFormErrorSummary(form: FormInstance, options: UseFormErrorSummaryOptions = {}): FormErrorSummaryController {
  const { focus = true, motion } = options;
  const reduced = useMotion("navigation", motion) === null;
  const [state, setState] = useState<SummaryState | null>(null);

  const show = useCallback(() => {
    const fieldFocused = focus && hasVisibleError(form);
    setState((prev) => ({ items: formErrorSummaryItems(form), attempt: (prev?.attempt ?? 0) + 1, fieldFocused }));
  }, [focus, form]);
  const onFieldsChange = useCallback(() => {
    setState((prev) => (prev ? { ...prev, items: formErrorSummaryItems(form) } : prev));
  }, [form]);
  const hide = useCallback(() => setState(null), []);
  const onFinishFailed = useCallback(
    (info: { errorFields: ReadonlyArray<{ name: FieldPath }> }) => {
      show();
      const target = firstVisibleField(form, info.errorFields);
      if (focus && target) scrollToErrorField(form, target.name, reduced);
    },
    [focus, form, reduced, show],
  );

  const summaryProps = useMemo(
    () => ({ errors: state?.items ?? EMPTY, focusKey: state?.attempt ?? 0, autoFocus: !state?.fieldFocused }),
    [state],
  );
  return useMemo(() => ({ summaryProps, onFinishFailed, onFieldsChange, show, hide }), [summaryProps, onFinishFailed, onFieldsChange, show, hide]);
}
