// @vitest-environment happy-dom
/**
 * 用户风险:附件还在上传就点了提交或离开页面,文件丢失。守卫要同时拦住提交与离开。
 */
import { act } from "react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Button } from "./button";
import { UnsavedChangesProvider, useLeaveConfirmation, type LeaveConfirmation } from "./unsaved-changes";
import { useFormGuard, type FormGuardOptions, type FormGuardState } from "./use-form-guard";
import { drainHistoryGuard } from "./unsaved-changes-history-test-support";

const toastMock = vi.hoisted(() => ({ warning: vi.fn(), error: vi.fn() }));
vi.mock("../toast", () => ({ toast: toastMock }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let guard: FormGuardState | null = null;
let gate: LeaveConfirmation | null = null;

beforeEach(() => {
  installReducedMotion(true);
  guard = null;
  gate = null;
  toastMock.warning.mockClear();
});
// 脏 Provider 卸载后守卫还有两段延迟计时,等它们在 window 还在时走完,别落到测试环境拆除之后。
afterAll(drainHistoryGuard);

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function Probe(props: FormGuardOptions) {
  guard = useFormGuard(props);
  gate = useLeaveConfirmation();
  return null;
}

function tree(props: FormGuardOptions) {
  return (
    <UnsavedChangesProvider>
      <Probe {...props} />
    </UnsavedChangesProvider>
  );
}

describe("useFormGuard", () => {
  it("干净且空闲:可提交、不登记", async () => {
    view = await mount(tree({ dirty: false }));
    expect(guard).toEqual({ canSubmit: true, blockedReason: undefined });
    expect(gate?.hasUnsavedChanges).toBe(false);
  });

  it("dirty 登记为未保存,仍可提交", async () => {
    view = await mount(tree({ dirty: true, busy: false, busyReason: "附件上传中" }));
    expect(gate?.hasUnsavedChanges).toBe(true);
    expect(guard).toEqual({ canSubmit: true, blockedReason: undefined });
  });

  it("busy 登记为未保存,禁止提交并给出原因", async () => {
    view = await mount(tree({ dirty: false, busy: true, busyReason: "附件上传中" }));
    expect(gate?.hasUnsavedChanges).toBe(true);
    expect(guard).toEqual({ canSubmit: false, blockedReason: "附件上传中" });
  });

  it("busy 结束后注销", async () => {
    view = await mount(tree({ dirty: false, busy: true, busyReason: "附件上传中" }));
    await view.rerender(tree({ dirty: false, busy: false, busyReason: "附件上传中" }));
    expect(gate?.hasUnsavedChanges).toBe(false);
    expect(guard?.canSubmit).toBe(true);
  });

  it("没有 Provider 时不抛错,提交阻断照常", async () => {
    function Bare() {
      guard = useFormGuard({ dirty: true, busy: true, busyReason: "附件上传中" });
      return null;
    }
    view = await mount(<Bare />);
    expect(guard).toEqual({ canSubmit: false, blockedReason: "附件上传中" });
  });

  it("busyReason 为空串时 blockedReason 为 undefined,canSubmit 仍为 false", async () => {
    view = await mount(tree({ dirty: false, busy: true, busyReason: "" }));
    expect(guard).toEqual({ canSubmit: false, blockedReason: undefined });
  });

  it("只接 blockedReason 的真实 Button:拦截点击并播报原因", async () => {
    const onSubmit = vi.fn();
    function SubmitForm() {
      const { blockedReason } = useFormGuard({ dirty: true, busy: true, busyReason: "附件上传中" });
      return (
        <Button type="submit" blockedReason={blockedReason} onClick={onSubmit} testId="submit">
          保存
        </Button>
      );
    }
    view = await mount(<SubmitForm />);
    const button = view.host.querySelector('[data-test-id="submit"]');
    if (!button) throw new Error("missing button");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    await click(button);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(toastMock.warning).toHaveBeenCalledWith("附件上传中");
  });

  it("leave 选项随登记生效:确认框给页面的「保存并离开」、不给「放弃」", async () => {
    const save = vi.fn(() => true);
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard">
        <Probe dirty leave={{ save, saveLabel: "发布并离开", discard: false }} />
      </UnsavedChangesProvider>,
    );
    await act(async () => {
      void gate?.confirmLeave();
    });
    expect(document.body.querySelector("[data-test-id='guard-save']")?.textContent).toBe("发布并离开");
    expect(document.body.querySelector("[data-test-id='guard-leave']")).toBeNull();
  });

  it("leave 的 title / description 换掉确认框的标题与说明", async () => {
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard">
        <Probe dirty leave={{ save: () => true, title: "方案尚未发布", description: "发布后其他成员才能看到本次修改。" }} />
      </UnsavedChangesProvider>,
    );
    await act(async () => {
      void gate?.confirmLeave();
    });
    expect(document.body.querySelector("[data-test-id='guard-title']")?.textContent).toBe("方案尚未发布");
    expect(document.body.querySelector("[data-test-id='guard-description']")?.textContent).toBe("发布后其他成员才能看到本次修改。");
  });
});
