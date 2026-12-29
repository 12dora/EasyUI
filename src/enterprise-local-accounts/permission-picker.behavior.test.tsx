// @vitest-environment happy-dom
/**
 * 用户风险:权限行把代码(accounts.local.manage)和「自助基线权限…」长说明摊给办事员,
 * 同一段认证基线重复四行。钉住:正文只显示目录名称;基线短注只在分组标题出现一次;勾选锁定。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { LOCAL_ACCOUNTS_LABEL_CATALOG } from "./local-accounts-labels";
import { PermissionPicker } from "./permission-picker";
import { collectSubtreeItems, shouldShowGroupBaselineHint } from "./permission-picker-helpers";
import { buildCatalogGroupTree } from "./grants";
import type { LocalAccountsPermissionCatalogItem } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function item(row: {
  code: string;
  nameZh: string;
  nameEn: string;
  groupKey: string;
  riskLevel?: "standard" | "high";
}): LocalAccountsPermissionCatalogItem {
  return {
    code: row.code,
    nameZh: row.nameZh,
    nameEn: row.nameEn,
    groupKey: row.groupKey,
    riskLevel: row.riskLevel ?? "standard",
    supportedScopes: ["ALL"],
    grantableScopes: ["ALL"],
  };
}

const MANAGE = item({
  code: "accounts.local.manage",
  nameZh: "管理本地账户",
  nameEn: "Manage local accounts",
  groupKey: "accounts",
  riskLevel: "high",
});
const VIEW = item({
  code: "accounts.local.view",
  nameZh: "查看本地账户",
  nameEn: "View local accounts",
  groupKey: "accounts",
});
const TOTP_ADVANCE = item({
  code: "auth.totp.advance",
  nameZh: "管理两步认证",
  nameEn: "Manage two-factor authentication",
  groupKey: "auth",
  riskLevel: "high",
});
const TOTP_CREATE = item({
  code: "auth.totp.create",
  nameZh: "启用两步认证",
  nameEn: "Enable two-factor authentication",
  groupKey: "auth",
});
const PASSKEY_CREATE = item({
  code: "auth.passkey.create",
  nameZh: "管理通行密钥",
  nameEn: "Manage passkeys",
  groupKey: "auth",
});
const PASSKEY_VIEW = item({
  code: "auth.passkey.view",
  nameZh: "查看通行密钥",
  nameEn: "View passkeys",
  groupKey: "auth",
});
const AUTHZ = item({
  code: "authz.snapshot.refresh",
  nameZh: "刷新用户授权",
  nameEn: "Refresh user grants",
  groupKey: "authz",
});

const CATALOG = [MANAGE, VIEW, TOTP_ADVANCE, TOTP_CREATE, PASSKEY_CREATE, PASSKEY_VIEW, AUTHZ];
const BASELINE = [TOTP_ADVANCE.code, TOTP_CREATE.code, PASSKEY_CREATE.code, PASSKEY_VIEW.code];
const CODES = CATALOG.map((entry) => entry.code);

/** 行把 testId 放在容器上,antd Checkbox 把同一属性落到 input 上:两种都能取到勾选框。 */
function checkboxOf(host: ParentNode, testId: string): HTMLInputElement | null {
  const node = host.querySelector(`[data-test-id='${testId}']`);
  if (node instanceof HTMLInputElement) return node;
  return node?.querySelector("input") ?? null;
}

async function mountPicker(locale: "zh-CN" | "en" = "zh-CN", catalog = CATALOG) {
  installReducedMotion();
  view = await mount(
    <PermissionPicker
      labels={LOCAL_ACCOUNTS_LABEL_CATALOG[locale]}
      locale={locale}
      catalog={catalog}
      baselinePermissions={BASELINE}
      value={[]}
      onChange={() => undefined}
      isLocalSuperadmin
      testId="acc"
    />,
  );
  await settle(20);
  return view;
}

