// @vitest-environment happy-dom
/**
 * 用户风险:工作账号回调拿到令牌却不跳转 / 跳到站外;缺令牌时没有返回登录的出路;
 * 改密成功后会话没清、还停在原页;返回链接整页刷新(没走宿主路由)。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider } from "../router";
import { UiLocaleProvider } from "../ui-locale";
import { byTestId, click, fill, mount, settle, type MountedView } from "./behavior-test-utils";
import { EnterpriseOidcCompletePage } from "./oidc-complete-page";
import { EnterprisePasswordPage } from "./password-page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => {
  window.history.replaceState(null, "", "/zh-CN/login/oidc-complete");
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("EnterpriseOidcCompletePage", () => {
  it("保存令牌、记住登录方式、按 next 替换跳转并抹掉片段", async () => {
    window.history.replaceState(null, "", "/zh-CN/login/oidc-complete#token=abc&next=%2Fzh-CN%2Fapp%2Forders");
    const navigate = vi.fn();
    const persistToken = vi.fn();
    const rememberOidc = vi.fn();
    view = await mount(<EasyRouterProvider router={{ navigate }}><EnterpriseOidcCompletePage locale="zh-CN" persistToken={persistToken} rememberOidc={rememberOidc} testId="oidc" /></EasyRouterProvider>);
    await settle();
    expect(persistToken).toHaveBeenCalledWith("abc");
    expect(rememberOidc).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/zh-CN/app/orders", { replace: true });
    expect(window.location.hash).toBe("");
  });

  it("站外 next 退回缺省目标", async () => {
    window.history.replaceState(null, "", "/zh-CN/login/oidc-complete#token=abc&next=%2F%2Fevil.example.com");
    const navigate = vi.fn();
    view = await mount(<EasyRouterProvider router={{ navigate }}><EnterpriseOidcCompletePage locale="zh-CN" persistToken={() => undefined} /></EasyRouterProvider>);
    await settle();
    expect(navigate).toHaveBeenCalledWith("/zh-CN/app", { replace: true });
  });

  it("缺令牌:显示默认文案与指向登录页的按钮链接", async () => {
    view = await mount(<UiLocaleProvider locale="en"><EnterpriseOidcCompletePage locale="en" persistToken={() => undefined} /></UiLocaleProvider>);
    await settle();
    const back = byTestId(view.host, "oidc-complete-back-to-login");
    expect(back.tagName).toBe("A");
    expect(back.getAttribute("href")).toBe("/en/login");
    expect(back.textContent).toBe("Back to sign in");
  });
});

describe("EnterprisePasswordPage", () => {
  it("非强制:返回链接指向账号安全页,走路由", async () => {
    const navigate = vi.fn();
    view = await mount(
      <EasyRouterProvider router={{ navigate }}>
        <EnterprisePasswordPage locale="zh-CN" forced={false} onSubmit={async () => undefined} clearLocalSession={() => undefined} testId="pwd" />
      </EasyRouterProvider>,
    );
    // testId 落在页面外壳根节点,子部件由它派生。
    expect(byTestId(view.host, "pwd").getAttribute("data-enterprise-surface")).toBe("password-settings");
    const back = byTestId(view.host, "pwd-back");
    expect(back.getAttribute("href")).toBe("/zh-CN/app/settings/security");
    await click(back);
    expect(navigate).toHaveBeenCalledWith("/zh-CN/app/settings/security", { replace: undefined, scroll: undefined });
  });

  it("强制:显示强制提示,不给返回链接", async () => {
    view = await mount(<EnterprisePasswordPage locale="zh-CN" forced onSubmit={async () => undefined} clearLocalSession={() => undefined} />);
    expect(view.host.querySelector("[data-test-id='change-password-back']")).toBeNull();
    expect(view.host.textContent).toContain("继续使用前必须修改临时密码。");
    expect(byTestId(view.host, "change-password-forced-notice").textContent).toContain("继续使用前必须修改临时密码。");
  });

  it("改密成功:结束会话、清登录方式、替换到登录页", async () => {
    const navigate = vi.fn();
    const clearLocalSession = vi.fn();
    const clearAuthMethod = vi.fn();
    const onSubmit = vi.fn(async () => undefined);
    view = await mount(
      <EasyRouterProvider router={{ navigate }}>
        <EnterprisePasswordPage locale="zh-CN" forced onSubmit={onSubmit} clearLocalSession={clearLocalSession} clearAuthMethod={clearAuthMethod} />
      </EasyRouterProvider>,
    );
    const inputs = [...view.host.querySelectorAll("input[type='password']")] as HTMLInputElement[];
    await fill(inputs[0]!, "old-password");
    await fill(inputs[1]!, "new-password-1");
    await fill(inputs[2]!, "new-password-1");
    const form = byTestId(view.host, "change-password-form");
    await act(async () => { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    await settle();
    expect(onSubmit).toHaveBeenCalledWith("old-password", "new-password-1");
    expect(clearLocalSession).toHaveBeenCalledTimes(1);
    expect(clearAuthMethod).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/zh-CN/login?password_changed=1", { replace: true });
  });
});
