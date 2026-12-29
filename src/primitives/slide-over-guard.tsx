"use client";

/**
 * 关闭前确认 —— 承载表单的 SlideOver(以及宿主自己的「取消」按钮)关之前先问一句「放弃未保存的修改？」。
 *
 * 与页面离开守卫(`UnsavedChangesProvider`)同一个确认框 `UnsavedChangesDialog`、同一份文案目录
 * `UNSAVED_CHANGES_LABEL_CATALOG`:外观、安全默认(Esc / × / 遮罩 = 继续编辑,预选中「继续编辑」)都一致。
 * 区别只在出口:这里只守「关面板」这一条,不需要外壳挂 Provider。
 * `SlideOver` 的 `confirmClose` 内部就用它守 × / Esc / 遮罩;宿主页脚的「取消」用同一个 hook 的 `requestClose`。
 */

import { useCallback, useState, type ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { UnsavedChangesDialog, type LeaveConfirmRequest } from "./unsaved-changes-dialog";
import { UNSAVED_CHANGES_LABEL_CATALOG } from "./unsaved-changes-labels";

/** 关闭守卫。文案都可缺省:按 `locale` → `UiLocaleProvider` → 中文取目录(「放弃未保存的修改？」「放弃」「继续编辑」)。 */
export interface GuardedCloseOptions {
  /** 为真时关闭要先确认(一般 = 表单脏);为假时直接关。 */
  when: boolean;
  /** 确认框标题;缺省目录 `title`。 */
  title?: string;
  /** 确认框正文;缺省目录 `description`。 */
  body?: string;
  /** 破坏性按钮(放弃并关闭);缺省目录 `leave`。 */
  confirm?: string;
  /** 安全按钮(留下继续编辑);缺省目录 `stay`。 */
  cancel?: string;
  /** 缺省文案语言。 */
  locale?: UiLocale;
  /** 确认框的 testId;按钮 `-leave` / `-stay`,同 `UnsavedChangesDialog`。 */
  testId?: string;
}

export interface GuardedClose {
  /** 关闭请求:守卫未开(`when` 假)时直接 `onClose()`,否则弹确认框,选「放弃」才 `onClose()`。 */
  requestClose: () => void;
  /** 确认框节点,渲染在任意位置(它自己 portal 到 body,叠在 SlideOver 之上)。 */
  dialog: ReactNode;
}

/** 无第三动作:`leaveAfter` 不会被调用,保留签名只为满足请求结构。 */
const NO_TASK = async () => false;

/**
 * `useGuardedClose(onClose, guard)` → `{ requestClose, dialog }`。
 * guard 缺省等于不守卫(`requestClose` 就是 `onClose`),`dialog` 为 `null`。
 */
export function useGuardedClose(onClose: () => void, guard: GuardedCloseOptions | undefined): GuardedClose {
  const [asking, setAsking] = useState(false);
  const labels = useDefaultLabels(UNSAVED_CHANGES_LABEL_CATALOG, { leave: guard?.confirm, stay: guard?.cancel }, guard?.locale);
  const when = guard?.when ?? false;
  const requestClose = useCallback(() => {
    if (when) setAsking(true);
    else onClose();
  }, [when, onClose]);
  if (!guard) return { requestClose, dialog: null };
  const request: LeaveConfirmRequest = {
    open: asking,
    busy: false,
    labels,
    discard: true,
    title: guard.title ?? labels.title,
    description: guard.body,
    testId: guard.testId,
    stay: () => setAsking(false),
    leave: () => {
      setAsking(false);
      onClose();
    },
    leaveAfter: NO_TASK,
  };
  return { requestClose, dialog: <UnsavedChangesDialog request={request} /> };
}