describe("shouldShowGroupBaselineHint", () => {
  it("只在最外层含基线的组为真", () => {
    const nested = buildCatalogGroupTree([
      item({ ...TOTP_CREATE, groupKey: "auth.totp" }),
      item({ ...VIEW, groupKey: "accounts" }),
    ]);
    const auth = nested.find((node) => node.key === "auth")!;
    const totp = auth.children.find((node) => node.key === "auth.totp")!;
    const accounts = nested.find((node) => node.key === "accounts")!;
    const baseline = new Set(BASELINE);
    expect(shouldShowGroupBaselineHint(collectSubtreeItems(auth), baseline, false)).toBe(true);
    expect(shouldShowGroupBaselineHint(collectSubtreeItems(totp), baseline, true)).toBe(false);
    expect(shouldShowGroupBaselineHint(collectSubtreeItems(accounts), baseline, false)).toBe(false);
  });
});

describe("PermissionPicker — 名称与基线组注", () => {
  it("正文显示目录名称,权限代码只在 title,不出现在行文", async () => {
    const { host } = await mountPicker();
    expect(host.textContent).toContain("管理本地账户");
    expect(host.textContent).toContain("查看本地账户");
    expect(host.textContent).toContain("管理两步认证");
    for (const code of CODES) {
      expect(host.textContent, code).not.toContain(code);
    }
    expect(host.querySelector('[title="accounts.local.manage"]')).not.toBeNull();
    expect(host.querySelector('[title="auth.totp.advance"]')).not.toBeNull();
  });

  it("英文同样只显示名称", async () => {
    const { host } = await mountPicker("en");
    expect(host.textContent).toContain("Manage local accounts");
    expect(host.textContent).not.toContain("accounts.local.manage");
  });

  it("「默认拥有」只出现在认证组头一次,基线勾选锁定,行上不再重复长说明", async () => {
    const { host } = await mountPicker();
    const labels = LOCAL_ACCOUNTS_LABEL_CATALOG["zh-CN"];
    const hint = byTestId(host, "acc-perm-group-baseline-auth");
    expect(hint.textContent).toBe(labels.permissionPickerBaselineHint);
    expect(labels.permissionPickerBaselineHint).toBe("默认拥有");
    expect(host.querySelectorAll("[data-test-id^='acc-perm-group-baseline-']")).toHaveLength(1);
    expect(host.textContent).not.toContain("自助基线权限");
    expect(host.querySelector("[data-test-id='acc-perm-group-baseline-accounts']")).toBeNull();
    for (const code of BASELINE) {
      const box = checkboxOf(host, `acc-perm-baseline-${code}`);
      expect(box, code).not.toBeNull();
      expect(box?.disabled, code).toBe(true);
      expect(box?.checked, code).toBe(true);
    }
    expect(checkboxOf(host, "acc-perm-group-select-auth")?.disabled).toBe(true);
  });

  it("基线落在嵌套组时短注仍只标在外层认证组头", async () => {
    const nested = CATALOG.map((entry) =>
      entry.groupKey === "auth" ? { ...entry, groupKey: "auth.totp" } : entry,
    );
    const { host } = await mountPicker("zh-CN", nested);
    expect(byTestId(host, "acc-perm-group-baseline-auth").textContent).toBe("默认拥有");
    expect(host.querySelector("[data-test-id='acc-perm-group-baseline-auth.totp']")).toBeNull();
    expect(host.querySelectorAll("[data-test-id^='acc-perm-group-baseline-']")).toHaveLength(1);
  });

  it("从已有账号复制权限的选择器搜索框默认关闭浏览器输入历史(autocomplete=off)", async () => {
    installReducedMotion();
    const adapter = {
      listAccounts: async () => [],
      getAccount: async () => {
        throw new Error("unused");
      },
      createAccount: async () => {
        throw new Error("unused");
      },
      updateAccount: async () => {
        throw new Error("unused");
      },
      resetPassword: async () => undefined,
      resetTwoFactor: async () => undefined,
      listCatalog: async () => [],
      listGrants: async () => [],
      replaceGrants: async () => undefined,
    };
    view = await mount(
      <PermissionPicker
        labels={LOCAL_ACCOUNTS_LABEL_CATALOG["zh-CN"]}
        locale="zh-CN"
        catalog={CATALOG}
        baselinePermissions={BASELINE}
        value={[]}
        onChange={() => undefined}
        isLocalSuperadmin
        adapter={adapter}
        showCopyFrom
        testId="acc"
      />,
    );
    await settle(20);
    const input = byTestId(view.host, "acc-copy-grants").querySelector<HTMLInputElement>('input.ant-select-input[role="combobox"]');
    expect(input?.getAttribute("autocomplete")).toBe("off");
  });
});
