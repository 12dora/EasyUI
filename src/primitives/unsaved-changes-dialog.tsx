"use client";

/**
 * 未保存改动确认框 —— `UnsavedChangesProvider` 的缺省确认渲染(`renderConfirm` 不给时就是它)。
 *
 * 动作由请求决定:「继续编辑」总在;「放弃」在 `request.discard` 为真时给;页面登记了「保存并离开 /
 * 发布并离开」(`useUnsavedChanges(dirty, { save, saveLabel })`)时 `request.saveAction` 是主按钮。
 * 标题 / 说明:页面登记的 `title` / `description` 优先,否则取文案目录。
 * 点第三动作后对话框随即收起(`open` 假),保存自己的对话框不会叠在它上面。
 * 要完全自己的界面时,拿同一份 `LeaveConfirmRequest` 渲染自己的按钮,走同一个结算:
 * `stay()` / `leave()` / `leaveAfter(task)`。
 */

import { useRef, type ReactNode } from "react";

import { ActionRow } from "./action-row";
import { Button } from "./button";
import { Dialog } from "./dialog";
import type { UnsavedChangesLabels } from "./unsaved-changes-labels";

/** 「先做完再离开」的任务:resolve `false` 或抛错 = 留在本页(错误提示由任务自己给)。 */
export type LeaveTask = () => Promise<boolean | void> | boolean | void;

/** `renderConfirm` 拿到的确认请求。同一时刻只有一份;并发的 `confirmLeave()` 共用它。 */
export interface LeaveConfirmRequest {
  /** 是否显示确认(为假时对应退场动画期间,按钮应不可点)。`leaveAfter` 开始时即为假。 */
  open: boolean;
  /** `leaveAfter` 的任务进行中(此时 `open` 已为假):不可再选,等任务结果结算。 */
  busy: boolean;
  /** 已按 `labels` / `locale` 合并好的文案。 */
  labels: UnsavedChangesLabels;
  /**
   * 页面登记的第三动作(「保存并离开 / 发布并离开」):所有脏来源都登记了 `save` 时才有,
   * `run` 按登记顺序逐个保存,任一失败即停。交给 `leaveAfter(saveAction.run)` 结算。
   */
  saveAction?: UnsavedChangesSaveAction;
  /** 是否给「放弃」:任一脏来源登记了 `discard: false` 时为假(只能提交或留下)。 */
  discard: boolean;
  /** 页面登记的标题(打开时的快照,第一个给了值的来源);缺省用 `labels`。 */
  title?: ReactNode;
  /** 页面登记的说明(同上);缺省 `labels.description`。 */
  description?: ReactNode;
  /** Provider 的 `testId`;子部件用 `${testId}-<part>`。 */
  testId?: string;
  /** 留下:等待者全部 resolve `false`。 */
  stay: () => void;
  /** 丢弃并离开:等待者全部 resolve `true`,并触发 `onLeaveConfirmed`。 */
  leave: () => void;
  /**
   * 先收起确认(`open` 假)再跑 `task`(保存 / 发布),成功后离开;resolve `false` 或抛错则留下。
   * 进行中 `busy` 为真,`stay` / `leave` 不结算 —— `task` 可以弹自己的对话框等用户。返回最终是否离开。
   */
  leaveAfter: (task: LeaveTask) => Promise<boolean>;
}

/** 确认框的第三动作(由页面登记,见 `LeaveConfirmRequest.saveAction`)。 */
export interface UnsavedChangesSaveAction {
  /** 按钮文案;缺省 `labels.saveAndLeave`(「保存并离开」)。发布类场景登记「发布并离开」。 */
  label?: ReactNode;
  /** 保存 / 发布。resolve `false` 或抛错 = 失败,用户留在本页。 */
  run: LeaveTask;
}

export interface UnsavedChangesDialogProps {
  /** 待决确认;第三动作与能否丢弃都取自它(`saveAction` / `discard`)。 */
  request: LeaveConfirmRequest;
}

function partTestId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

/**
 * 标题:页面登记的优先;否则问句「放弃…?」只配「放弃 / 继续编辑」,有第三动作或不给丢弃时用中性标题。
 */
function dialogTitle({ title, saveAction, discard, labels }: LeaveConfirmRequest): ReactNode {
  if (title != null) return title;
  return saveAction || !discard ? labels.titleWithSave : labels.title;
}

export function UnsavedChangesDialog({ request }: UnsavedChangesDialogProps) {
  const { open, busy, labels, testId, stay, leave, leaveAfter, saveAction, discard, description } = request;
  // 安全动作预选中:走 Dialog 的 initialFocusRef 而不是 React 的 autoFocus ——
  // autoFocus 会抢在焦点陷阱记录「打开前的焦点」之前移动焦点,结果留下之后
  // 焦点被还给正在退场的对话框,而不是那个触发导航的按钮/链接。
  const stayRef = useRef<HTMLButtonElement>(null);
  // 已结算但还在播退场动画,或第三动作进行中:按钮都不该再点得动(结算本身也是幂等的)。
  const locked = !open || busy;
  return (
    <Dialog
      open={open}
      onClose={stay}
      title={dialogTitle(request)}
      size="sm"
      busy={busy}
      // 右上角的关闭按钮也是「留下」,所以它的无障碍名就用 stay 的文案,而不是泛泛的「关闭」。
      labels={{ close: labels.stay }}
      initialFocusRef={stayRef}
      testId={testId}
      footer={
        <ActionRow>
          {discard ? (
            <Button type="button" variant="ghost-danger" onClick={leave} disabled={locked} testId={partTestId(testId, "leave")}>
              {labels.leave}
            </Button>
          ) : null}
          <Button
            ref={stayRef}
            type="button"
            variant={saveAction ? "outline" : "primary"}
            onClick={stay}
            disabled={locked}
            testId={partTestId(testId, "stay")}
          >
            {labels.stay}
          </Button>
          {saveAction ? (
            <Button
              type="button"
              variant="primary"
              busy={busy}
              disabled={!open}
              onClick={() => void leaveAfter(saveAction.run)}
              testId={partTestId(testId, "save")}
            >
              {saveAction.label ?? labels.saveAndLeave}
            </Button>
          ) : null}
        </ActionRow>
      }
    >
      <p className="text-body text-ink-soft" data-test-id={partTestId(testId, "description")}>
        {description ?? labels.description}
      </p>
    </Dialog>
  );
}
