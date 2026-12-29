// @vitest-environment happy-dom
/**
 * User risk: the login/permissions tab strip kept its own per-tab `border-b-2`
 * skin and drifted from every other tab strip; a degraded integration was
 * painted in the blue `amber` accent (selection colour) instead of the caution
 * tone, so it read as "selected" rather than "needs attention".
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "./behavior-test-utils";
import type { EnterpriseIntegrationCard } from "./models";
import { EnterpriseLoginPermissions, EnterpriseSecurityWorkspace, EnterpriseUpstreamHealth, type LoginPermissionsLabels } from "./settings-surfaces";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels: LoginPermissionsLabels = {
  title: "Login and permissions",
  description: "Identity providers",
  loginTab: "Login",
  permissionsTab: "Permissions",
  authentikTitle: "Authentik",
  authentikDescription: "SSO",
  easyAuthTitle: "EasyAuth",
  easyAuthDescription: "Permissions",
  configured: "Configured",
  notConfigured: "Not configured",
  endpoint: "Endpoint",
  lastChecked: "Last checked",
};

function card(id: string, status: EnterpriseIntegrationCard["status"]): EnterpriseIntegrationCard {
  return { id, name: id, description: `${id} service`, status, statusLabel: `${id}-${status}` };
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function badgeFor(label: string): HTMLElement {
  const badge = Array.from(view!.host.querySelectorAll<HTMLElement>("span")).find((node) => node.textContent === label && node.className.includes("border"));
  if (!badge) throw new Error(`Missing badge ${label}`);
  return badge;
}

describe("EnterpriseLoginPermissions", () => {
  it("uses the default underline tab strip and keeps the tab hooks", async () => {
    let active: "login" | "permissions" = "login";
    view = await mount(
      <EnterpriseLoginPermissions
        labels={labels}
        activeTab={active}
        onTabChange={(tab) => {
          active = tab;
        }}
        authentik={card("authentik", "healthy")}
        easyAuth={card("easyauth", "degraded")}
      />,
    );
    const list = view.host.querySelector<HTMLElement>("[role='tablist']");
    expect(list?.className.split(/\s+/)).toEqual(expect.arrayContaining(["border-b", "border-hairline"]));
    expect(list?.className.split(/\s+/)).not.toContain("mt-5");
    expect(list?.querySelectorAll("[data-tab-indicator]")).toHaveLength(1);
    const loginTab = byTestId(view.host, "login-permissions-page-tab-login");
    expect(loginTab.className).not.toContain("border-b-2");
    expect(loginTab.className).toContain("font-medium");
    await click(byTestId(view.host, "login-permissions-page-tab-permissions"));
    expect(active).toBe("permissions");
  });

  it("puts the login / permissions tabs on top of one flush card, with the panel in the same card", async () => {
    view = await mount(
      <EnterpriseLoginPermissions labels={labels} activeTab="login" onTabChange={() => {}} authentik={card("authentik", "healthy")} easyAuth={card("easyauth", "degraded")} headerTabs={<span data-test-id="host-sections" />} />,
    );
    const surface = byTestId(view.host, "login-permissions-page-card");
    expect(surface.getAttribute("data-flush")).toBe("true");
    const list = surface.querySelector<HTMLElement>("[role='tablist']");
    expect(surface.firstElementChild?.contains(list)).toBe(true);
    expect(surface.querySelector("[role='tabpanel']")?.textContent).toContain("authentik");
    expect(view.host.querySelector("header [data-test-id='login-permissions-page-tab-login']")).toBeNull();
    expect(view.host.querySelectorAll("[data-part='card'] [data-part='card']")).toHaveLength(0);
  });

  it("paints a degraded integration with the caution tone, not the blue accent", async () => {
    view = await mount(
      <EnterpriseLoginPermissions
        labels={labels}
        activeTab="permissions"
        onTabChange={() => {}}
        authentik={card("authentik", "healthy")}
        easyAuth={card("easyauth", "degraded")}
      />,
    );
    const badge = badgeFor("easyauth-degraded");
    expect(badge.className).toContain("--status-pending");
    expect(badge.className).not.toContain("--amber");
  });
});

describe("EnterpriseUpstreamHealth", () => {
  it("paints degraded cards with the caution tone", async () => {
    view = await mount(
      <EnterpriseUpstreamHealth
        labels={{ title: "Health", description: "Upstreams", refresh: "Refresh", empty: "None", lastChecked: "Checked", endpoint: "Endpoint" }}
        integrations={[card("search", "degraded")]}
        onRefresh={() => {}}
      />,
    );
    const badge = badgeFor("search-degraded");
    expect(badge.className).toContain("--status-pending");
    expect(badge.className).not.toContain("--amber");
  });
  it("shows a healthy integration as plain text, not a green pill (card status and dependency card agree)", async () => {
    view = await mount(
      <EnterpriseUpstreamHealth
        labels={{ title: "Health", description: "Upstreams", refresh: "Refresh", empty: "None", lastChecked: "Checked", endpoint: "Endpoint" }}
        integrations={[card("search", "healthy")]}
        onRefresh={() => {}}
        testId="health"
      />,
    );
    const status = byTestId(view.host, "health-card-search-status");
    const text = status.firstElementChild as HTMLElement;
    expect(text.textContent).toBe("search-healthy");
    expect(text.className).toBe("shrink-0 whitespace-nowrap leading-[inherit] text-ink-soft");
    expect(status.querySelector("[class*='border']")).toBeNull();
    expect(byTestId(view.host, "health-card-search").textContent).toContain("search service");
  });
  it("omits the summary when it repeats the status chip", async () => {
    view = await mount(
      <EnterpriseUpstreamHealth
        labels={{ title: "Health", description: "Upstreams", refresh: "Refresh", empty: "None", lastChecked: "Checked", endpoint: "Endpoint" }}
        integrations={[{ id: "authentik", name: "Work-account sign-in", description: "Running normally", status: "healthy", statusLabel: "Running normally" }]}
        onRefresh={() => {}}
        testId="upstream-health-page"
      />,
    );
    const cardEl = byTestId(view.host, "upstream-health-page-card-authentik");
    expect(byTestId(view.host, "upstream-health-page-card-authentik-status").textContent).toBe("Running normally");
    expect([...cardEl.querySelectorAll("p")].map((node) => node.textContent)).not.toContain("Running normally");
  });
  it("derives sub-part test ids from testId", async () => {
    view = await mount(
      <EnterpriseUpstreamHealth
        labels={{ title: "Health", description: "Upstreams", refresh: "Refresh", empty: "None", lastChecked: "Checked", endpoint: "Endpoint" }}
        integrations={[card("search", "degraded")]}
        onRefresh={() => {}}
        testId="health"
      />,
    );
    expect(byTestId(view.host, "health-refresh").textContent).toBe("Refresh");
    expect(byTestId(view.host, "health-cards").children).toHaveLength(1);
    expect(byTestId(view.host, "health-card-search-status").getAttribute("data-status")).toBe("degraded");
  });
  it("refresh in flight spins via busy and keeps the refresh label", async () => {
    view = await mount(
      <EnterpriseUpstreamHealth
        labels={{ title: "Health", description: "Upstreams", refresh: "Refresh", empty: "None", lastChecked: "Checked", endpoint: "Endpoint" }}
        integrations={[]}
        loading
        onRefresh={() => {}}
        testId="health"
      />,
    );
    const button = byTestId(view.host, "health-refresh");
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.querySelector('[data-part="spinner"]')).not.toBeNull();
    expect(button.textContent).toBe("Refresh");
  });
});

describe("EnterpriseSecurityWorkspace(设置分组 + Card)", () => {
  const security = {
    title: "Security",
    description: "Password and second factor",
    passwordTitle: "Password",
    passwordDescription: "Change your password",
    twoFactorTitle: "Two-factor",
    twoFactorDescription: "Protect sign-in",
  };

  it("每组 = 左栏标题 + 说明、右栏一张 Card;不再手写圆角边框盒", async () => {
    view = await mount(<EnterpriseSecurityWorkspace labels={security} password={<form data-test-id="pw" />} twoFactor={<div data-test-id="tf" />} />);
    const host = view.host;
    const passwordCard = byTestId(host, "enterprise-security-settings-password-card");
    expect(passwordCard.getAttribute("data-part")).toBe("card");
    expect(passwordCard.contains(byTestId(host, "pw"))).toBe(true);
    const twoFactorCard = byTestId(host, "enterprise-security-settings-two-factor-card");
    expect(twoFactorCard.getAttribute("data-part")).toBe("card");
    expect(twoFactorCard.contains(byTestId(host, "tf"))).toBe(true);
    const groups = host.querySelectorAll("[data-part='settings-group']");
    expect(groups).toHaveLength(2);
    const title = byTestId(host, "enterprise-security-settings-password-card-title");
    expect(title.textContent).toBe("Password");
    expect(groups[0]!.querySelector("[data-part='settings-group-heading']")!.contains(title)).toBe(true);
    expect(groups[0]!.querySelector("[data-part='settings-group-content']")!.contains(passwordCard)).toBe(true);
  });

  it("没有的组整组不画;分组标题不是 h1(页面只有 PageHeader 一个 h1)", async () => {
    view = await mount(<EnterpriseSecurityWorkspace labels={security} twoFactor={<div />} />);
    expect(view.host.querySelectorAll("[data-part='settings-group']")).toHaveLength(1);
    expect(view.host.querySelectorAll("h1")).toHaveLength(1);
    expect(view.host.querySelector("[data-test-id='enterprise-security-settings-password-card']")).toBeNull();
  });
});
