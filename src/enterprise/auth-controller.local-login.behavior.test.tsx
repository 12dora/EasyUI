// @vitest-environment happy-dom
/**
 * User risk: OIDC-only deployments must not flash or expose the local
 * username/password form, while local-only deployments (old backends, status
 * load failures) must never be locked out of the login page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast, toastBus } from "../toast";
import { EnterpriseLoginController, type EnterpriseLoginAdapter, type EnterpriseOidcStatus } from "./auth-controller";
import { EnterpriseCredentialLoginSurface, type EnterpriseCredentialLoginProps } from "./auth-surfaces";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import { byTestId, click, input, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("en", { appName: "Test", appDescription: "Test" });
let view: MountedView | null = null;

function adapterWith(loadOidcStatus: () => Promise<EnterpriseOidcStatus>): EnterpriseLoginAdapter {
  return {
    loadOidcStatus: vi.fn(loadOidcStatus),
    passwordLogin: vi.fn().mockResolvedValue({}),
    beginPasskeyLogin: vi.fn(),
    completePasskeyLogin: vi.fn(),
    startOidcLogin: vi.fn(),
  };
}

async function mountController(adapter: EnterpriseLoginAdapter): Promise<MountedView> {
  view = await mount(
    <EnterpriseLoginController adapter={adapter} labels={labels.login} target="/app" changePasswordTarget="/change-password" navigate={vi.fn()} />,
  );
  await settle();
  return view;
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

describe("EnterpriseLoginController local sign-in visibility", () => {
  it("paints no local form or divider while the OIDC status is still loading", async () => {
    const { host } = await mountController(adapterWith(() => new Promise<EnterpriseOidcStatus>(() => undefined)));

    expect(has(host, "enterprise-login-page-oidc-button")).toBe(true);
    expect(has(host, "enterprise-login-page-form")).toBe(false);
    expect(has(host, "enterprise-login-page-username")).toBe(false);
    expect(host.textContent).not.toContain(labels.login.oidcDivider);
    expect(has(host, "enterprise-login-page-local-placeholder")).toBe(true);
    expect(byTestId(host, "enterprise-login-page-local-placeholder").querySelector("input, button")).toBeNull();
  });

  it("shows only the work-account button when the backend disables local sign-in", async () => {
    const { host } = await mountController(adapterWith(async () => ({ enabled: true, authorizePath: "/auth/oidc/authorize", localLoginEnabled: false })));

    expect(has(host, "enterprise-login-page-oidc-button")).toBe(true);
    expect(has(host, "enterprise-login-page-form")).toBe(false);
    expect(has(host, "enterprise-login-page-local-placeholder")).toBe(false);
    expect(has(host, "enterprise-login-page-unavailable")).toBe(false);
    expect(has(host, "enterprise-login-page-local-toggle")).toBe(false);
    expect(host.textContent).not.toContain(labels.login.oidcDivider);
  });

  it("collapses the local form behind a link when work-account sign-in is available", async () => {
    const { host } = await mountController(adapterWith(async () => ({ enabled: true, authorizePath: "/auth/oidc/authorize" })));

    expect(has(host, "enterprise-login-page-oidc-button")).toBe(true);
    expect(has(host, "enterprise-login-page-form")).toBe(false);
    expect(has(host, "enterprise-login-page-username")).toBe(false);
    expect(host.textContent).not.toContain(labels.login.oidcDivider);
    const toggle = byTestId(host, "enterprise-login-page-local-toggle");
    expect(toggle.textContent).toBe(labels.login.localLoginLink);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("labels the collapsed entry as the emergency sign-in when the backend says so", async () => {
    const { host } = await mountController(adapterWith(async () => ({ enabled: true, authorizePath: "/auth/oidc/authorize", localLoginEnabled: true, localLoginEmergency: true })));

    expect(byTestId(host, "enterprise-login-page-local-toggle").textContent).toBe(labels.login.localLoginEmergencyLink);
    expect(has(host, "enterprise-login-page-form")).toBe(false);

    await click(byTestId(host, "enterprise-login-page-local-toggle"));
    expect(has(host, "enterprise-login-page-form")).toBe(true);
    expect(host.textContent).toContain(labels.login.localLoginEmergencyLink);
    expect(host.textContent).not.toContain(labels.login.oidcDivider);
  });

  it("expands on click, focuses the username field and keeps the regular divider", async () => {
    const { host } = await mountController(adapterWith(async () => ({ enabled: true, authorizePath: "/auth/oidc/authorize", localLoginEnabled: true })));

    await click(byTestId(host, "enterprise-login-page-local-toggle"));
    await settle();

    expect(has(host, "enterprise-login-page-local-toggle")).toBe(false);
    expect(has(host, "enterprise-login-page-form")).toBe(true);
    expect(host.textContent).toContain(labels.login.oidcDivider);
    expect(document.activeElement).toBe(byTestId(host, "enterprise-login-page-username"));
  });

  it("starts collapsed again on every mount (no persistence)", async () => {
    const adapter = adapterWith(async () => ({ enabled: true, authorizePath: "/auth/oidc/authorize" }));
    const first = await mountController(adapter);
    await click(byTestId(first.host, "enterprise-login-page-local-toggle"));
    await view?.unmount();

    const second = await mountController(adapter);
    expect(has(second.host, "enterprise-login-page-form")).toBe(false);
    expect(has(second.host, "enterprise-login-page-local-toggle")).toBe(true);
  });

  it("shows the local form directly when work-account sign-in is not enabled", async () => {
    const { host } = await mountController(adapterWith(async () => ({ enabled: false, authorizePath: "" })));

    expect(has(host, "enterprise-login-page-form")).toBe(true);
    expect(has(host, "enterprise-login-page-local-toggle")).toBe(false);
  });

  it("renders the unavailable state when both work-account and local sign-in are disabled", async () => {
    const { host } = await mountController(adapterWith(async () => ({ enabled: false, authorizePath: "", localLoginEnabled: false })));

    expect(byTestId(host, "enterprise-login-page-unavailable").textContent).toContain(labels.login.unavailableTitle);
    expect(host.textContent).toContain(labels.login.unavailableDescription);
    expect(has(host, "enterprise-login-page-oidc-button")).toBe(false);
    expect(has(host, "enterprise-login-page-form")).toBe(false);
  });

  it("keeps the local form when the status request fails", async () => {
    const { host } = await mountController(adapterWith(() => Promise.reject(new Error("offline"))));

    expect(has(host, "enterprise-login-page-oidc-status-error")).toBe(true);
    expect(has(host, "enterprise-login-page-form")).toBe(true);
    expect(has(host, "enterprise-login-page-unavailable")).toBe(false);
  });

  it("keeps the typed local form mounted and focused while a retry is in flight", async () => {
    let resolveRetry: (status: EnterpriseOidcStatus) => void = () => undefined;
    const responses = [
      () => Promise.reject(new Error("offline")),
      () => new Promise<EnterpriseOidcStatus>((resolve) => { resolveRetry = resolve; }),
    ];
    const { host } = await mountController(adapterWith(() => responses.shift()!()));
    const username = byTestId(host, "enterprise-login-page-username") as HTMLInputElement;
    await input(username, "admin");
    username.focus();

    expect(byTestId(host, "enterprise-login-page-oidc-retry").className).toContain("border-hairline-strong"); // 提示动作一律描边
    await click(byTestId(host, "enterprise-login-page-oidc-retry"));
    await settle();
    expect(byTestId(host, "enterprise-login-page-oidc-button").textContent).toContain(labels.login.oidcLoading);
    expect(has(host, "enterprise-login-page-local-placeholder")).toBe(false);
    expect(byTestId(host, "enterprise-login-page-username")).toBe(username);
    expect(username.value).toBe("admin");
    expect(document.activeElement).toBe(username);

    resolveRetry({ enabled: true, authorizePath: "/auth/oidc/authorize" });
    await settle();
    expect(byTestId(host, "enterprise-login-page-username")).toBe(username);
    expect(username.value).toBe("admin");
  });
});

describe("EnterpriseLoginController work-account hint after a failed local sign-in", () => {
  const credentialError = Object.assign(new Error("invalid username or password"), { status: 401, detail: "invalid username or password" });
  const hintText = labels.login.localLoginWorkAccountHint!.replace("{oidcLogin}", labels.login.oidcLogin);
  const OIDC_ON: EnterpriseOidcStatus = { enabled: true, authorizePath: "/auth/oidc/authorize" };

  async function failLogin(status: EnterpriseOidcStatus, failure: unknown, options: { expand?: boolean; feedbackMode?: "auto" | "toast" } = {}) {
    const adapter = adapterWith(async () => status);
    adapter.passwordLogin = vi.fn().mockRejectedValue(failure);
    view = await mount(
      <EnterpriseLoginController adapter={adapter} labels={labels.login} target="/app" changePasswordTarget="/change-password" navigate={vi.fn()} feedbackMode={options.feedbackMode} />,
    );
    await settle();
    const { host } = view;
    if (options.expand) await click(byTestId(host, "enterprise-login-page-local-toggle"));
    await input(byTestId(host, "enterprise-login-page-username") as HTMLInputElement, "alice");
    await input(byTestId(host, "enterprise-login-page-password") as HTMLInputElement, "wrong");
    await click(byTestId(host, "enterprise-login-page-submit"));
    await settle();
    return host;
  }

  it("adds the hint inside the error notice, built from the work-account button label", async () => {
    const host = await failLogin(OIDC_ON, credentialError, { expand: true });

    expect(host.textContent).toContain(labels.login.invalidCredentials);
    const hint = byTestId(host, "enterprise-login-page-local-hint");
    expect(hint.textContent).toBe(hintText);
    expect(hint.textContent).toContain(labels.login.oidcLogin);
    expect(hint.closest("[role='alert']")).not.toBeNull();
  });

  it("omits the hint when work-account sign-in is not enabled", async () => {
    const host = await failLogin({ enabled: false, authorizePath: "" }, credentialError);

    expect(host.textContent).toContain(labels.login.invalidCredentials);
    expect(has(host, "enterprise-login-page-local-hint")).toBe(false);
  });

  it("omits the hint for network / 5xx failures and for the second-factor prompt", async () => {
    const serverError = Object.assign(new Error("Internal Server Error"), { status: 500 });
    const failed = await failLogin(OIDC_ON, serverError, { expand: true });
    expect(has(failed, "enterprise-login-page-local-hint")).toBe(false);
    await view?.unmount();

    const challenge = await failLogin(OIDC_ON, { status: 401, detail: "REQUIRE_TOTP" }, { expand: true });
    expect(has(challenge, "enterprise-login-page-need-totp")).toBe(true);
    expect(has(challenge, "enterprise-login-page-local-hint")).toBe(false);
  });

  it("appends the hint to the credential-error toast in toast mode, and only for credential errors", async () => {
    const error = vi.spyOn(toast, "error");
    const host = await failLogin(OIDC_ON, credentialError, { expand: true, feedbackMode: "toast" });

    expect(has(host, "enterprise-login-page-local-hint")).toBe(false);
    expect(error).toHaveBeenCalledTimes(1);
    const message = error.mock.calls[0][0];
    expect(message).toContain(labels.login.invalidCredentials);
    expect(message).toContain(hintText);
    await view?.unmount();

    error.mockClear();
    await failLogin(OIDC_ON, Object.assign(new Error("boom"), { status: 500 }), { expand: true, feedbackMode: "toast" });
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).not.toContain(hintText);
  });

  it("keeps the local form visible and gives no hint when OIDC is enabled but has no authorize path", async () => {
    const host = await failLogin({ enabled: true, authorizePath: "" }, credentialError);

    expect(has(host, "enterprise-login-page-local-toggle")).toBe(false);
    expect(has(host, "enterprise-login-page-form")).toBe(true);
    expect(has(host, "enterprise-login-page-local-hint")).toBe(false);
  });
});

describe("EnterpriseCredentialLoginSurface localLogin prop", () => {
  const props: EnterpriseCredentialLoginProps = {
    labels: labels.login, username: "", password: "", totpCode: "", oidcEnabled: true, oidcState: "ready", busy: false,
    secondFactorMethods: ["totp", "passkey"], activeMethod: "passkey", passkeyBusy: false, passkeySupported: true,
    onUsernameChange: () => undefined, onPasswordChange: () => undefined, onTotpCodeChange: () => undefined, onMethodChange: () => undefined,
    onOidcLogin: () => undefined, onOidcRetry: () => undefined, onPasskeyLogin: () => undefined, onSubmit: () => undefined,
  };

  it("defaults to the full local markup for static uses", async () => {
    view = await mount(<EnterpriseCredentialLoginSurface {...props} />);
    expect(has(view.host, "enterprise-login-page-form")).toBe(true);
    expect(has(view.host, "enterprise-login-page-passkey-pane")).toBe(true);
  });

  it("hides the divider, form and passkey pane when localLogin is hidden", async () => {
    view = await mount(<EnterpriseCredentialLoginSurface {...props} localLogin="hidden" />);
    expect(has(view.host, "enterprise-login-page-oidc-button")).toBe(true);
    expect(has(view.host, "enterprise-login-page-form")).toBe(false);
    expect(has(view.host, "enterprise-login-page-passkey-pane")).toBe(false);
    expect(view.host.textContent).not.toContain(labels.login.oidcDivider);
  });

  it("renders the collapsed link and expands locally when no handler is given", async () => {
    view = await mount(<EnterpriseCredentialLoginSurface {...props} secondFactorMethods={null} activeMethod="totp" localLogin="collapsed" />);
    expect(has(view.host, "enterprise-login-page-form")).toBe(false);
    expect(byTestId(view.host, "enterprise-login-page-local-toggle").textContent).toBe(labels.login.localLoginLink);

    await click(byTestId(view.host, "enterprise-login-page-local-toggle"));
    expect(has(view.host, "enterprise-login-page-form")).toBe(true);
    expect(document.activeElement).toBe(byTestId(view.host, "enterprise-login-page-username"));
  });

  it("falls back to the built-in copy when a host labels object lacks the new local-login labels", async () => {
    const legacy = { ...labels.login, localLoginLink: undefined, localLoginEmergencyLink: undefined, localLoginWorkAccountHint: undefined };
    view = await mount(<EnterpriseCredentialLoginSurface {...props} labels={legacy} secondFactorMethods={null} activeMethod="totp" localLogin="collapsed" localLoginEmergency />);
    expect(byTestId(view.host, "enterprise-login-page-local-toggle").textContent).toBe(labels.login.localLoginEmergencyLink);
  });

  it("derives every part from testId and shows the submit in progress while busy", async () => {
    view = await mount(<EnterpriseCredentialLoginSurface {...props} secondFactorMethods={null} activeMethod="totp" busy testId="signin" />);
    expect(has(view.host, "signin")).toBe(true);
    expect(has(view.host, "signin-oidc-button")).toBe(true);
    expect(has(view.host, "signin-username")).toBe(true);
    expect(byTestId(view.host, "signin-submit").textContent).toContain(labels.login.loggingIn);
    expect(view.host.querySelector("[data-test-id^='enterprise-login-page']")).toBeNull();
  });
});

describe("EnterpriseLoginController expandLocal", () => {
  const collapsedStatus = async (): Promise<EnterpriseOidcStatus> => ({ enabled: true, authorizePath: "/auth/oidc/authorize", localLoginEmergency: true });
  const render = async (adapter: EnterpriseLoginAdapter, expandLocal: boolean) => {
    view = await mount(
      <EnterpriseLoginController adapter={adapter} labels={labels.login} target="/app" changePasswordTarget="/change-password" navigate={vi.fn()} expandLocal={expandLocal} />,
    );
    await settle();
    return view;
  };

  it("expands the would-be-collapsed local form once the status arrives, focusing the username like a manual expand", async () => {
    const { host } = await render(adapterWith(collapsedStatus), true);
    expect(has(host, "enterprise-login-page-local-toggle")).toBe(false);
    expect(has(host, "enterprise-login-page-form")).toBe(true);
    expect(document.activeElement).toBe(byTestId(host, "enterprise-login-page-username"));
    expect(has(host, "enterprise-login-page-oidc-button")).toBe(true);
  });

  it("keeps the placeholder while loading and stays hidden when local sign-in is disabled", async () => {
    const loading = await render(adapterWith(() => new Promise<EnterpriseOidcStatus>(() => undefined)), true);
    expect(has(loading.host, "enterprise-login-page-local-placeholder")).toBe(true);
    expect(has(loading.host, "enterprise-login-page-form")).toBe(false);
    await view?.unmount();
    view = null;
    const disabled = await render(adapterWith(async () => ({ enabled: true, authorizePath: "/auth/oidc/authorize", localLoginEnabled: false })), true);
    expect(has(disabled.host, "enterprise-login-page-form")).toBe(false);
    expect(has(disabled.host, "enterprise-login-page-local-toggle")).toBe(false);
  });

  it("switching to true after the status loaded expands; switching back does not collapse typed input", async () => {
    const adapter = adapterWith(collapsedStatus);
    const { host } = await render(adapter, false);
    expect(has(host, "enterprise-login-page-local-toggle")).toBe(true);
    const element = (open: boolean) => <EnterpriseLoginController adapter={adapter} labels={labels.login} target="/app" changePasswordTarget="/change-password" navigate={vi.fn()} expandLocal={open} />;
    await view!.rerender(element(true));
    expect(has(host, "enterprise-login-page-form")).toBe(true);
    await input(byTestId(host, "enterprise-login-page-username") as HTMLInputElement, "alice");
    await view!.rerender(element(false));
    expect((byTestId(host, "enterprise-login-page-username") as HTMLInputElement).value).toBe("alice");
  });
});
