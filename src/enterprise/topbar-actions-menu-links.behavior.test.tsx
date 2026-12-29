// @vitest-environment happy-dom
/**
 * 用户风险:宿主想在用户菜单里加「个人资料」之类的入口,只能另起炉灶。`menuLinks` 让它们与
 * 安全设置链接同款(同一 renderLink、role="menuitem"、同样式)排在安全设置 / 退出之前;
 * 不传时菜单与以前完全一样。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "./behavior-test-utils";
import type { EnterpriseLinkRenderer, EnterpriseShellLabels } from "./models";
import { EnterpriseTopbarActions, type EnterpriseMenuLink } from "./topbar-actions";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

const labels: EnterpriseShellLabels = {
  switchLanguage: "切换语言",
  notifications: "通知",
  notificationsEmpty: "暂无通知",
  notificationsLoadFailed: "加载失败",
  notificationsClearAll: "全部清除",
  notificationsViewAll: "查看全部",
  notificationsDismiss: "忽略",
  userMenu: "账户菜单",
  securitySettings: "安全设置",
  logout: "退出登录",
  loggingOut: "退出中",
};

const rendered: string[] = [];

const renderLink: EnterpriseLinkRenderer = ({ href, className, testId, role, children }) => {
  rendered.push(href);
  return (
    <a href={href} className={className} role={role} data-test-id={testId}>
      {children}
    </a>
  );
};

async function openMenu(menuLinks?: readonly EnterpriseMenuLink[]): Promise<HTMLElement> {
  view = await mount(
    <EnterpriseTopbarActions
      locale="zh-CN"
      localeOptions={[{ code: "zh-CN", label: "简体中文" }]}
      onLocaleChange={() => undefined}
      labels={labels}
      user={{ name: "张三", identity: "管理员" }}
      securityHref="/security"
      menuLinks={menuLinks}
      renderLink={renderLink}
      onLogout={() => undefined}
    />,
  );
  await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));
  return byTestId(view.host, "admin-topbar-actions-user-menu");
}

function itemIds(menu: HTMLElement): string[] {
  return Array.from(menu.querySelectorAll("[role='menuitem']"), (node) => node.getAttribute("data-test-id") ?? "");
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  rendered.length = 0;
});

describe("EnterpriseTopbarActions — menuLinks", () => {
  it("额外链接经 renderLink 渲染,排在安全设置与退出之前,样式与安全设置一致", async () => {
    const menu = await openMenu([
      { href: "/profile", label: "个人资料", testId: "menu-profile" },
      { href: "/help", label: "帮助" },
    ]);
    expect(itemIds(menu)).toEqual(["menu-profile", "admin-topbar-actions-user-menu-link-1", "admin-topbar-actions-user-menu-security", "admin-topbar-actions-user-menu-logout"]);
    expect(rendered).toEqual(expect.arrayContaining(["/profile", "/help", "/security"]));
    const profile = byTestId(menu, "menu-profile");
    expect(profile.getAttribute("href")).toBe("/profile");
    expect(profile.textContent).toBe("个人资料");
    expect(profile.className).toBe(byTestId(menu, "admin-topbar-actions-user-menu-security").className);
    expect(byTestId(menu, "admin-topbar-actions-user-menu-link-1").textContent).toBe("帮助");
  });

  it("不传 menuLinks 时菜单与以前一样", async () => {
    const menu = await openMenu();
    expect(itemIds(menu)).toEqual(["admin-topbar-actions-user-menu-security", "admin-topbar-actions-user-menu-logout"]);
  });
});
