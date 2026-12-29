// @vitest-environment happy-dom
/**
 * User risk: 「发布并离开」要先弹发布选项等用户,离开确认却带着转圈留在下面 —— 两层对话框叠着,
 * Esc 被下层吃掉、发布选项关不掉;页面想说清「为什么要先发布」也只能改整个外壳的文案。
 * 这里断言:点第三动作即收起确认框(busy 直到任务结束、其间什么都不结算),保存自己的对话框是唯一一层;
 * 来源登记的 title / description 换掉标题与说明。
 */
import { act, useState } from "react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "./dialog";
import {
  UnsavedChangesDialog,
  UnsavedChangesProvider,
  useLeaveConfirmation,
  useUnsavedChanges,
  type LeaveConfirmRequest,
} from "./unsaved-changes";
import { HISTORY_GUARD_RELEASE_MS } from "./unsaved-changes-history";
import { deferredTask, dialogCount, el, Gate, pressEscape, probe, startConfirm, textOf } from "./unsaved-changes-dialog-test-fixtures";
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

/** 发布要先在页面自己的对话框里选项 / 确认:`save` 打开它并等用户(确认 = true,取消 / Esc = false)。 */
function PublishPage() {
  const [asking, setAsking] = useState<((ok: boolean) => void) | null>(null);
  useUnsavedChanges(true, {
    save: () =>
      new Promise<boolean>((resolve) =>
        setAsking(() => (ok: boolean) => {
          setAsking(null);
          resolve(ok);
        }),
      ),
    saveLabel: "发布并离开",
  });
  probe.gate = useLeaveConfirmation();
  return (
    <Dialog open={asking !== null} onClose={() => asking?.(false)} title="发布选项" testId="publish">
      <button type="button" data-test-id="publish-confirm" onClick={() => asking?.(true)}>
        发布
      </button>
    </Dialog>
  );
}

function publishTree() {
  return (
    <UnsavedChangesProvider locale="zh-CN" testId="guard">
      <PublishPage />
    </UnsavedChangesProvider>
  );
}

describe("第三动作进行中:确认框收起", () => {
  it("进行中:确认框随即收起、busy 为真;stay / leave / 再点都不结算、不重复执行,等任务结果", async () => {
    const task = deferredTask();
    let captured: LeaveConfirmRequest | null = null;
    function Spy() {
      useUnsavedChanges(true, { save: task.run });
      probe.gate = useLeaveConfirmation();
      return null;
    }
    view = await mount(
      <UnsavedChangesProvider
        locale="zh-CN"
        testId="guard"
        renderConfirm={(request) => {
          captured = request;
          return <UnsavedChangesDialog request={request} />;
        }}
      >
        <Spy />
      </UnsavedChangesProvider>,
    );
    const { result } = await startConfirm();
    const saveButton = el("guard-save");
    await click(saveButton);
    expect(task.run).toHaveBeenCalledTimes(1);
    const running = captured as unknown as LeaveConfirmRequest;
    expect(running.open).toBe(false);
    expect(running.busy).toBe(true);
    expect(dialogCount()).toBe(0);

    await act(async () => {
      running.stay();
      running.leave();
      void running.leaveAfter(task.run);
    });
    expect(task.run).toHaveBeenCalledTimes(1);
    let settled = false;
    void result.then(() => (settled = true));
    await act(async () => undefined);
    expect(settled).toBe(false);

    await act(async () => task.finish());
    await expect(result).resolves.toBe(true);
    expect((captured as unknown as LeaveConfirmRequest).busy).toBe(false);
  });

  it("保存弹出自己的对话框:离开确认已收起,屏上只有保存的那一层;在那里按 Esc 取消 = 留在本页", async () => {
    view = await mount(publishTree());
    const { result } = await startConfirm();
    await click(el("guard-save"));
    expect(dialogCount()).toBe(1);
    expect(document.body.querySelector("[data-test-id='publish']")).not.toBeNull();
    expect(document.body.querySelector("[data-test-id='guard-save']")).toBeNull();

    // Esc 归保存自己的对话框(离开确认若还在,它会被下层的 busy 确认框吃掉):取消发布 → 任务 resolve false → 留在本页。
    await pressEscape();
    expect(document.body.querySelector("[data-test-id='publish']")).toBeNull();
    await expect(result).resolves.toBe(false);
  });

  it("任务进行中再 confirmLeave():立即 false、不重开确认框盖住保存的对话框;进行中的那次照常随任务结束", async () => {
    view = await mount(publishTree());
    const first = await startConfirm();
    await click(el("guard-save"));
    const second = await startConfirm();
    await expect(second.result).resolves.toBe(false);
    expect(dialogCount()).toBe(1);
    expect(document.body.querySelector("[data-test-id='guard-save']")).toBeNull();

    await click(el("publish-confirm"));
    await expect(first.result).resolves.toBe(true);
  });

  it("保存弹出自己的对话框并确认:离开", async () => {
    let confirmPublish: ((ok: boolean) => void) | null = null;
    function PublishPage() {
      useUnsavedChanges(true, {
        save: () => new Promise<boolean>((resolve) => (confirmPublish = resolve)),
      });
      probe.gate = useLeaveConfirmation();
      return null;
    }
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard">
        <PublishPage />
      </UnsavedChangesProvider>,
    );
    const { result } = await startConfirm();
    await click(el("guard-save"));
    expect(dialogCount()).toBe(0);
    await act(async () => confirmPublish?.(true));
    await expect(result).resolves.toBe(true);
  });
});

