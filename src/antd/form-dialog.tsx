"use client";

import { Dialog, type DialogSize } from "../primitives/dialog";
import { FormOverlayBody, FormOverlayFooter, useFormOverlay, type FormOverlayProps } from "./form-overlay";

export interface FormDialogProps<V extends object> extends FormOverlayProps<V> {
  /** 宽度档位,缺省 sm(28rem,单列);字段较多时 md(36rem)。更多字段用 `FormSlideOver`。 */
  size?: Extract<DialogSize, "sm" | "md">;
}

/**
 * 紧凑的居中表单对话框,给 ≤ 3 个短字段的动作(「导出单据」「登记备注」之类):不开整高侧滑窗。
 * 表单行为、库自有底栏、`mode` 标题推导、关闭确认、报错落点都与 `FormSlideOver` 一致。
 */
export function FormDialog<V extends object>(props: FormDialogProps<V>) {
  const state = useFormOverlay(props);
  const { texts, submit, guarded } = state;
  return (
    <>
      <Dialog
        open={props.open}
        onClose={guarded.requestClose}
        title={texts.title}
        size={props.size ?? "sm"}
        busy={submit.busy}
        locale={props.locale}
        footer={<FormOverlayFooter props={props} state={state} />}
        testId={props.testId}
      >
        {props.description ? <div className="text-body text-ink-soft">{props.description}</div> : null}
        <FormOverlayBody props={props} state={state} />
      </Dialog>
      {guarded.dialog}
    </>
  );
}
