// @vitest-environment happy-dom
/**
 * User risk: when an admin disables the app in EasyAuth (or its access credential
 * breaks), a signed-in user must be told to contact the system administrator —
 * never offered 「申请权限」, which can't succeed.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { APP_ACCESS_LABEL_CATALOG, EnterpriseAppAccessState, type EnterpriseAppAccessStateProps } from "./app-access-state";
import { byTestId, click, mount, type MountedView } from "./behavior-test-utils";
import { createEnterpriseLabelCatalog } from "./label-catalog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const brand = { appName: "测试", appDescription: "测试" };
const zhLabels = createEnterpriseLabelCatalog("zh-CN", brand).appAccess;

let view: MountedView | null = null;

function props(overrides: Partial<EnterpriseAppAccessStateProps> = {}): EnterpriseAppAccessStateProps {
  return {
    state: "disabled",
    identity: { displayName: "张三", secondaryLabel: "zhangsan@example.com", avatarUrl: null },
    onRecheck: vi.fn(),
    onLogout: vi.fn(),
    labels: zhLabels,
    ...overrides,
  };
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

describe("EnterpriseAppAccessState", () => {
  it("renders the disabled page with identity, recheck and logout, and no request-access action", async () => {
    view = await mount(<EnterpriseAppAccessState {...props()} />);
    const page = byTestId(view.host, "app-access-state");
    expect(page.getAttribute("data-state")).toBe("disabled");
    const headings = view.host.querySelectorAll("h1");
    expect(headings).toHaveLength(1);
    expect(headings[0]?.textContent).toBe("该应用已被管理员停用");
    expect(view.host.textContent).toContain("如需继续使用，请联系系统管理员重新启用。");
    expect(byTestId(view.host, "app-access-state-name").textContent).toBe("张三");
    expect(byTestId(view.host, "app-access-state-secondary").textContent).toBe("zhangsan@example.com");
    expect(byTestId(view.host, "app-access-state-recheck").textContent).toContain("重试");
    expect(byTestId(view.host, "app-access-state-logout").textContent).toContain("退出登录");
    expect(view.host.textContent).not.toContain("申请权限");
    expect(view.host.querySelector("a")).toBeNull();
    expect(view.host.querySelector("[data-test-id='permission-onboarding-request']")).toBeNull();
  });

  it("renders the credential-invalid copy", async () => {
    view = await mount(<EnterpriseAppAccessState {...props({ state: "credential_invalid" })} />);
    expect(byTestId(view.host, "app-access-state").getAttribute("data-state")).toBe("credential_invalid");
    expect(view.host.querySelector("h1")?.textContent).toBe("应用接入凭据已失效");
    expect(view.host.textContent).toContain("请联系系统管理员更新接入凭据后重试。");
    expect(view.host.textContent).not.toContain("申请权限");
    expect(view.host.querySelector("a")).toBeNull();
  });

  it("calls onRecheck and onLogout from their buttons", async () => {
    const p = props();
    view = await mount(<EnterpriseAppAccessState {...p} />);
    await click(byTestId(view.host, "app-access-state-recheck"));
    expect(p.onRecheck).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "app-access-state-logout"));
    expect(p.onLogout).toHaveBeenCalledTimes(1);
  });

  it("leaves the recheck button idle again after onRecheck rejects", async () => {
    let rejectRecheck!: (reason?: unknown) => void;
    const onRecheck = vi.fn(() => new Promise<void>((_, reject) => { rejectRecheck = reject; }));
    view = await mount(<EnterpriseAppAccessState {...props({ onRecheck })} />);
    const button = byTestId(view.host, "app-access-state-recheck") as HTMLButtonElement;
    await click(button);
    expect(button.getAttribute("aria-busy")).toBe("true");
    await act(async () => {
      rejectRecheck(new Error("me failed"));
    });
    expect(button.hasAttribute("aria-busy")).toBe(false);
  });

  it("rechecks when the window regains focus", async () => {
    const onRecheck = vi.fn();
    view = await mount(<EnterpriseAppAccessState {...props({ onRecheck })} />);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(onRecheck).toHaveBeenCalledTimes(1);
  });

  it("ships the appAccess strings in both locales", () => {
    const zh = createEnterpriseLabelCatalog("zh-CN", brand).appAccess;
    expect(zh).toEqual({
      disabledTitle: "该应用已被管理员停用",
      disabledBody: "如需继续使用，请联系系统管理员重新启用。",
      credentialTitle: "应用接入凭据已失效",
      credentialBody: "请联系系统管理员更新接入凭据后重试。",
      recheck: "重试",
      logout: "退出登录",
    });
    const en = createEnterpriseLabelCatalog("en", brand).appAccess;
    for (const value of Object.values(en)) expect(value.trim()).not.toBe("");
    expect(en.recheck).toBe(createEnterpriseLabelCatalog("en", brand).permissionOnboarding.recheck);
  });

  it("renders English copy without a request-access action", async () => {
    const labels = createEnterpriseLabelCatalog("en", brand).appAccess;
    view = await mount(<EnterpriseAppAccessState {...props({ labels })} />);
    expect(view.host.querySelector("h1")?.textContent).toBe(labels.disabledTitle);
    expect(view.host.textContent).not.toContain("Request permission");
  });

  it("falls back to APP_ACCESS_LABEL_CATALOG by locale and merges partial labels", async () => {
    view = await mount(<EnterpriseAppAccessState {...props({ labels: { recheck: "再查一次" }, locale: "en" })} />);
    expect(view.host.querySelector("h1")?.textContent).toBe(APP_ACCESS_LABEL_CATALOG.en.disabledTitle);
    expect(byTestId(view.host, "app-access-state-recheck").textContent).toContain("再查一次");
    expect(byTestId(view.host, "app-access-state-logout").textContent).toContain(APP_ACCESS_LABEL_CATALOG.en.logout);
  });

  it("derives every part from testId", async () => {
    view = await mount(<EnterpriseAppAccessState {...props({ testId: "blocked" })} />);
    expect(byTestId(view.host, "blocked").getAttribute("data-state")).toBe("disabled");
    expect(byTestId(view.host, "blocked-recheck")).toBeTruthy();
    expect(byTestId(view.host, "blocked-logout")).toBeTruthy();
    expect(byTestId(view.host, "blocked-user")).toBeTruthy();
    expect(view.host.querySelector("[data-test-id^='app-access-state']")).toBeNull();
  });
});
