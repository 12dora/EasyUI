// @vitest-environment happy-dom
/**
 * 用户风险:新建本地账户的必填星号排在标签之后,与其他表单(星号在标签之前)不一致,同一产品里两种读法。
 * 钉住:新建弹窗的标签走库的 FieldLabel,星号在文案之前。
 */
import { afterEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { CreateAccountModal } from "./create-modal";
import { LOCAL_ACCOUNTS_LABEL_CATALOG } from "./local-accounts-labels";
import type { EnterpriseLocalAccountsAdapter } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("新建本地账户的必填标签", () => {
  it("用户名与初始密码:星号在标签文字之前,非必填的邮箱没有星号", async () => {
    installReducedMotion();
    const labels = LOCAL_ACCOUNTS_LABEL_CATALOG["zh-CN"];
    view = await mount(
      <CreateAccountModal
        open
        canManage
        isLocalSuperadmin={false}
        labels={labels}
        locale="zh-CN"
        catalog={[]}
        catalogFailed={false}
        catalogLoading={false}
        baselinePermissions={[]}
        ensureCatalog={() => Promise.resolve([])}
        adapter={{} as EnterpriseLocalAccountsAdapter}
        onClose={() => undefined}
        onSubmit={() => Promise.resolve()}
        testId="acc"
      />,
    );
    await settle(20);
    const labelOf = (text: string) => Array.from(document.body.querySelectorAll<HTMLElement>("label")).find((el) => el.textContent?.includes(text));
    for (const text of [labels.username, labels.password]) {
      const label = labelOf(text);
      expect(label?.querySelector("[data-part='required-mark']"), text).not.toBeNull();
      expect((label?.textContent ?? "").startsWith("*"), text).toBe(true);
    }
    expect(labelOf(labels.email)?.querySelector("[data-part='required-mark']")).toBeNull();
  });
});
