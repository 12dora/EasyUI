// @vitest-environment happy-dom
/**
 * User risk: 离开确认只有「留下 / 丢弃」,用户想「保存并离开」只能先留下、手动保存、再点一次导航;
 * 更糟的是保存失败时直接被带走,草稿和错误提示一起丢了。这里断言第三动作:成功才离开、
 * 失败(resolve false / 抛错)留在本页;登记规则;以及完全自定义的确认渲染。
 * 进行中收起、保存自己的对话框、页面文案见 unsaved-changes-dialog-save.behavior.test.tsx。
 */
import { act, useState } from "react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UnsavedChangesProvider, useLeaveConfirmation, useUnsavedChanges, type LeaveConfirmRequest, type LeaveTask } from "./unsaved-changes";
import { deferredTask, dialogCount, Dirty, el, Gate, probe, SavingDirty, startConfirm, withSave } from "./unsaved-changes-dialog-test-fixtures";
import { drainHistoryGuard } from "./unsaved-changes-history-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion(true);
  probe.gate = null;
});

// 脏 Provider 卸载后守卫还有两段延迟计时,等它们在 window 还在时走完,别落到测试环境拆除之后。
afterAll(drainHistoryGuard);

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

describe("页面登记的第三动作(useUnsavedChanges save)", () => {
  it("三个按钮:保存并离开是主按钮,继续编辑降为次按钮,文案取目录缺省", async () => {
    view = await mount(withSave(() => undefined));
    await startConfirm();
    expect(el("guard-save").textContent).toBe("保存并离开");
    expect(el("guard-save").className).toContain("bg-action");
    expect(el("guard-stay").className).toContain("bg-paper");
    expect(document.activeElement).toBe(el("guard-stay"));
  });

  it("有第三动作时标题是中性的「有未保存的修改」;只有两个动作时仍是问句", async () => {
    view = await mount(withSave(() => undefined));
    await startConfirm();
    expect(document.body.querySelector("[data-test-id='guard-title']")?.textContent).toBe("有未保存的修改");
    await view.unmount();
    view = await mount(
      <UnsavedChangesProvider locale="en" testId="guard">
        <Dirty />
      </UnsavedChangesProvider>,
    );
    await startConfirm();
    expect(document.body.querySelector("[data-test-id='guard-title']")?.textContent).toBe("Discard unsaved changes?");
  });

  it("任务成功:等待者 resolve true,并触发 onLeaveConfirmed", async () => {
    const onLeaveConfirmed = vi.fn();
    const task = deferredTask();
    view = await mount(withSave(task.run, onLeaveConfirmed));
    const { result } = await startConfirm();
    await click(el("guard-save"));
    expect(task.run).toHaveBeenCalledTimes(1);
    await act(async () => task.finish());
    await expect(result).resolves.toBe(true);
    expect(onLeaveConfirmed).toHaveBeenCalledTimes(1);
    expect(dialogCount()).toBe(0);
  });

  it("任务 resolve false:留在本页(resolve false),不触发 onLeaveConfirmed", async () => {
    const onLeaveConfirmed = vi.fn();
    const task = deferredTask();
    view = await mount(withSave(task.run, onLeaveConfirmed));
    const { result } = await startConfirm();
    await click(el("guard-save"));
    await act(async () => task.finish(false));
    await expect(result).resolves.toBe(false);
    expect(onLeaveConfirmed).not.toHaveBeenCalled();
  });

  it("任务抛错:留在本页,错误不外泄成未处理的 rejection", async () => {
    const task = deferredTask();
    view = await mount(withSave(task.run));
    const { result } = await startConfirm();
    await click(el("guard-save"));
    await act(async () => task.fail(new Error("网络错误")));
    await expect(result).resolves.toBe(false);
    expect(dialogCount()).toBe(0);
  });

  it("没给 testId:确认框(含 Dialog 的关闭 / 遮罩)不输出任何 data-test-id", async () => {
    view = await mount(
      <UnsavedChangesProvider>
        <Dirty />
      </UnsavedChangesProvider>,
    );
    await startConfirm();
    expect(dialogCount()).toBe(1);
    const root = document.body.querySelector("[data-dialog-phase]");
    expect(root).not.toBeNull();
    expect(root?.hasAttribute("data-test-id")).toBe(false);
    expect(root?.querySelectorAll("[data-test-id]").length).toBe(0);
  });
});

