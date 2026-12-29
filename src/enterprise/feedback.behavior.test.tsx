// @vitest-environment happy-dom
/**
 * User risk: toast-only warnings/failures must not also rewrite the page, and
 * permission denial must never strand a user when a host forgets an override.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast, toastBus } from "../toast";
import { EnterpriseAccessSettingsSurface, type EnterpriseAccessSettingsAdapter } from "./access-settings-surface";
import { EnterpriseLoginController, type EnterpriseLoginAdapter } from "./auth-controller";
import { EnterpriseAuthorizationWorkspace, type EnterpriseAuthorizationAdapter, type EnterpriseAuthzStatus } from "./authorization-workspace";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import { EnterpriseGeneralSettingsSurface, type EnterpriseGeneralSettingsAdapter, type EnterpriseGeneralSettingsValue } from "./general-settings-surface";
import { EnterprisePasswordRecoverySurface } from "./page-frames";
import { EnterpriseAccountSecuritySurface, type EnterpriseSecurityAdapter } from "./security-workspace";
// 第二因素部件是按需分包:先静态求值,首次挂载里 lazy 的 import() 从模块缓存取,act 内即揭示。
import "./security-passkeys";
import "./security-totp";
import { EnterpriseUpstreamHealthController, type EnterpriseUpstreamHealthAdapter } from "./upstream-health-controller";
import { byTestId, click, input, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("en", { appName: "Test", appDescription: "Test" });
let view: MountedView | null = null;

interface TotpRefreshCase {
  enabled: boolean;
  statusTestId: string;
  actionTestId: string;
}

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

describe("permission-denial recovery", () => {
  it("renders a default navigation action for every toast-mode denial when callers omit actions", async () => {
    window.history.replaceState(null, "", "/en/app/settings/access");
    const denied = [
      <EnterpriseAccountSecuritySurface
        key="security"
        adapter={{} as EnterpriseSecurityAdapter}
        labels={labels.security}
        permissions={{ password: false, totpStatus: false, createTotp: false, disableTotp: false, viewPasskeys: false, canRegisterPasskeys: false, canDeletePasskeys: false }}
        feedbackMode="toast"
      />,
      <EnterpriseAccessSettingsSurface
        key="access"
        adapter={{} as EnterpriseAccessSettingsAdapter}
        labels={labels.access}
        permissions={{ viewIdentity: false, manageIdentity: false, viewAuthorization: false, manageAuthorization: false }}
        locale="en"
        feedbackMode="toast"
      />,
      <EnterpriseUpstreamHealthController
        key="upstream"
        adapter={{} as EnterpriseUpstreamHealthAdapter}
        labels={labels.upstream}
        locale="en"
        canView={false}
        canManage={false}
        feedbackMode="toast"
      />,
    ];

    view = await mount(<>{denied}</>);
    const states = [...view.host.querySelectorAll("[data-test-id$='-denied']")];
    expect(states).toHaveLength(3);
    for (const state of states) {
      const link = state.querySelector("a");
      expect(new URL(link!.href).pathname).toBe("/en/app");
      expect(link?.textContent).toBe("Back to workbench");
    }
    expect(toastBus.getSnapshot()).toHaveLength(0);
  });
});

describe("authentication warning transitions", () => {
  it("warns exactly once on entry to an unsupported passkey pane and renders no inline warning paragraph", async () => {
    Object.defineProperty(window, "PublicKeyCredential", { configurable: true, value: undefined });
    const warning = vi.spyOn(toast, "warning");
    const adapter: EnterpriseLoginAdapter = {
      loadOidcStatus: vi.fn().mockResolvedValue({ enabled: false, authorizePath: "" }),
      passwordLogin: vi.fn().mockRejectedValue({
        status: 401,
        detail: { code: "REQUIRE_SECOND_FACTOR", methods: ["passkey"] },
      }),
      beginPasskeyLogin: vi.fn(),
      completePasskeyLogin: vi.fn(),
      startOidcLogin: vi.fn(),
    };
    const login = (
      <EnterpriseLoginController
        adapter={adapter}
        labels={labels.login}
        target="/app"
        changePasswordTarget="/change-password"
        navigate={vi.fn()}
        feedbackMode="toast"
      />
    );

    view = await mount(login);
    await settle();
    await input(byTestId(view.host, "enterprise-login-page-username") as HTMLInputElement, "admin");
    await input(byTestId(view.host, "enterprise-login-page-password") as HTMLInputElement, "secret");
    await click(byTestId(view.host, "enterprise-login-page-submit"));
    await settle();

    expect(byTestId(view.host, "enterprise-login-page-passkey-pane")).toBeTruthy();
    expect(view.host.querySelector("p[data-test-id='enterprise-login-page-passkey-unsupported']")).toBeNull();
    expect(warning).toHaveBeenCalledTimes(1);
    expect(warning).toHaveBeenCalledWith(labels.login.passkeyUnsupported, { id: "login-passkey-unsupported" });

    await view.rerender(login);
    await settle();
    expect(warning).toHaveBeenCalledTimes(1);
  });

  it("warns once on forced-password route entry and keeps the warning sentence out of the page", async () => {
    const warning = vi.spyOn(toast, "warning");
    const surface = (forced: boolean) => (
      <EnterprisePasswordRecoverySurface
        title="Change password"
        forced={forced}
        forcedNotice="Set a new password before continuing."
        feedbackMode="toast"
      >
        <form>password fields</form>
      </EnterprisePasswordRecoverySurface>
    );

    view = await mount(surface(false));
    await view.rerender(surface(true));
    await settle();
    expect(warning).toHaveBeenCalledTimes(1);
    expect(warning).toHaveBeenCalledWith("Set a new password before continuing.", { id: "forced-password-notice" });
    expect(view.host.textContent).not.toContain("Set a new password before continuing.");

    await view.rerender(surface(true));
    await settle();
    expect(warning).toHaveBeenCalledTimes(1);

    await view.rerender(
      <EnterprisePasswordRecoverySurface
        title="Change password"
        forced
        forcedNotice="Updated copy for the same forced pane."
        feedbackMode="toast"
      >
        <form>password fields</form>
      </EnterprisePasswordRecoverySurface>,
    );
    await settle();
    expect(warning).toHaveBeenCalledTimes(1);
  });

  it("does not warn again when a repeated password response keeps the same unsupported passkey pane active", async () => {
    Object.defineProperty(window, "PublicKeyCredential", { configurable: true, value: undefined });
    const warning = vi.spyOn(toast, "warning");
    const adapter: EnterpriseLoginAdapter = {
      loadOidcStatus: vi.fn().mockResolvedValue({ enabled: false, authorizePath: "" }),
      passwordLogin: vi.fn().mockRejectedValue({
        status: 401,
        detail: { code: "REQUIRE_SECOND_FACTOR", methods: ["passkey"] },
      }),
      beginPasskeyLogin: vi.fn(),
      completePasskeyLogin: vi.fn(),
      startOidcLogin: vi.fn(),
    };

    view = await mount(
      <EnterpriseLoginController
        adapter={adapter}
        labels={labels.login}
        target="/app"
        changePasswordTarget="/change-password"
        navigate={vi.fn()}
        feedbackMode="toast"
      />,
    );
    await settle();
    await input(byTestId(view.host, "enterprise-login-page-username") as HTMLInputElement, "admin");
    await input(byTestId(view.host, "enterprise-login-page-password") as HTMLInputElement, "secret");
    await click(byTestId(view.host, "enterprise-login-page-submit"));
    await settle();

    const form = byTestId(view.host, "enterprise-login-page-form");
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await settle();

    expect(adapter.passwordLogin).toHaveBeenCalledTimes(2);
    expect(byTestId(view.host, "enterprise-login-page-passkey-pane")).toBeTruthy();
    expect(warning).toHaveBeenCalledTimes(1);
  });
});

describe("retained data and neutral recovery", () => {
  it("recovers from an initial failure, retains successful data after a failed refresh, and never renders failure copy or fabricated empty values", async () => {
    const status: EnterpriseAuthzStatus = {
      easyauth: { configured: true, hasCredential: true },
      principal: {},
      catalog: {},
      snapshots: {},
    };
    const responses = [
      () => Promise.reject(new Error("offline")),
      () => Promise.resolve(status),
      () => Promise.reject(new Error("offline again")),
    ];
    const adapter = {
      loadStatus: vi.fn(() => responses.shift()?.() ?? Promise.resolve(status)),
    } as unknown as EnterpriseAuthorizationAdapter;

    view = await mount(
      <EnterpriseAuthorizationWorkspace
        adapter={adapter}
        labels={labels.access.authorization}
        locale="en"
        canManage={false}
        section="authorization"
        feedbackMode="toast"
      />,
    );
    await settle(20);

    const recovery = () => [...view!.host.querySelectorAll("button")].find((button) => button.textContent === labels.access.authorization.refresh);
    expect(byTestId(view.host, "enterprise-authorization-workspace-load-missing").textContent?.match(/—/g)).toHaveLength(2);
    expect(view.host.textContent).not.toContain(labels.access.authorization.loadFailed);
    expect(view.host.textContent).not.toContain(labels.access.authorization.empty);
    expect(view.host.textContent).not.toMatch(/\b0\b/);
    expect(recovery()).toBeTruthy();

    await click(recovery()!);
    await settle(20);
    expect(byTestId(view.host, "enterprise-authorization-workspace-integration-status-card")).toBeTruthy();
    expect(view.host.textContent).toContain(labels.access.authorization.configured);
    expect(recovery()).toBeTruthy();

    await click(recovery()!);
    await settle(20);
    expect(byTestId(view.host, "enterprise-authorization-workspace-integration-status-card")).toBeTruthy();
    expect(view.host.querySelector("[data-test-id='enterprise-authorization-workspace-load-missing']")).toBeNull();
    expect(view.host.textContent).not.toContain(labels.access.authorization.loadFailed);
    expect(recovery()).toBeTruthy();
    expect(adapter.loadStatus).toHaveBeenCalledTimes(3);
  });

  it.each([
    { enabled: true, statusTestId: "enterprise-security-settings-totp-enabled-label", actionTestId: "enterprise-security-settings-totp-disable-btn" },
    { enabled: false, statusTestId: "enterprise-security-settings-totp-disabled-label", actionTestId: "enterprise-security-settings-totp-enable-btn" },
  ] satisfies TotpRefreshCase[])("retains a known TOTP status and action after a rejected refresh ($statusTestId)", async ({ enabled, statusTestId, actionTestId }: TotpRefreshCase) => {
    const failure = vi.spyOn(toast, "error");
    const adapter = {
      loadTotpStatus: vi.fn()
        .mockResolvedValueOnce({ enabled })
        .mockRejectedValueOnce(new Error("offline")),
      beginTotp: vi.fn(),
      disableTotp: vi.fn(),
    } as unknown as EnterpriseSecurityAdapter;

    view = await mount(
      <EnterpriseAccountSecuritySurface
        adapter={adapter}
        labels={labels.security}
        permissions={{ password: false, totpStatus: true, createTotp: true, disableTotp: true, viewPasskeys: false, canRegisterPasskeys: false, canDeletePasskeys: false }}
        feedbackMode="toast"
      />,
    );
    await settle(20);
    const status = byTestId(view.host, statusTestId);
    const action = byTestId(view.host, actionTestId);

    await click(byTestId(view.host, "enterprise-security-settings-totp-status-retry"));
    await settle(20);

    expect(byTestId(view.host, statusTestId)).toBe(status);
    expect(byTestId(view.host, actionTestId)).toBe(action);
    expect(view.host.querySelector("[data-test-id='enterprise-security-settings-totp-status-missing']")).toBeNull();
    expect(view.host.textContent).not.toContain(labels.security.statusFailed);
    expect(failure).toHaveBeenCalledWith(labels.security.statusFailed);
    expect(adapter.loadTotpStatus).toHaveBeenCalledTimes(2);
  });

  it("keeps a successfully loaded general form enabled and unchanged after a rejected refresh", async () => {
    const failure = vi.spyOn(toast, "error");
    const known: EnterpriseGeneralSettingsValue = {
      titleZh: "学习工作台",
      titleEn: "Example Admin",
      subtitleZh: "企业学习",
      subtitleEn: "Enterprise learning",
      footerHtmlZh: "<strong>已知页脚</strong>",
      footerHtmlEn: "<strong>Known footer</strong>",
      logoDataUrl: null,
    };
    const adapter = {
      load: vi.fn()
        .mockResolvedValueOnce(known)
        .mockRejectedValueOnce(new Error("offline")),
      save: vi.fn(),
    } as unknown as EnterpriseGeneralSettingsAdapter;

    view = await mount(
      <EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels.generalSettings} feedbackMode="toast" />,
    );
    await settle(20);
    const title = byTestId(view.host, "general-settings-page-title-zh") as HTMLInputElement;
    const chinese = byTestId(view.host, "general-settings-page-footer-html-zh") as HTMLTextAreaElement;
    const save = byTestId(view.host, "general-settings-page-save") as HTMLButtonElement;

    await click(byTestId(view.host, "general-settings-page-refresh"));
    await settle(20);

    expect(byTestId(view.host, "general-settings-page-title-zh")).toBe(title);
    expect(byTestId(view.host, "general-settings-page-footer-html-zh")).toBe(chinese);
    expect(title.value).toBe(known.titleZh);
    expect(chinese.value).toBe(known.footerHtmlZh);
    expect(title.disabled).toBe(false);
    expect(chinese.disabled).toBe(false);
    expect(save.disabled).toBe(false);
    expect(view.host.textContent).not.toContain(labels.generalSettings.loadFailed);
    expect(failure).toHaveBeenCalledWith(labels.generalSettings.loadFailed);
  });
});

describe("login credential-error classification with host-normalized Error.message", () => {
  it("classifies by error.detail when the host API layer replaces Error.message with a generic sentence", async () => {
    const credentialError = Object.assign(new Error("请求失败，请稍后重试"), { detail: "用户名或密码错误" });
    const adapter: EnterpriseLoginAdapter = {
      loadOidcStatus: vi.fn().mockResolvedValue({ enabled: false, authorizePath: "" }),
      passwordLogin: vi.fn().mockRejectedValue(credentialError),
      beginPasskeyLogin: vi.fn(),
      completePasskeyLogin: vi.fn(),
      startOidcLogin: vi.fn(),
    };
    view = await mount(
      <EnterpriseLoginController
        adapter={adapter}
        labels={labels.login}
        target="/app"
        changePasswordTarget="/change-password"
        navigate={vi.fn()}
      />,
    );
    await settle();
    await input(byTestId(view.host, "enterprise-login-page-username") as HTMLInputElement, "admin");
    await input(byTestId(view.host, "enterprise-login-page-password") as HTMLInputElement, "wrong");
    await click(byTestId(view.host, "enterprise-login-page-submit"));
    await settle();

    expect(view.host.textContent).toContain(labels.login.invalidCredentials);
    expect(view.host.textContent).not.toContain(labels.login.unknownError);
    expect(toastBus.getSnapshot()).toHaveLength(0);
  });
});

describe("用户授权 one-click refresh sweep", () => {
  const authz = labels.access.authorization;
  const row = (userId: string) => ({
    userId, displayName: userId, grantCount: 1, snapshotVersion: "v1", roleGroups: ["ops"],
    fetchedAt: "2026-01-01T00:00:00.000Z", expiresAt: "2027-01-01T00:00:00.000Z", expired: false,
  });

  /** Inline host: no `feedbackMode`, so failures land in the page. */
  function workspace(refreshSnapshot: (userId: string) => Promise<unknown>) {
    const adapter = {
      loadStatus: vi.fn().mockResolvedValue({ easyauth: { configured: true, hasCredential: true }, principal: {}, catalog: {}, snapshots: {} }),
      loadCatalog: vi.fn().mockResolvedValue([]),
      loadSnapshots: vi.fn().mockResolvedValue([row("u1"), row("u2"), row("u3")]),
      refreshSnapshot: vi.fn(refreshSnapshot),
    } as unknown as EnterpriseAuthorizationAdapter;
    return <EnterpriseAuthorizationWorkspace adapter={adapter} labels={authz} locale="en" canManage section="authorization" />;
  }

  it("refreshes every listed user one request at a time and reports a single aggregate failure", async () => {
    const order: string[] = [];
    let inFlight = 0;
    let peak = 0;
    view = await mount(workspace(async (userId) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      order.push(userId);
      try {
        await new Promise((resolve) => window.setTimeout(resolve, 1));
        if (userId === "u1") throw new Error("offline");
        return row(userId);
      } finally {
        inFlight -= 1;
      }
    }));
    await settle(20);

    await click(byTestId(view.host, "enterprise-authorization-workspace-snapshots-refresh-all"));
    await settle(40);

    // Strictly serial, and a failed first row does not strand the rest.
    expect(peak).toBe(1);
    expect(order).toEqual(["u1", "u2", "u3"]);
    // One aggregate sentence survives the later successes, instead of being cleared by them.
    expect(view.host.textContent).toContain(authz.refreshFailed!);
  });

  it("bulk refresh spins via busy and keeps its label while refreshing all", async () => {
    let release: () => void = () => undefined;
    view = await mount(workspace(() => new Promise((resolve) => { release = () => resolve(row("u1")); })));
    await settle(20);
    const bulk = () => byTestId(view!.host, "enterprise-authorization-workspace-snapshots-refresh-all");
    expect(bulk().getAttribute("aria-busy")).not.toBe("true");
    bulk().focus();
    await click(bulk());
    expect(bulk().getAttribute("aria-busy")).toBe("true");
    // 自己在途只走 busy(aria-disabled),不写原生 disabled:焦点不掉到 <body>。
    expect((bulk() as HTMLButtonElement).disabled).toBe(false);
    expect(bulk().getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(bulk());
    expect(bulk().textContent).toBe(authz.refreshAll ?? authz.refresh);
    for (let i = 0; i < 3; i += 1) {
      await act(async () => { release(); });
      await settle(20);
    }
    expect(bulk().getAttribute("aria-busy")).not.toBe("true");
  });

  it("keeps the bulk button locked while a single-row refresh is still in flight", async () => {
    let release: () => void = () => undefined;
    view = await mount(workspace(() => new Promise((resolve) => { release = () => resolve(row("u1")); })));
    await settle(20);
    const bulk = () => byTestId(view!.host, "enterprise-authorization-workspace-snapshots-refresh-all") as HTMLButtonElement;
    expect(bulk().disabled).toBe(false);

    await click(byTestId(view.host, "enterprise-authorization-workspace-snapshots-refresh-u1"));
    expect(bulk().disabled).toBe(true);
    // 行按钮在途:busy 转圈,文案仍是「刷新」(不换成「正在刷新」)。
    const rowButton = byTestId(view.host, "enterprise-authorization-workspace-snapshots-refresh-u1");
    expect(rowButton.getAttribute("aria-busy")).toBe("true");
    expect(rowButton.textContent).toBe(authz.refresh);

    await act(async () => { release(); });
    await settle(20);
    expect(bulk().disabled).toBe(false);
  });
});
