// @vitest-environment happy-dom
/**
 * User risk: this card decides whether the whole company can sign in with a work
 * account, and with which scopes. Two things must hold no matter what: the master
 * switch stays reachable after the block is turned off (otherwise sign-in can never
 * be restored), and the scope switches can only ever produce a wire value the provider
 * accepts — `openid` first, nothing invented by hand.
 */
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "./behavior-test-utils";
import {
  EnterpriseOidcConfigurationForm,
  type EnterpriseIntegrationConfigurationLabels,
  type EnterpriseOidcConfigurationValue,
} from "./integration-configuration-forms";
import { createEnterpriseLabelCatalog } from "./label-catalog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const catalog = createEnterpriseLabelCatalog("en", { appName: "Test", appDescription: "Test" });

/** The scope copy is filled in by the catalog; pinned here so the test reads on its own. */
const scopesHintText = "Information requested from the sign-in service.";

const labels: EnterpriseIntegrationConfigurationLabels = {
  ...catalog.access.configuration,
  scopesHint: scopesHintText,
  scopeOptions: {
    openid: "Basic identity (required)",
    profile: "Name and avatar",
    email: "Email address",
    dingtalk: "DingTalk user ID",
  },
};

const settings: EnterpriseOidcConfigurationValue = {
  enabled: true,
  issuer: "https://id.example.com",
  authorizationEndpoint: "",
  tokenEndpoint: "",
  jwksUri: "",
  userinfoEndpoint: "",
  clientId: "example-app",
  hasClientSecret: true,
  scopes: "openid profile",
  redirectBaseUrl: "https://app.example.com",
  redirectUri: "https://app.example.com/api/v1/auth/oidc/callback",
  frontendBaseUrl: "",
  serverBaseUrl: "",
};

let view: MountedView | null = null;

/** Stateful host: the card is controlled, so a click must come back as a new value. */
function Harness({
  initial,
  onPatch,
  disabled,
}: {
  initial: EnterpriseOidcConfigurationValue;
  onPatch: (patch: Partial<EnterpriseOidcConfigurationValue>) => void;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <EnterpriseOidcConfigurationForm
      labels={labels}
      value={value}
      clientSecret={{ value: "", clear: false }}
      disabled={disabled}
      onChange={(patch) => {
        onPatch(patch);
        setValue((current) => ({ ...current, ...patch }));
      }}
      onClientSecretChange={() => undefined}
      onSave={() => undefined}
    />
  );
}

async function mountForm(overrides: Partial<EnterpriseOidcConfigurationValue> = {}, disabled?: boolean) {
  const onPatch = vi.fn();
  view = await mount(<Harness initial={{ ...settings, ...overrides }} onPatch={onPatch} disabled={disabled} />);
  return { host: view.host, onPatch };
}

function scopeSwitch(host: ParentNode, token: string): HTMLButtonElement {
  return byTestId(host, `identity-integration-section-scope-${token}`) as HTMLButtonElement;
}

/** The switch reports its state through `aria-checked`, not a native `checked`. */
function scopeOn(host: ParentNode, token: string): boolean {
  return scopeSwitch(host, token).getAttribute("aria-checked") === "true";
}

