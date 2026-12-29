/**
 * 离开确认行为测试的共用夹具(`unsaved-changes-dialog*.behavior.test.tsx`):探针组件、
 * 手动控制的异步任务、按 testId 取按钮。只给测试用,不进任何导出入口。
 */
import { act } from "react";
import { vi } from "vitest";

import {
  UnsavedChangesProvider,
  useLeaveConfirmation,
  useUnsavedChanges,
  type LeaveConfirmation,
  type LeaveTask,
} from "./unsaved-changes";

/** 探针最近一次拿到的 `useLeaveConfirmation()`;每个用例前置空。 */
export const probe: { gate: LeaveConfirmation | null } = { gate: null };

export function Dirty() {
  useUnsavedChanges(true);
  probe.gate = useLeaveConfirmation();
  return null;
}

/** 探针:只拿 confirmLeave。 */
export function Gate() {
  probe.gate = useLeaveConfirmation();
  return null;
}

/** 页面登记了自己的「保存并离开」(`useUnsavedChanges(dirty, { save })`);缺省对话框据此给第三动作。 */
export function SavingDirty({ run, discard }: { run: LeaveTask; discard?: boolean }) {
  useUnsavedChanges(true, { save: run, discard });
  probe.gate = useLeaveConfirmation();
  return null;
}

export function withSave(run: LeaveTask, onLeaveConfirmed?: () => void) {
  return (
    <UnsavedChangesProvider locale="zh-CN" testId="guard" onLeaveConfirmed={onLeaveConfirmed}>
      <SavingDirty run={run} />
    </UnsavedChangesProvider>
  );
}

export function el(testId: string): HTMLButtonElement {
  const element = document.body.querySelector(`[data-test-id='${testId}']`);
  if (!(element instanceof HTMLButtonElement)) throw new Error(`Missing ${testId}`);
  return element;
}

export function textOf(testId: string): string | null | undefined {
  return document.body.querySelector(`[data-test-id='${testId}']`)?.textContent;
}

export async function startConfirm(): Promise<{ result: Promise<boolean> }> {
  let result!: Promise<boolean>;
  await act(async () => {
    result = (probe.gate as LeaveConfirmation).confirmLeave();
  });
  return { result };
}

/** 手动控制的异步任务:用例决定它何时、以何种结果结束。 */
export function deferredTask() {
  let finish!: (value: boolean | void) => void;
  let fail!: (error: Error) => void;
  const run = vi.fn(
    () =>
      new Promise<boolean | void>((resolve, reject) => {
        finish = resolve;
        fail = reject;
      }),
  );
  return { run, finish: (value?: boolean) => finish(value), fail: (error: Error) => fail(error) };
}

export const dialogCount = () => document.body.querySelectorAll("[role='dialog']").length;

export async function pressEscape(): Promise<void> {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}
