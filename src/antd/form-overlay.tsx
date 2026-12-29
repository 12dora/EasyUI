"use client";

/**
 * FormSlideOver / FormDialog 共用的表单壳:提交状态、关闭确认、每次打开重置、顶部报错 + antd Form、库自有底栏。
 * 两个浮层只在外框(侧滑 / 居中对话框)上不同,表单行为一份。拆出来只为不重复;宿主用 `FormSlideOver` / `FormDialog`。
 */

import type { FormInstance, FormProps } from "antd";
import { useId, useLayoutEffect, useState, type ReactNode } from "react";

import type { ErrorCopy } from "../errors/error-message";
import type { UiLocale } from "../label-locale";
import { DialogFormActions } from "../primitives/action-row";
import { InlineNotice } from "../primitives/inline-notice";
import { useGuardedClose, type GuardedClose, type GuardedCloseOptions } from "../primitives/slide-over";
import { partId } from "../primitives/test-id";
import { useDefaultLabels } from "../use-default-labels";
import { Form } from "./form-store";
import { formOverlayTexts, type FormOverlayMode, type FormOverlayTexts } from "./form-overlay-mode";
import { useServerErrors } from "./form-field-server-errors";
import { FORM_SLIDE_OVER_LABEL_CATALOG, type FormSlideOverLabels } from "./form-slide-over-labels";
import { useFormSubmit, type FormSlideOverSaved, type SubmitState } from "./form-slide-over-submit";

export interface FormOverlayProps<V extends object> {
  open: boolean;
  onClose: () => void;
  /**
   * 标题。`mode="create" | "edit"` 时是**对象名**(「术语」→「新建术语」/「编辑术语」);`mode="action"` 时是动作(「生成催款函」),
   * 同时作主按钮;不传 `mode` 时原样作标题(显式覆盖)。
   */
  title: string;
  /** 用途,决定标题前缀与主按钮缺省文案,见 `FormOverlayMode`。 */
  mode?: FormOverlayMode;
  /** 标题下的一行说明(如所属单据)。 */
  description?: ReactNode;
  form: FormInstance<V>;
  initialValues?: Partial<V>;
  /**
   * 保存:调接口并作废缓存;失败抛出(文案放表单顶部,或挂到出错字段上)。
   * 成功后按返回值提示并关闭 / 留下;没有改动想直接关闭且不提示时返回 `{ message: null }`。
   */
  onSubmit: (values: V) => Promise<FormSlideOverSaved | void>;
  /** 字段变动(联动清空、草稿等);本组件的报错清除与改动标记照常。 */
  onValuesChange?: (changed: Partial<V>, all: V) => void;
  onFinishFailed?: FormProps<V>["onFinishFailed"];
  /** 主按钮文案,优先于 `mode` 推导;「取消」的样式由库定,宿主只能改文字。 */
  submitLabel?: string;
  cancelLabel?: string;
  /** 保存成功的提示,缺省「已保存」;null = 不提示(宿主自己显示结果)。 */
  savedMessage?: string | null;
  /** 错误 → 文案(`errorMessageOf` 同一套);缺省只有兜底「保存失败，稍后重试」。 */
  errorCopy?: ErrorCopy;
  /** 服务端字段名 → 表单字段名(点分),如去掉接口加的前缀。 */
  fieldOf?: (field: string) => string;
  /** 自定义失败去向:字符串放顶部,null 表示已自行处理,undefined 走缺省。 */
  errorFor?: (cause: unknown, form: FormInstance<V>) => string | null | undefined;
  /** 表单之外的改动(如已选未传的文件):为 true 时关闭同样先问。 */
  dirty?: boolean;
  /** 关闭确认的文案覆盖(缺省「放弃未保存的修改？」)。 */
  closeGuard?: Omit<GuardedCloseOptions, "when" | "locale">;
  /** 只读:字段全部禁用,提交按钮仍按 `submitDisabled` / `submitBlockedReason`。 */
  readOnly?: boolean;
  submitDisabled?: boolean;
  /** 提交暂不可用的原因(点击时提示,按钮保持可聚焦)。 */
  submitBlockedReason?: string;
  /** 底栏左侧附加内容(如「保存后继续新建」开关)。 */
  footerStart?: ReactNode;
  labels?: Partial<FormSlideOverLabels>;
  locale?: UiLocale;
  /** 根 test id;报错 `-error`,底栏 `-footer`,按钮 `-footer-cancel` / `-footer-submit`;也是 antd Form 的 `name`。 */
  testId?: string;
  children: ReactNode;
}

