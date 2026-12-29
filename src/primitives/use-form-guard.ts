"use client";

/**
 * 表单提交守卫 —— 把「有草稿 / 正在上传」统一成一件事:
 * 离开要确认(登记进未保存守卫),上传未完成不能提交。
 *
 * 接线:只接 `<Button blockedReason={blockedReason}>`。Button 自己会拦点击、阻止隐式提交并 toast 播报原因;
 * 不要同时传 `disabled={!canSubmit}` —— Button 在 disabled 时忽略 blockedReason,原因就永远说不出来。
 * busyReason 为空串视同缺失:blockedReason 返回 undefined(绝不返回 ""),此时只能靠 `canSubmit` 拦提交。
 * 没有 `<UnsavedChangesProvider>` 时不登记离开确认,但提交阻断照常生效。
 */

import { useOptionalUnsavedChanges, type UnsavedChangesOptions } from "./unsaved-changes";

/**
 * 离开确认的登记选项(同 `useUnsavedChanges` 的 options):页面的「保存并离开」`save` / `saveLabel`、
 * `discard: false`、确认框标题 / 说明 `title` / `description`。一个页面的表单只登记一次 —— 另用 `useUnsavedChanges` 再登记一个没有 `save` 的来源,
 * 确认框就不会给第三动作(所有脏来源都能保存才给)。
 */
interface FormGuardLeave {
  leave?: UnsavedChangesOptions;
}

/** busy 一旦传入就必须给 busyReason,避免宿主只接 blockedReason 时提交按钮仍可点。 */
export type FormGuardOptions = FormGuardLeave &
  (
    | { dirty: boolean; busy?: false }
    | {
        dirty: boolean;
        /** 有进行中的任务(如附件上传):离开要确认,且暂不能提交。 */
        busy: boolean;
        /** busy 时给提交按钮的阻断说明,例:「附件上传中」。 */
        busyReason: string;
      }
  );

export interface FormGuardState {
  canSubmit: boolean;
  blockedReason: string | undefined;
}

export function useFormGuard(options: FormGuardOptions): FormGuardState {
  const busy = options.busy === true;
  // 空串当作没给:"" 会让 Button 误判为未阻断,也没有可播报的内容。
  const busyReason = "busyReason" in options && options.busyReason ? options.busyReason : undefined;
  // 上传中即使字段没改,离开也会丢掉进行中的文件,所以同样要问。
  useOptionalUnsavedChanges(options.dirty || busy, options.leave);
  return { canSubmit: !busy, blockedReason: busy ? busyReason : undefined };
}
