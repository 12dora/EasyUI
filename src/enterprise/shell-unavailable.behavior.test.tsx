// @vitest-environment happy-dom
/**
 * 用户风险:冷启动连不上服务器时整页没有出路(没有重试、文案半角标点或语言不对),
 * 或者连点重试打出一串并发的身份加载。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "./behavior-test-utils";
import { EnterpriseShellUnavailable } from "./shell-unavailable";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("EnterpriseShellUnavailable", () => {
  it("缺省中文:整页、状态块与重试按钮带测试标识,文案用全角标点", async () => {
    view = await mount(<EnterpriseShellUnavailable onRetry={() => undefined} />);
    const page = byTestId(view.host, "shell-unavailable");
    expect(page.tagName).toBe("MAIN");
    const state = byTestId(view.host, "shell-unavailable-state");
    expect(state.getAttribute("role")).toBe("alert");
    expect(state.querySelector("h1")?.textContent).toBe("暂时连不上服务器");
    expect(state.textContent).toContain("暂时无法确认登录状态，网络或服务恢复后点「重试」继续。");
    expect(byTestId(view.host, "shell-unavailable-retry").textContent).toBe("重试");
    // 不给 onSignOut 就没有次要动作。
    expect(view.host.querySelector("[data-test-id='shell-unavailable-sign-out']")).toBeNull();
  });

  it("英文界面与逐键覆盖", async () => {
    view = await mount(<EnterpriseShellUnavailable locale="en" onRetry={() => undefined} onSignOut={() => undefined} labels={{ retry: "Try again" }} />);
    expect(byTestId(view.host, "shell-unavailable-state").querySelector("h1")?.textContent).toBe("Cannot reach the server");
    expect(byTestId(view.host, "shell-unavailable-state").textContent).toContain("We cannot confirm your sign-in right now.");
    expect(byTestId(view.host, "shell-unavailable-retry").textContent).toBe("Try again");
    expect(byTestId(view.host, "shell-unavailable-sign-out").textContent).toBe("Back to sign-in");
  });

  it("子部件测试标识由 testId 派生", async () => {
    view = await mount(<EnterpriseShellUnavailable testId="boot" onRetry={() => undefined} onSignOut={() => undefined} />);
    expect(byTestId(view.host, "boot").tagName).toBe("MAIN");
    expect(byTestId(view.host, "boot-state")).toBeTruthy();
    expect(byTestId(view.host, "boot-retry").textContent).toBe("重试");
    expect(byTestId(view.host, "boot-sign-out")).toBeTruthy();
  });

  it("重试在途时不重入,落定(含失败)后可再点", async () => {
    let finish: () => void = () => undefined;
    const onRetry = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    view = await mount(<EnterpriseShellUnavailable onRetry={onRetry} />);
    const button = byTestId(view.host, "shell-unavailable-retry");
    await click(button);
    await click(button);
    expect(onRetry).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    await settle();
    onRetry.mockImplementationOnce(() => Promise.reject(new Error("offline")));
    await click(byTestId(view.host, "shell-unavailable-retry"));
    await settle();
    await click(byTestId(view.host, "shell-unavailable-retry"));
    expect(onRetry).toHaveBeenCalledTimes(3);
  });

  it("返回登录:中文文案,只调一次 onSignOut,之后重试也不再响应", async () => {
    const onRetry = vi.fn();
    const onSignOut = vi.fn();
    view = await mount(<EnterpriseShellUnavailable onRetry={onRetry} onSignOut={onSignOut} />);
    const leave = byTestId(view.host, "shell-unavailable-sign-out");
    expect(leave.textContent).toBe("返回登录");
    await click(leave);
    await click(leave);
    expect(onSignOut).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "shell-unavailable-retry"));
    expect(onRetry).not.toHaveBeenCalled();
  });
});
