// @vitest-environment happy-dom
/**
 * 用户风险:宿主把设置分区页签条画在 EasyFrame 设置面(登录与权限 / 本地账户 / 系统服务)**上方**,
 * 面自己再画一个 PageHeader —— 指示条落不到页头底线上,和其它设置页不一样;无权限时页签条还会消失。
 * 三个面统一用 `headerTabs` 把页签条放进自己的 PageHeader `tabs`(授权与拒绝两种状态都一样)。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { TabList } from "../primitives/tabs";
import {
  EnterpriseLocalAccountsSurface,
  type EnterpriseLocalAccountsAdapter,
} from "../enterprise-local-accounts/index";
import { EnterpriseAccessSettingsSurface, type EnterpriseAccessSettingsAdapter } from "./access-settings-surface";
import { installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import { EnterpriseUpstreamHealthController, type EnterpriseUpstreamHealthAdapter } from "./upstream-health-controller";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" });

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

/** 任何方法都返回永不完成的 Promise:只看页头,不关心正文加载。 */
function pendingAdapter<T>(): T {
  return new Proxy({}, { get: () => () => new Promise(() => undefined) }) as T;
}

const sectionTabs = (
  <TabList
    idBase="section"
    aria-label="系统设置"
    anchor="header-line"
    activeKey="access"
    tabs={[
      { key: "access", label: "登录与权限" },
      { key: "accounts", label: "本地账户" },
      { key: "upstream", label: "系统服务" },
    ]}
    onSelect={() => undefined}
    testId="section-tabs"
  />
);

/** 页签条必须在唯一的 h1 所在页头的 tabs 行里,而不是页头外面。 */
function expectTabsInHeader(host: ParentNode) {
  const h1s = host.querySelectorAll("h1");
  expect(h1s).toHaveLength(1);
  const header = h1s[0]!.closest("header");
  const tabs = host.querySelector("[data-test-id='section-tabs']");
  expect(tabs).not.toBeNull();
  expect(tabs!.closest("[data-part='page-header-tabs']")?.closest("header")).toBe(header);
  expect(host.querySelectorAll("[data-test-id='section-tabs']")).toHaveLength(1);
}

function surfaces(granted: boolean, headerTabs?: ReactNode) {
  return {
    access: (
      <EnterpriseAccessSettingsSurface
        adapter={pendingAdapter<EnterpriseAccessSettingsAdapter>()}
        labels={labels.access}
        permissions={{ viewIdentity: granted, manageIdentity: false, viewAuthorization: false, manageAuthorization: false }}
        locale="zh-CN"
        headerTabs={headerTabs}
      />
    ),
    accounts: (
      <EnterpriseLocalAccountsSurface
        adapter={pendingAdapter<EnterpriseLocalAccountsAdapter>()}
        permissions={{ view: granted, manage: false }}
        capabilities={{ isLocalSuperadmin: false, accountId: "u-1" }}
        locale="zh-CN"
        headerTabs={headerTabs}
      />
    ),
    upstream: (
      <EnterpriseUpstreamHealthController
        adapter={pendingAdapter<EnterpriseUpstreamHealthAdapter>()}
        labels={labels.upstream}
        locale="zh-CN"
        canView={granted}
        canManage={false}
        headerTabs={headerTabs}
      />
    ),
  } as const;
}

const names = ["access", "accounts", "upstream"] as const;

describe("设置面 headerTabs:分区页签条进面自己的 PageHeader tabs", () => {
  it.each(names)("%s · 有权限:页签条在页头 tabs 行,页头只有一个", async (name) => {
    installReducedMotion(true);
    view = await mount(surfaces(true, sectionTabs)[name]);
    await settle(10);
    expectTabsInHeader(view.host);
  });

  it.each(names)("%s · 无权限:拒绝态页头里仍有页签条(不消失再出现)", async (name) => {
    installReducedMotion(true);
    view = await mount(surfaces(false, sectionTabs)[name]);
    await settle(10);
    expectTabsInHeader(view.host);
  });

  it.each(names)("%s · 不传 headerTabs:页头没有 tabs 行(与之前一致)", async (name) => {
    installReducedMotion(true);
    view = await mount(surfaces(true)[name]);
    await settle(10);
    expect(view.host.querySelectorAll("h1")).toHaveLength(1);
    expect(view.host.querySelector("[data-part='page-header-tabs']")).toBeNull();
  });

  it("access · showHeader={false} 时不画页头,headerTabs 也不画(页头归宿主)", async () => {
    installReducedMotion(true);
    view = await mount(
      <EnterpriseAccessSettingsSurface
        adapter={pendingAdapter<EnterpriseAccessSettingsAdapter>()}
        labels={labels.access}
        permissions={{ viewIdentity: true, manageIdentity: false, viewAuthorization: false, manageAuthorization: false }}
        locale="zh-CN"
        showHeader={false}
        headerTabs={sectionTabs}
      />,
    );
    await settle(10);
    expect(view.host.querySelectorAll("h1")).toHaveLength(0);
    expect(view.host.querySelector("[data-test-id='section-tabs']")).toBeNull();
  });
});