describe("登记规则:按钮文案、能否丢弃、多个来源", () => {
  const leaveButton = () => document.body.querySelector("[data-test-id='guard-leave']");
  const saveButton = () => document.body.querySelector("[data-test-id='guard-save']");

  function PlainDirty() {
    useUnsavedChanges(true);
    return null;
  }

  function SaveSource({ run, label }: { run: LeaveTask; label?: string }) {
    useUnsavedChanges(true, { save: run, saveLabel: label });
    return null;
  }

  it("saveLabel 换掉主按钮文案(「发布并离开」)", async () => {
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard">
        <SaveSource run={() => true} label="发布并离开" />
        <Gate />
      </UnsavedChangesProvider>,
    );
    await startConfirm();
    expect(el("guard-save").textContent).toBe("发布并离开");
  });

  it("discard: false:没有「放弃」,标题是中性的;只能提交或留下", async () => {
    const run = vi.fn(() => true);
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard">
        <SavingDirty run={run} discard={false} />
      </UnsavedChangesProvider>,
    );
    const { result } = await startConfirm();
    expect(leaveButton()).toBeNull();
    expect(saveButton()).not.toBeNull();
    expect(document.body.querySelector("[data-test-id='guard-title']")?.textContent).toBe("有未保存的修改");
    await click(el("guard-save"));
    await expect(result).resolves.toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("有一个脏来源没登记 save:不给第三动作(保存不了它,不能假装能保存并离开)", async () => {
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard">
        <SaveSource run={() => true} />
        <PlainDirty />
        <Gate />
      </UnsavedChangesProvider>,
    );
    await startConfirm();
    expect(saveButton()).toBeNull();
    expect(leaveButton()).not.toBeNull();
  });

  it("两个来源都能保存:按登记顺序逐个保存,前一个失败就停、留在本页", async () => {
    const order: string[] = [];
    const first = vi.fn(() => {
      order.push("first");
      return false;
    });
    const second = vi.fn(() => {
      order.push("second");
      return true;
    });
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard">
        <SaveSource run={first} />
        <SaveSource run={second} />
        <Gate />
      </UnsavedChangesProvider>,
    );
    const { result } = await startConfirm();
    await click(el("guard-save"));
    await expect(result).resolves.toBe(false);
    expect(order).toEqual(["first"]);
  });

  it("保存成功、来源随即注销:退场期间按钮不跳(打开时的动作快照)", async () => {
    installReducedMotion(false);
    function Page() {
      const [dirty, setDirty] = useState(true);
      useUnsavedChanges(dirty, {
        save: () => {
          setDirty(false);
          return true;
        },
      });
      probe.gate = useLeaveConfirmation();
      return null;
    }
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard">
        <Page />
      </UnsavedChangesProvider>,
    );
    const { result } = await startConfirm();
    await click(el("guard-save"));
    await expect(result).resolves.toBe(true);
    // 退场动画中对话框仍在:主按钮仍是「保存并离开」,标题不变回问句。
    expect(saveButton()?.textContent).toBe("保存并离开");
    expect(document.body.querySelector("[data-test-id='guard-title']")?.textContent).toBe("有未保存的修改");
  });
});

describe("自定义 renderConfirm", () => {
  function CustomConfirm({ request }: { request: LeaveConfirmRequest }) {
    if (!request.open) return null;
    return (
      <div role="alertdialog" aria-label={request.labels.title}>
        <button type="button" data-test-id="custom-stay" onClick={request.stay}>
          {request.labels.stay}
        </button>
        <button
          type="button"
          data-test-id="custom-publish"
          onClick={() => void request.leaveAfter(async () => true)}
        >
          发布并离开
        </button>
      </div>
    );
  }

  function tree() {
    return (
      <UnsavedChangesProvider locale="en" renderConfirm={(request) => <CustomConfirm request={request} />}>
        <Dirty />
      </UnsavedChangesProvider>
    );
  }

  it("不渲染内置对话框;宿主按钮用同一套结算", async () => {
    view = await mount(tree());
    expect(document.body.querySelector("[role='alertdialog']")).toBeNull();

    const first = await startConfirm();
    expect(dialogCount()).toBe(0);
    expect(document.body.querySelector("[role='alertdialog']")?.getAttribute("aria-label")).toBe("Discard unsaved changes?");
    await click(el("custom-stay"));
    await expect(first.result).resolves.toBe(false);

    const second = await startConfirm();
    await click(el("custom-publish"));
    await expect(second.result).resolves.toBe(true);
    expect(document.body.querySelector("[role='alertdialog']")).toBeNull();
  });

  it("没有待决确认时 leaveAfter 不执行任务", async () => {
    let captured: LeaveConfirmRequest | null = null;
    view = await mount(
      <UnsavedChangesProvider
        renderConfirm={(request) => {
          captured = request;
          return null;
        }}
      >
        <Dirty />
      </UnsavedChangesProvider>,
    );
    const run = vi.fn(() => true);
    let left: boolean | undefined;
    await act(async () => {
      left = await (captured as unknown as LeaveConfirmRequest).leaveAfter(run);
    });
    expect(run).not.toHaveBeenCalled();
    expect(left).toBe(false);
  });
});
