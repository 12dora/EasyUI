// @vitest-environment happy-dom
/**
 * 用户风险:二次验证挑战过期后(服务端已丢弃待验证的登录),登录卡还停在验证码一步,
 * 用户每次提交都收到同一个失败,只能刷新页面。宿主的 `mapLoginError` 返回
 * `{ message, resetChallenge: true }` 时,控制器必须退回口令一步:验证码清空、用户名与口令保留、能直接重新登录。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast, toastBus } from "../toast";
import { EnterpriseLoginController, type EnterpriseLoginAdapter, type EnterpriseLoginErrorMapping } from "./auth-controller";
import { byTestId, click, input, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";
import { createEnterpriseLabelCatalog } from "./label-catalog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("en", { appName: "Test", appDescription: "Test" });
const EXPIRED_MESSAGE = "The verification expired. Sign in again.";
const CHALLENGE = { status: 401, detail: "REQUIRE_TOTP" };
const EXPIRED = { status: 401, detail: "pending_verification_expired" };
let view: MountedView | null = null;

function adapterWith(mapLoginError: EnterpriseLoginAdapter["mapLoginError"]): EnterpriseLoginAdapter {
  return {
    loadOidcStatus: vi.fn().mockResolvedValue({ enabled: false, authorizePath: "" }),
    passwordLogin: vi.fn(),
    beginPasskeyLogin: vi.fn(),
    completePasskeyLogin: vi.fn(),
    startOidcLogin: vi.fn(),
    mapLoginError,
  };
}

const expiredToMapping = (error: unknown): EnterpriseLoginErrorMapping | null =>
  (error as { detail?: string }).detail === "pending_verification_expired" ? { message: EXPIRED_MESSAGE, resetChallenge: true } : null;

async function reachCodeStep(adapter: EnterpriseLoginAdapter, feedbackMode?: "auto" | "toast"): Promise<HTMLElement> {
  view = await mount(<EnterpriseLoginController adapter={adapter} labels={labels.login} target="/app" changePasswordTarget="/pw" navigate={vi.fn()} feedbackMode={feedbackMode} />);
  await settle();
  const { host } = view;
  await input(byTestId(host, "enterprise-login-page-username") as HTMLInputElement, "alice");
  await input(byTestId(host, "enterprise-login-page-password") as HTMLInputElement, "secret");
  await click(byTestId(host, "enterprise-login-page-submit"));
  await settle();
  return host;
}

const has = (host: HTMLElement, testId: string) => host.querySelector(`[data-test-id='${testId}']`) !== null;

beforeEach(() => {
  installReducedMotion(true);
  toastBus.clear();
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  toastBus.clear();
  vi.restoreAllMocks();
});

describe("EnterpriseLoginController 二次验证挑战过期", () => {
  it("resetChallenge:退回口令一步,显示映射文案,保留用户名与口令,下次提交不带验证码", async () => {
    const adapter = adapterWith(expiredToMapping);
    vi.mocked(adapter.passwordLogin).mockRejectedValueOnce(CHALLENGE).mockRejectedValueOnce(EXPIRED).mockResolvedValue({});
    const host = await reachCodeStep(adapter);
    expect(has(host, "enterprise-login-page-need-totp")).toBe(true);

    await input(byTestId(host, "enterprise-login-page-totp") as HTMLInputElement, "123456");
    await click(byTestId(host, "enterprise-login-page-submit"));
    await settle();

    expect(has(host, "enterprise-login-page-need-totp")).toBe(false);
    expect(has(host, "enterprise-login-page-totp")).toBe(false);
    expect(host.querySelector("[role='alert']")?.textContent).toContain(EXPIRED_MESSAGE);
    expect((byTestId(host, "enterprise-login-page-username") as HTMLInputElement).value).toBe("alice");
    expect((byTestId(host, "enterprise-login-page-password") as HTMLInputElement).value).toBe("secret");

    await click(byTestId(host, "enterprise-login-page-submit"));
    await settle();
    expect(adapter.passwordLogin).toHaveBeenLastCalledWith({ username: "alice", password: "secret" });
  });

  it("toast 模式:文案走 toast,同样退回口令一步", async () => {
    const error = vi.spyOn(toast, "error");
    const adapter = adapterWith(expiredToMapping);
    vi.mocked(adapter.passwordLogin).mockRejectedValueOnce(CHALLENGE).mockRejectedValueOnce(EXPIRED);
    const host = await reachCodeStep(adapter, "toast");

    await input(byTestId(host, "enterprise-login-page-totp") as HTMLInputElement, "123456");
    await click(byTestId(host, "enterprise-login-page-submit"));
    await settle();

    expect(error).toHaveBeenCalledWith(EXPIRED_MESSAGE);
    expect(has(host, "enterprise-login-page-need-totp")).toBe(false);
  });

  it("字符串映射与未映射的错误不重置挑战:仍停在验证码一步", async () => {
    const adapter = adapterWith((reason) => ((reason as { detail?: string }).detail === "pending_verification_expired" ? EXPIRED_MESSAGE : null));
    vi.mocked(adapter.passwordLogin).mockRejectedValueOnce(CHALLENGE).mockRejectedValueOnce(EXPIRED);
    const host = await reachCodeStep(adapter);

    await input(byTestId(host, "enterprise-login-page-totp") as HTMLInputElement, "123456");
    await click(byTestId(host, "enterprise-login-page-submit"));
    await settle();

    expect(host.querySelector("[role='alert']")?.textContent).toContain(EXPIRED_MESSAGE);
    expect(has(host, "enterprise-login-page-need-totp")).toBe(true);
  });

  it("映射对象不带 resetChallenge 也不重置", async () => {
    const adapter = adapterWith(() => ({ message: EXPIRED_MESSAGE }));
    vi.mocked(adapter.passwordLogin).mockRejectedValueOnce(CHALLENGE).mockRejectedValueOnce(EXPIRED);
    const host = await reachCodeStep(adapter);

    await input(byTestId(host, "enterprise-login-page-totp") as HTMLInputElement, "123456");
    await click(byTestId(host, "enterprise-login-page-submit"));
    await settle();

    expect(has(host, "enterprise-login-page-need-totp")).toBe(true);
  });
});