beforeEach(() => {
  installReducedMotion(true);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

describe("work-account sign-in card: the master switch", () => {
  it("is a switch in the card header, named by the enable label, and reports each flip", async () => {
    const { host, onPatch } = await mountForm();

    const control = byTestId(host, "identity-integration-section-enabled");
    expect(control.getAttribute("role")).toBe("switch");
    expect(control.getAttribute("aria-checked")).toBe("true");
    expect(control.getAttribute("aria-label")).toBe(labels.enabled);
    // Top-right of the card, not the first row of the form body.
    expect(control.closest("header")).not.toBeNull();

    await click(control);

    expect(onPatch).toHaveBeenCalledWith({ enabled: false });
    expect(byTestId(host, "identity-integration-section-enabled").getAttribute("aria-checked")).toBe("false");
  });

  it("greys the body out and takes it out of reach when off, while the switch stays operable", async () => {
    const { host, onPatch } = await mountForm({ enabled: false });

    const body = host.querySelector("[inert]") as HTMLElement;
    expect(body).not.toBeNull();
    expect(body.className).toContain("opacity-50");
    expect(body.className).toContain("pointer-events-none");
    // The gated block is the form body: the issuer box lives inside it.
    expect(body.querySelector("#enterprise-oidc-issuer")).not.toBeNull();
    // Save stays outside, so the user can persist the "off" state.
    expect(byTestId(host, "identity-integration-section-save").closest("[inert]")).toBeNull();

    const control = byTestId(host, "identity-integration-section-enabled") as HTMLButtonElement;
    expect(control.closest("[inert]")).toBeNull();
    expect(control.disabled).toBe(false);

    await click(control);

    expect(onPatch).toHaveBeenCalledWith({ enabled: true });
    // The gate is lifted; the closed 「高级」 disclosure inside it is inert on its own account.
    expect(body.hasAttribute("inert")).toBe(false);
    expect(body.className).not.toContain("opacity-50");
  });

  it("is the only control left when the account may not manage the settings", async () => {
    const { host } = await mountForm({}, true);

    expect((byTestId(host, "identity-integration-section-enabled") as HTMLButtonElement).disabled).toBe(true);
    expect(host.querySelector("[data-test-id='identity-integration-section-save']")).toBeNull();
    expect(scopeSwitch(host, "profile").disabled).toBe(true);
  });
});

describe("work-account sign-in card: scopes", () => {
  it("the scope group spans the full row of the auto grid, and the two URL fields still pair up", async () => {
    const { host } = await mountForm();
    const fieldOf = (id: string) => byTestId(host, id).closest("[data-part='field']") as HTMLElement;
    // Hand-written `ws-sm:col-span-2` was one cell of the old two-column grid; the scope group spans the whole row.
    expect(fieldOf("identity-integration-section-scopes").className).toContain("@min-[30rem]/workspace:[[data-form-grid-body]>&]:col-span-full");
    expect(fieldOf("identity-integration-section-scopes").className).not.toMatch(/(?:^|\s)ws-sm:col-span-2(?:\s|$)/);
    const urls = ["enterprise-oidc-redirect-base", "enterprise-oidc-frontend-base"].map((id) => host.querySelector(`#${id}`)?.closest("[data-part='field']") as HTMLElement);
    // URL fields span 2 of the grid's 12rem columns, so two URL fields share a row wherever 4 columns fit.
    for (const field of urls) expect(field.className).toContain("@min-[30rem]/workspace:[[data-form-grid-body]>&]:col-span-2");
  });

  it("shows the four supported scopes as a named group and mirrors the stored value", async () => {
    const { host } = await mountForm();

    const group = byTestId(host, "identity-integration-section-scopes");
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-label")).toBe(labels.scopes);
    // 四个开关排在同一行,窄屏才折行——不再是竖着堆的四行勾选。
    expect(group.className).toContain("flex-wrap");
    expect(scopeSwitch(host, "profile").getAttribute("role")).toBe("switch");
    expect(scopeOn(host, "openid")).toBe(true);
    expect(scopeOn(host, "profile")).toBe(true);
    expect(scopeOn(host, "email")).toBe(false);
    expect(scopeOn(host, "dingtalk")).toBe(false);
    // The token is printed beside the switch, with its plain-words description.
    expect(scopeSwitch(host, "dingtalk").closest("label")?.textContent).toBe(`dingtalk${labels.scopeOptions.dingtalk}`);
  });

  it("prints every scope's text first with its switch on the right", async () => {
    const { host } = await mountForm();

    for (const token of ["openid", "profile", "email", "dingtalk"]) {
      const control = scopeSwitch(host, token);
      const row = control.closest("label");
      if (!row) throw new Error(`Missing label row for ${token}`);
      // 文字在前、开关在后:开关是这一行的最后一个子节点,文字(令牌 + 说明)排在它左边。
      expect(row.lastElementChild).toBe(control);
      expect(row.firstElementChild).not.toBe(control);
      expect(row.firstElementChild?.textContent?.startsWith(token)).toBe(true);
    }
  });

  it("keeps openid on and locked: OIDC has no sign-in without it", async () => {
    const { host, onPatch } = await mountForm({ scopes: "" });

    const openid = scopeSwitch(host, "openid");
    expect(openid.getAttribute("role")).toBe("switch");
    expect(scopeOn(host, "openid")).toBe(true);
    expect(openid.disabled).toBe(true);

    await click(openid);

    expect(onPatch).not.toHaveBeenCalled();
    expect(scopeOn(host, "openid")).toBe(true);
  });

  it("writes back a canonical space-separated value as switches are flipped on and off", async () => {
    const { host, onPatch } = await mountForm({ scopes: "openid profile" });

    await click(scopeSwitch(host, "email"));
    expect(onPatch).toHaveBeenLastCalledWith({ scopes: "openid profile email" });

    await click(scopeSwitch(host, "dingtalk"));
    expect(onPatch).toHaveBeenLastCalledWith({ scopes: "openid profile email dingtalk" });

    await click(scopeSwitch(host, "profile"));
    expect(onPatch).toHaveBeenLastCalledWith({ scopes: "openid email dingtalk" });
    expect(scopeOn(host, "profile")).toBe(false);
  });

  it("drops a token the fixed list does not offer the next time the value is written", async () => {
    const { host, onPatch } = await mountForm({ scopes: "openid offline_access" });

    await click(scopeSwitch(host, "email"));

    expect(onPatch).toHaveBeenLastCalledWith({ scopes: "openid email" });
  });
});

describe("work-account sign-in card: a host that builds its own labels", () => {
  it("prints the bare token and no hint instead of crashing on the missing scope copy", async () => {
    const bare: EnterpriseIntegrationConfigurationLabels = { ...labels };
    delete bare.scopesHint;
    delete bare.scopeOptions;
    view = await mount(<EnterpriseOidcConfigurationForm labels={bare} value={settings} clientSecret={{ value: "", clear: false }} onChange={() => undefined} onClientSecretChange={() => undefined} onSave={() => undefined} />);

    const group = byTestId(view.host, "identity-integration-section-scopes");
    expect(group.textContent).toBe("openidprofileemaildingtalk");
    expect(group.parentElement?.textContent).not.toContain(scopesHintText);
  });
});

describe("work-account sign-in card: operation feedback", () => {
  it("keeps the save / test result readable while the switched-off body is inert", async () => {
    view = await mount(
      <EnterpriseOidcConfigurationForm
        labels={labels}
        value={{ ...settings, enabled: false }}
        clientSecret={{ value: "", clear: false }}
        operationResult={{ ok: true, message: labels.operationSucceeded }}
        onChange={() => undefined}
        onClientSecretChange={() => undefined}
        onSave={() => undefined}
      />,
    );

    const notice = byTestId(view.host, "identity-integration-section-connection-test-result");
    expect(notice.textContent).toContain(labels.operationSucceeded);
    expect(notice.closest("[inert]")).toBeNull();
    // It sits above the gate, next to the header actions it reports on.
    expect(view.host.querySelector("[inert]")).not.toBeNull();
  });
});

describe("work-account sign-in card: test ids", () => {
  it("derives the root and every part from testId", async () => {
    view = await mount(
      <EnterpriseOidcConfigurationForm
        testId="sso"
        labels={labels}
        value={settings}
        clientSecret={{ value: "", clear: false }}
        onChange={() => undefined}
        onClientSecretChange={() => undefined}
        onSave={() => undefined}
      />,
    );
    for (const id of ["sso", "sso-enabled", "sso-save", "sso-issuer", "sso-client-id", "sso-scopes", "sso-scope-openid", "sso-advanced-toggle"]) {
      expect(byTestId(view.host, id)).toBeTruthy();
    }
    expect(view.host.querySelector("[data-test-id^='identity-'], [data-test-id^='enterprise-oidc']")).toBeNull();
  });
});
