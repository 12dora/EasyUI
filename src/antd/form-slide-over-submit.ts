"use client";

/**
 * FormSlideOver 的提交状态:同步闸门防连点、失败文案落点(字段 / 顶部)、成功提示与去向。
 * 拆出来只为控制文件与函数体量;不单独导出。
 */

import type { FormInstance } from "antd";
import { useRef, useState } from "react";

import { errorMessageOf, type ErrorCopy } from "../errors/error-message";
import { readErrorInfo } from "../errors/error-info";
import { toast, type ToastAction } from "../toast";
import type { ServerErrorsController } from "./form-field-server-errors";

/** 保存成功时 `onSubmit` 可返回的结果:覆盖缺省提示与保存后的去向。 */
export interface FormSlideOverSaved {
  /** 提示文案;null = 不提示(如没有改动直接关闭)。缺省用 `savedMessage`。 */
  message?: string | null;
  /** 提示色调,缺省 success(如「金额未变」用 info)。 */
  tone?: "success" | "info" | "warning";
  action?: ToastAction;
  /** `close`(缺省)关闭;`stay` 留在原处接着看 / 改(如存草稿后再提交)。 */
  then?: "close" | "stay";
}

export interface SubmitArgs<V extends object> {
  form: FormInstance<V>;
  onSubmit: (values: V) => Promise<FormSlideOverSaved | void>;
  onClose: () => void;
  savedMessage: string | null;
  errorCopy: ErrorCopy;
  fieldOf?: (field: string) => string;
  errorFor?: (cause: unknown, form: FormInstance<V>) => string | null | undefined;
  serverErrors: ServerErrorsController;
}

/**
 * 失败落点:宿主 `errorFor` 优先(字符串放顶部,null = 已自行处理);否则按 `errorCopy` 出文案,
 * 错误指向本表单已登记的字段时挂到该字段上(不再放顶部),主动取消不提示。
 */
function failureText<V extends object>(cause: unknown, args: SubmitArgs<V>): string | null {
  const custom = args.errorFor?.(cause, args.form);
  if (custom !== undefined) return custom;
  const message = errorMessageOf(cause, args.errorCopy);
  if (message === "") return null;
  const field = readErrorInfo(cause, args.errorCopy).field;
  if (field === null) return message;
  const { unmatched } = args.serverErrors.setErrors({ [args.fieldOf?.(field) ?? field]: message });
  return unmatched.length > 0 ? message : null;
}

function announce(saved: FormSlideOverSaved | void, savedMessage: string | null): void {
  const message = saved && saved.message !== undefined ? saved.message : savedMessage;
  if (message === null) return;
  toast[saved?.tone ?? "success"](message, saved?.action ? { action: saved.action } : undefined);
}

export interface SubmitState<V extends object> {
  busy: boolean;
  error: string | null;
  dirty: boolean;
  setError: (message: string | null) => void;
  setDirty: (dirty: boolean) => void;
  finish: (values: V) => Promise<void>;
  reset: () => void;
}

/** `submitting` 是同步闸门:同一帧连点两次只发一次请求(`busy` 是状态,下一次渲染才生效)。 */
export function useFormSubmit<V extends object>(args: SubmitArgs<V>): SubmitState<V> {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const submitting = useRef(false);
  const finish = async (values: V) => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    let saved: FormSlideOverSaved | void;
    try {
      saved = await args.onSubmit(values);
    } catch (cause) {
      submitting.current = false;
      setBusy(false);
      setError(failureText(cause, args));
      return;
    }
    submitting.current = false;
    setBusy(false);
    setDirty(false);
    announce(saved, args.savedMessage);
    if ((saved?.then ?? "close") === "close") args.onClose();
  };
  // 闸门在两条出口都已放开;保存中滑窗关不掉,重开时不会遇到半途的提交。
  const reset = () => {
    setBusy(false);
    setError(null);
    setDirty(false);
  };
  return { busy, error, dirty, setError, setDirty, finish, reset };
}