describe("任务进行中按后退", () => {
  it("链接发起的保存进行中按后退:不重开确认框、不补后退;确认后只经路由跳到链接地址", async () => {
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    vi.spyOn(window.history, "forward").mockImplementation(() => undefined);
    const navigate = vi.fn();
    const router = vi.fn();
    window.addEventListener("popstate", router);
    // 冒泡到 window 末尾时拦下,happy-dom 不真的跳页。
    const stop = (event: MouseEvent) => event.preventDefault();
    window.addEventListener("click", stop);
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard" navigate={navigate}>
        <PublishPage />
        <a href="/elsewhere" data-test-id="away">
          别处
        </a>
      </UnsavedChangesProvider>,
    );
    await act(async () => {
      el2("away").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    });
    await click(el("guard-save"));
    await act(async () => {
      window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    });
    expect(router).not.toHaveBeenCalled();
    expect(dialogCount()).toBe(1);

    await click(el("publish-confirm"));
    await act(async () => undefined);
    expect(navigate.mock.calls.map((call) => call[0])).toEqual([new URL("/elsewhere", window.location.href).href]);
    expect(back).not.toHaveBeenCalled();
    window.removeEventListener("popstate", router);
    window.removeEventListener("click", stop);
    // 收尾:守卫随后的释放计时走完,别把历史守卫的状态带进别的用例。
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, HISTORY_GUARD_RELEASE_MS + 60));
    });
  });
});

/** 链接等非按钮元素。 */
function el2(testId: string): Element {
  const element = document.body.querySelector(`[data-test-id='${testId}']`);
  if (!element) throw new Error(`Missing ${testId}`);
  return element;
}

describe("页面登记的标题 / 说明", () => {
  it("来源登记的 title / description 换掉标题与说明;saveLabel 仍在主按钮上", async () => {
    function CopySource() {
      useUnsavedChanges(true, { save: () => true, saveLabel: "发布并离开", title: "方案尚未发布", description: "发布后其他成员才能看到。" });
      return null;
    }
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard">
        <CopySource />
        <Gate />
      </UnsavedChangesProvider>,
    );
    await startConfirm();
    expect(textOf("guard-title")).toBe("方案尚未发布");
    expect(textOf("guard-description")).toBe("发布后其他成员才能看到。");
    expect(el("guard-save").textContent).toBe("发布并离开");
  });

  it("多个来源:标题、说明各取第一个给了值的来源(只给说明的来源不影响标题)", async () => {
    function First() {
      useUnsavedChanges(true, { title: "第一份草稿" });
      return null;
    }
    function Second() {
      useUnsavedChanges(true, { description: "第二份说明" });
      return null;
    }
    function Third() {
      useUnsavedChanges(true, { title: "第三份草稿", description: "第三份说明" });
      return null;
    }
    view = await mount(
      <UnsavedChangesProvider locale="zh-CN" testId="guard">
        <First />
        <Second />
        <Third />
        <Gate />
      </UnsavedChangesProvider>,
    );
    await startConfirm();
    expect(textOf("guard-title")).toBe("第一份草稿");
    expect(textOf("guard-description")).toBe("第二份说明");
  });
});
