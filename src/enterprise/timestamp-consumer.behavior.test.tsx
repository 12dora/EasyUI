// @vitest-environment happy-dom
/**
 * User risk: a host whose business runs on one calendar (e.g. Asia/Shanghai)
 * must see a snapshot instant on that calendar date for every viewer,
 * whatever the browser zone is; hosts that pass nothing keep browser-local formatting.
 * The library contract is the `formatTimestamp` / `timeZone` props of the access
 * surface and the authorization workspace.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formatDateTime } from "../format-date";
import { EnterpriseAccessSettingsSurface, type EnterpriseAccessSettingsAdapter } from "./access-settings-surface";
import { EnterpriseAuthorizationWorkspace, type EnterpriseAuthorizationAdapter } from "./authorization-workspace";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import { installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 18:30Z on Dec 31 is already Jan 1 02:30 in Shanghai: a browser-local render would show the wrong day and year.
const fixedInstant = "2026-12-31T18:30:00.000Z";
const shanghaiText = "2027-01-01 02:30:00";
const labels = createEnterpriseLabelCatalog("en", { appName: "Test", appDescription: "Test" });
let view: MountedView | null = null;

function createAdapter() {
  const snapshot = {
    userId: "user-1",
    displayName: "Shanghai operator",
    grantCount: 3,
    snapshotVersion: "v1",
    roleGroups: ["ops"],
    fetchedAt: fixedInstant,
    expiresAt: "2027-01-01T18:30:00.000Z",
    expired: false,
  };
  return {
    easyAuthConnectionEditable: true,
    loadIdentity: vi.fn().mockResolvedValue({ enabled: true, configured: true, hasClientSecret: true, hasAuthentikApiToken: true, userSyncEnabled: true }),
    loadStatus: vi.fn().mockResolvedValue({ easyauth: { configured: true, hasCredential: true }, principal: {}, catalog: {}, snapshots: {} }),
    testConnection: vi.fn().mockResolvedValue({ ok: true, latencyMs: 10 }),
    loadCatalog: vi.fn().mockResolvedValue([]),
    loadSnapshots: vi.fn().mockResolvedValue([snapshot]),
    refreshSnapshot: vi.fn().mockResolvedValue(snapshot),
    loadOidcSettings: vi.fn(),
    saveOidcSettings: vi.fn(),
    loadEasyAuthSettings: vi.fn().mockResolvedValue({ baseUrl: "https://auth.example", appKey: "example-app", hasCredential: true, hasWebhookSecret: false, permissionRequestUrl: "" }),
    saveEasyAuthSettings: vi.fn(),
  };
}

const permissions = { viewIdentity: false, manageIdentity: false, viewAuthorization: true, manageAuthorization: true };

/** Browser-local output is a sentinel; a zone-aware call reports the zone it was asked for. */
function stubBrowserLocal(): void {
  vi.spyOn(Date.prototype, "toLocaleString").mockImplementation(function (_locale?: unknown, options?: Intl.DateTimeFormatOptions) {
    return options?.timeZone ? `ZONED-${options.timeZone}` : "BROWSER-LOCAL";
  });
}

beforeEach(() => {
  installReducedMotion(true);
  stubBrowserLocal();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

describe("timestamp consumer contract", () => {
  it("renders the snapshot through a host formatTimestamp instead of browser-local formatting", async () => {
    const formatTimestamp = vi.fn((value: string) => formatDateTime(new Date(value), { timeZone: "Asia/Shanghai", seconds: true }));

    view = await mount(
      <EnterpriseAccessSettingsSurface
        adapter={createAdapter() as unknown as EnterpriseAccessSettingsAdapter}
        labels={labels.access}
        permissions={permissions}
        locale="en"
        feedbackMode="toast"
        formatTimestamp={formatTimestamp}
      />,
    );
    await settle(30);

    expect(view.host.textContent).toContain("Shanghai operator");
    expect(view.host.textContent).toContain(shanghaiText);
    expect(view.host.textContent).not.toContain("BROWSER-LOCAL");
    expect(formatTimestamp).toHaveBeenCalledWith(fixedInstant, "en");
  });

  it("formats in the host timeZone when only a zone is supplied", async () => {
    view = await mount(
      <EnterpriseAccessSettingsSurface
        adapter={createAdapter() as unknown as EnterpriseAccessSettingsAdapter}
        labels={labels.access}
        permissions={permissions}
        locale="en"
        feedbackMode="toast"
        timeZone="Asia/Shanghai"
      />,
    );
    await settle(30);

    expect(view.host.textContent).toContain("Shanghai operator");
    expect(view.host.textContent).toContain("ZONED-Asia/Shanghai");
    expect(view.host.textContent).not.toContain("BROWSER-LOCAL");
  });

  it("keeps the shared formatter browser-local when a host supplies no timezone option", async () => {
    view = await mount(
      <EnterpriseAuthorizationWorkspace
        adapter={createAdapter() as unknown as EnterpriseAuthorizationAdapter}
        labels={labels.access.authorization}
        locale="en-US"
        canManage
        section="authorization"
        feedbackMode="toast"
      />,
    );
    await settle(30);

    expect(view.host.textContent).toContain("BROWSER-LOCAL");
    expect(view.host.textContent).not.toContain("ZONED-");
  });
});