/** 每次打开:重置报错、改动标记与提交状态,并换一个新表单(渲染期调整状态,不用 effect;退场动画里表单保持原样)。 */
function useOpenGeneration(open: boolean, reset: () => void): number {
  const [wasOpen, setWasOpen] = useState(open);
  const [generation, setGeneration] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      reset();
      setGeneration((value) => value + 1);
    }
  }
  return generation;
}

/**
 * 每次打开(换代)把表单重置为当前 `initialValues`(含字段自己的 initialValue,改动标记一并清掉)。
 * 不用 antd 的 `clearOnDestroy`:React StrictMode 开发期的「卸载 → 重挂」会清空 store,而 `initialValues`
 * 只在 Form 首次挂载时写入,重挂后不再补 —— 表单带着空值提交。layout 阶段重置,打开的第一帧就是初始值。
 */
function useResetOnOpen(form: FormInstance, open: boolean, generation: number): void {
  useLayoutEffect(() => {
    if (open) form.resetFields();
  }, [form, open, generation]);
}

export interface FormOverlayState<V extends object> {
  text: FormSlideOverLabels;
  /** 按 mode 推导后的标题与主按钮。 */
  texts: FormOverlayTexts;
  submit: SubmitState<V>;
  generation: number;
  guard: GuardedCloseOptions;
  guarded: GuardedClose;
  fallbackName: string;
}

export function useFormOverlay<V extends object>(props: FormOverlayProps<V>): FormOverlayState<V> {
  const text = useDefaultLabels(FORM_SLIDE_OVER_LABEL_CATALOG, props.labels, props.locale);
  const fallbackName = useId();
  const serverErrors = useServerErrors(props.form);
  const submit = useFormSubmit<V>({
    form: props.form,
    onSubmit: props.onSubmit,
    onClose: props.onClose,
    savedMessage: props.savedMessage === undefined ? text.saved : props.savedMessage,
    errorCopy: props.errorCopy ?? { fallback: text.failed },
    fieldOf: props.fieldOf,
    errorFor: props.errorFor,
    serverErrors,
  });
  const generation = useOpenGeneration(props.open, submit.reset);
  useResetOnOpen(props.form, props.open, generation);
  const guard: GuardedCloseOptions = { ...props.closeGuard, when: submit.dirty || Boolean(props.dirty), locale: props.locale };
  const guarded = useGuardedClose(props.onClose, guard);
  const texts = formOverlayTexts(props.mode, props.title, text, props.submitLabel);
  return { text, texts, submit, generation, guard, guarded, fallbackName };
}

/**
 * 库自有底栏:「取消」恒为文字按钮(ghost)、主按钮恒在最右(primary),宿主只给文案与处理函数。
 * 与 `DialogFormActions` 同一份实现;不接受按钮样式类参数。
 */
export function FormOverlayFooter<V extends object>({ props, state }: { props: FormOverlayProps<V>; state: FormOverlayState<V> }) {
  const actions = (
    <DialogFormActions
      cancelLabel={props.cancelLabel ?? state.text.cancel}
      submitLabel={state.texts.submit}
      onCancel={state.guarded.requestClose}
      onSubmit={() => props.form.submit()}
      busy={state.submit.busy}
      blockedReason={props.submitBlockedReason}
      submitButtonProps={props.submitDisabled ? { disabled: true } : undefined}
      testId={partId(props.testId, "footer")}
    />
  );
  if (!props.footerStart) return actions;
  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <div className="mr-auto min-w-0">{props.footerStart}</div>
      {actions}
    </div>
  );
}

/** 正文:顶部报错 + antd Form(纵向标签、保存中整体禁用、改字段清报错并标记改动)。 */
export function FormOverlayBody<V extends object>({ props, state, bodyRef }: { props: FormOverlayProps<V>; state: FormOverlayState<V>; bodyRef?: (node: HTMLDivElement | null) => void }) {
  const { form, testId, onValuesChange } = props;
  const { submit } = state;
  return (
    <div className="ui-stack" ref={bodyRef}>
      {submit.error ? <InlineNotice tone="error" message={submit.error} testId={partId(testId, "error")} /> : null}
      <Form<V>
        key={state.generation}
        form={form}
        name={testId ?? state.fallbackName}
        layout="vertical"
        disabled={submit.busy || props.readOnly}
        initialValues={props.initialValues}
        scrollToFirstError={{ block: "center" }}
        onFinish={(values) => void submit.finish(values)}
        onFinishFailed={props.onFinishFailed}
        onValuesChange={(changed, all) => {
          submit.setError(null);
          submit.setDirty(form.isFieldsTouched());
          onValuesChange?.(changed, all);
        }}
      >
        {props.children}
      </Form>
    </div>
  );
}
