// @vitest-environment happy-dom
/**
 * 用户风险:外网打开登录页看到账号密码 / 工作账号表单(外网根本不收)、钉钉内看不到免登落地页、
 * 区域还没读到时先闪出表单;没传 `zone` 的宿主登录页被改。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePublicZone } from "../public-zone/context";
import { PUBLIC_ZONE_LABEL_CATALOG } from "../public-zone/labels";
import { toastBus } from "../toast";
import { EnterpriseLoginController, type EnterpriseLoginAdapter, type EnterpriseLoginZoneProps } from "./auth-controller";
import { installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";
import { createEnterpriseLabelCatalog } from "./label-catalog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("zh-CN", { appName: "Test", appDescription: "Test" });
const ZH = PUBLIC_ZONE_LABEL_CATALOG["zh-CN"];
let view: MountedView | null = null;

function adapter(): EnterpriseLoginAdapter {
  return {
    loadOidcStatus: vi.fn(async () => ({ enabled: true, authorizePath: "/auth/oidc/authorize", localLoginEnabled: true })),
    passwordLogin: vi.fn(),
    beginPasskeyLogin: vi.fn(),
    completePasskeyLogin: vi.fn(),
    startOidcLogin: vi.fn(),
  };
}

function Landing() {
  return <p data-test-id="landing">{usePublicZone() ? "public" : "internal"}</p>;
}

async function render(login: EnterpriseLoginAdapter, zone: EnterpriseLoginZoneProps) {
  view = await mount(<EnterpriseLoginController adapter={login} labels={labels.login} target="/app" changePasswordTarget="/pw" navigate={vi.fn()} {...zone} />);
  await settle();
  return view.host;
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
});

describe("EnterpriseLoginController 外网", () => {
  it("外网、钉钉外:只画「请在钉钉中打开」,不画任何登录表单,也不读工作账号状态", async () => {
    const login = adapter();
    const host = await render(login, { zone: "public", renderDingTalkLanding: () => <Landing />, isInDingTalk: () => false });
    const state = host.querySelector("[data-test-id='enterprise-login-page-public']");
    expect(state?.textContent).toContain(ZH.openInDingTalkTitle);
    expect(state?.textContent).toContain(ZH.openInDingTalkHint);
    expect(has(host, "enterprise-login-page-form")).toBe(false);
    expect(has(host, "enterprise-login-page-oidc-button")).toBe(false);
    expect(has(host, "landing")).toBe(false);
    expect(login.loadOidcStatus).not.toHaveBeenCalled();
  });

  it("外网、钉钉内:画宿主的免登落地页,且落地页处在外网模式里", async () => {
    const login = adapter();
    const host = await render(login, { zone: "public", renderDingTalkLanding: () => <Landing />, isInDingTalk: () => true });
    expect(host.querySelector("[data-test-id='landing']")?.textContent).toBe("public");
    expect(has(host, "enterprise-login-page-form")).toBe(false);
    expect(login.loadOidcStatus).not.toHaveBeenCalled();
  });

  it("区域还没读到:占位,不闪出表单", async () => {
    const host = await render(adapter(), { zone: null, renderDingTalkLanding: () => <Landing />, isInDingTalk: () => false });
    expect(has(host, "enterprise-login-page-zone-pending")).toBe(true);
    expect(has(host, "enterprise-login-page-form")).toBe(false);
    expect(has(host, "enterprise-login-page-oidc-button")).toBe(false);
  });

  it("公司网络 / 没传 zone:照常画登录卡", async () => {
    const internal = adapter();
    const host = await render(internal, { zone: "internal", renderDingTalkLanding: () => <Landing />, isInDingTalk: () => true });
    expect(has(host, "enterprise-login-page-oidc-button")).toBe(true);
    expect(has(host, "enterprise-login-page-local-toggle")).toBe(true);
    expect(has(host, "landing")).toBe(false);
    expect(internal.loadOidcStatus).toHaveBeenCalledTimes(1);
    await view?.unmount();
    const plain = adapter();
    const plainHost = await render(plain, {});
    expect(has(plainHost, "enterprise-login-page-local-toggle")).toBe(true);
    expect(has(plainHost, "enterprise-login-page-public")).toBe(false);
    expect(plain.loadOidcStatus).toHaveBeenCalledTimes(1);
  });
});
