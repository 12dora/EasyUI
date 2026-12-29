"use client";

import { SlideOver, type SlideOverProps } from "../primitives/slide-over";
import { FormOverlayBody, FormOverlayFooter, useFormOverlay, type FormOverlayProps } from "./form-overlay";
import { useFewFieldsHint } from "./form-overlay-hint";

export type { FormSlideOverSaved } from "./form-slide-over-submit";
export type { FormSlideOverLabels } from "./form-slide-over-labels";
export type { FormOverlayMode } from "./form-overlay-mode";

export interface FormSlideOverProps<V extends object> extends FormOverlayProps<V> {
  /**
   * 宽度档位,缺省 md:sm 28rem(1 列)、md 36rem(2 列)、lg 42rem(≈ 3 列,正文出现常规滚动条时 2 列)、xl 46rem(3 列)、2xl 60rem(4 列,带明细表);
   * 按表单的栏数选,见 UI-RULES「抽屉 / 对话框」。≤ 2 个字段的短动作改用 `FormDialog`。
   */
  size?: SlideOverProps["size"];
}

/**
 * 新增 / 编辑用的右侧滑窗表单(antd Form + SlideOver + 库自有底栏「取消 / 保存」):
 * 每次打开把表单重置为 `initialValues`、清掉报错(StrictMode 双挂载下同样成立);保存中不可关、不可重复提交;有改动时关闭(×、Esc、遮罩、取消)先问是否放弃;
 * 保存失败的原因放在表单顶部(指向本表单字段的服务端错误挂到该字段上);成功后提示并关闭,或按返回值留下。
 * `mode` 决定标题动词与主按钮(create 新建 / edit 编辑 / action 动词两用)。正文只有 1–2 个字段时开发期提示改用 `FormDialog`。
 */
export function FormSlideOver<V extends object>(props: FormSlideOverProps<V>) {
  const state = useFormOverlay(props);
  const { texts, submit, guard, guarded } = state;
  const bodyRef = useFewFieldsHint(texts.title);
  return (
    <>
      <SlideOver
        open={props.open}
        onClose={props.onClose}
        locale={props.locale}
        confirmClose={guard}
        label={texts.title}
        title={texts.title}
        description={props.description}
        size={props.size ?? "md"}
        busy={submit.busy}
        footer={<FormOverlayFooter props={props} state={state} />}
        testId={props.testId}
      >
        <FormOverlayBody props={props} state={state} bodyRef={bodyRef} />
      </SlideOver>
      {guarded.dialog}
    </>
  );
}
