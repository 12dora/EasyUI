// @vitest-environment happy-dom
/**
 * 用户风险:宿主在变更第二因素前先弹「确认身份」(step-up,输入当前密码),用户点「取消」—— 那是用户动作,
 * 安全面却弹出红色错误 toast(TOTP 甚至是一条空文案的错误 toast),像是操作失败了。
 * 核对:适配器以 AbortError(含包在宿主错误里的 cause)落定时静默收尾(busy 撤掉、不弹 toast、可再点);真失败照旧 toast。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { toast } from "../toast";
import { EnterpriseChangePasswordForm } from "./auth-surfaces";
import { byTestId, click, input, mount, type MountedView } from "./behavior-test-utils";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import { EnterpriseAccountSecuritySurface, type EnterprisePasskeyItem, type EnterpriseSecurityAdapter, type EnterpriseSecurityPermissions } from "./security-workspace";
import { isUserCancellation } from "./user-cancel";
// 第二因素部件是按需分包:先静态求值,首次挂载里 lazy 的 import() 从模块缓存取。
import "./security-passkeys";
import "./security-totp";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("zh-CN", { appName: "Test", appDescription: "Test" });
const ROOT = "enterprise-security-settings";
const KEY: EnterprisePasskeyItem = { id: "a", name: "笔记本", createdAt: null, lastUsedAt: null };
const NONE: EnterpriseSecurityPermissions = { password: false, totpStatus: false, createTotp: false, disableTotp: false, viewPasskeys: false, canRegisterPasskeys: false, canDeletePasskeys: false };

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

async function flush(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  });
}

const cancelled = () => new DOMException("cancelled", "AbortError");

async function render(adapter: Partial<EnterpriseSecurityAdapter>, permissions: Partial<EnterpriseSecurityPermissions>): Promise<HTMLElement> {
  view = await mount(
    <EnterpriseAccountSecuritySurface adapter={adapter as EnterpriseSecurityAdapter} labels={labels.security} permissions={{ ...NONE, ...permissions }} feedbackMode="toast" />,
  );
  await flush();
  return view.host;
}

describe("取消「确认身份」不报错", () => {
  it("TOTP 启用:适配器以 AbortError 落定 → 不弹错误 toast,按钮恢复可点,再点照常发起", async () => {
    const error = vi.spyOn(toast, "error");
    const beginTotp = vi.fn().mockRejectedValue(cancelled());
    const host = await render({ beginTotp }, { createTotp: true });
    const enable = byTestId(host, `${ROOT}-totp-enable-btn`);
    await click(enable);
    await flush();
    expect(beginTotp).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(enable.getAttribute("aria-busy")).not.toBe("true");
    expect(document.querySelector(`[data-test-id='${ROOT}-totp-enable-dialog']`)).toBeNull();
    await click(byTestId(host, `${ROOT}-totp-enable-btn`));
    await flush();
    expect(beginTotp).toHaveBeenCalledTimes(2);
    expect(error).not.toHaveBeenCalled();
  });

  it("TOTP 启用:真失败照旧弹错误 toast(兜底文案)", async () => {
    const error = vi.spyOn(toast, "error");
    const host = await render({ beginTotp: vi.fn().mockRejectedValue(new Error("boom")) }, { createTotp: true });
    await click(byTestId(host, `${ROOT}-totp-enable-btn`));
    await flush();
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0]?.[0]).toBeTruthy();
  });

  it("通行密钥删除:宿主把取消包在自己的错误里(cause 链)→ 不弹 toast,确认框留着可取消", async () => {
    const error = vi.spyOn(toast, "error");
    const wrapped = Object.assign(new Error("step-up dismissed"), { cause: cancelled() });
    const deletePasskey = vi.fn().mockRejectedValue(wrapped);
    const host = await render({ loadPasskeys: vi.fn().mockResolvedValue([KEY]), deletePasskey }, { viewPasskeys: true, canDeletePasskeys: true });
    await click(byTestId(host, `${ROOT}-passkeys-delete-btn-a`));
    await click(byTestId(document, `${ROOT}-passkeys-delete-confirm`));
    await flush();
    expect(deletePasskey).toHaveBeenCalledWith("a");
    expect(error).not.toHaveBeenCalled();
    expect(byTestId(document, `${ROOT}-passkeys-delete-dialog`)).toBeTruthy();
    expect(byTestId(host, `${ROOT}-passkeys-row-a`)).toBeTruthy();
  });

  it("通行密钥删除:真失败照旧弹错误 toast", async () => {
    const error = vi.spyOn(toast, "error");
    const host = await render(
      { loadPasskeys: vi.fn().mockResolvedValue([KEY]), deletePasskey: vi.fn().mockRejectedValue(new Error("rejected")) },
      { viewPasskeys: true, canDeletePasskeys: true },
    );
    await click(byTestId(host, `${ROOT}-passkeys-delete-btn-a`));
    await click(byTestId(document, `${ROOT}-passkeys-delete-confirm`));
    await flush();
    expect(error).toHaveBeenCalledWith(labels.security.passkeyOperationFailed);
  });
});

describe("改密表单:宿主在 onSubmit 里弹「确认身份」", () => {
  async function submitWith(onSubmit: () => Promise<void>, feedbackMode: "inline" | "toast") {
    view = await mount(<EnterpriseChangePasswordForm labels={labels.security.password} onSubmit={onSubmit} feedbackMode={feedbackMode} testId="pw" />);
    const host = view.host;
    await input(byTestId(host, "pw-current") as HTMLInputElement, "old-secret");
    await input(byTestId(host, "pw-new") as HTMLInputElement, "new-secret-1");
    await input(byTestId(host, "pw-confirm") as HTMLInputElement, "new-secret-1");
    await act(async () => {
      byTestId(host, "pw-current").closest("form")!.requestSubmit();
    });
    await flush();
    return host;
  }

  it("取消(AbortError)不弹 toast、不写行内错误,提交按钮恢复;真失败照旧提示", async () => {
    const error = vi.spyOn(toast, "error");
    for (const mode of ["toast", "inline"] as const) {
      const host = await submitWith(() => Promise.reject(cancelled()), mode);
      expect(error).not.toHaveBeenCalled();
      expect(host.querySelector("[role='alert']")).toBeNull();
      expect(byTestId(host, "pw-submit").getAttribute("aria-busy")).not.toBe("true");
      expect((byTestId(host, "pw-current") as HTMLInputElement).value).toBe("old-secret");
      await view?.unmount();
      view = null;
    }
    await submitWith(() => Promise.reject(new Error("rejected")), "toast");
    expect(error).toHaveBeenCalledWith(labels.security.password.failed);
  });
});

describe("isUserCancellation", () => {
  it("认 AbortError / CanceledError / ERR_CANCELED 与 cause 链;普通错误、空值不算", () => {
    expect(isUserCancellation(cancelled())).toBe(true);
    expect(isUserCancellation(Object.assign(new Error("x"), { name: "CanceledError" }))).toBe(true);
    expect(isUserCancellation({ code: "ERR_CANCELED" })).toBe(true);
    expect(isUserCancellation(new Error("outer", { cause: new Error("mid", { cause: cancelled() }) }))).toBe(true);
    expect(isUserCancellation(new Error("boom"))).toBe(false);
    expect(isUserCancellation(new DOMException("denied", "NotAllowedError"))).toBe(false);
    expect(isUserCancellation(null)).toBe(false);
    expect(isUserCancellation("AbortError")).toBe(false);
  });
});
