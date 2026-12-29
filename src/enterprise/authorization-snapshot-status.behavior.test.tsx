// @vitest-environment happy-dom
/**
 * 用户风险:用户授权表「状态」列把生效中 / 已过期画成「已配置 / 未配置」,
 * 管理员会把授权过期读成配置缺失。状态列走 StatusBadge,文案取自授权标签(中英文)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EnterpriseAuthorizationWorkspace, type EnterpriseAuthorizationAdapter } from "./authorization-workspace";
import { installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";
import { createEnterpriseLabelCatalog } from "./label-catalog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

const snapshot = (userId: string, expired: boolean) => ({
  userId, displayName: userId, grantCount: 1, snapshotVersion: "v1", roleGroups: ["ops"],
  fetchedAt: "2026-01-01T00:00:00.000Z", expiresAt: "2027-01-01T00:00:00.000Z", expired,
});

function adapter(): EnterpriseAuthorizationAdapter {
  return {
    easyAuthConnectionEditable: true,
    loadIdentity: vi.fn().mockResolvedValue({ enabled: true, configured: true, hasClientSecret: true, hasAuthentikApiToken: true, userSyncEnabled: true }),
    loadStatus: vi.fn().mockResolvedValue({ easyauth: { configured: true, hasCredential: true }, principal: {}, catalog: {}, snapshots: {} }),
    loadCatalog: vi.fn().mockResolvedValue([]),
    loadSnapshots: vi.fn().mockResolvedValue([snapshot("live-user", false), snapshot("old-user", true)]),
    refreshSnapshot: vi.fn(),
  } as unknown as EnterpriseAuthorizationAdapter;
}

beforeEach(() => installReducedMotion(true));
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("用户授权状态列", () => {
  it.each([
    ["zh-CN", "生效中", "已过期"],
    ["en", "In effect", "Expired"],
  ] as const)("%s:生效中为纯文字、已过期为徽标", async (locale, liveText, expiredText) => {
    const labels = createEnterpriseLabelCatalog(locale, { appName: "Test", appDescription: "Test" });
    view = await mount(
      <EnterpriseAuthorizationWorkspace adapter={adapter()} labels={labels.access.authorization} locale={locale} canManage section="authorization" feedbackMode="toast" />,
    );
    await settle(30);

    const badges = Array.from(view.host.querySelectorAll('[data-part="status-badge"]'));
    expect(badges.map((node) => [node.getAttribute("data-status"), node.getAttribute("data-kind"), node.textContent])).toEqual([
      ["live", "none", liveText],
      ["expired", "pending", expiredText],
    ]);
  });
});
