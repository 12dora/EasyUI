// @vitest-environment happy-dom
/**
 * 用户风险:铃铛弹层是 `role="menu"` 却装着「加载更多」按钮与可聚焦条目(读屏把按钮当菜单项读错、方向键乱跳);
 * 加载更多的接线与通知页不一致(翻页后没有结尾文字、失败不能就地重试);用户 / 语言菜单被连带改坏。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MOTION_PRESETS } from "../motion-policy";
import { byTestId, click, mount, settle, type MountedView } from "./behavior-test-utils";
import type { EnterpriseLinkRenderer, EnterpriseNotification, EnterpriseShellLabels } from "./models";
import type { EnterpriseNotificationLoadMore } from "./notification-list";
import { EnterpriseTopbarActions } from "./topbar-actions";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

const renderLink: EnterpriseLinkRenderer = ({ href, className, testId, role, onClick, children }) => (
  <a href={href} className={className} role={role} onClick={onClick} data-test-id={testId}>{children}</a>
);

const items: EnterpriseNotification[] = [
  { id: "n1", title: "合同待审批", href: "/contracts/1" },
  { id: "n2", title: "发货已完成" },
];

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function actions(loadMore?: EnterpriseNotificationLoadMore, extra: { items?: EnterpriseNotification[]; locale?: string } = {}) {
  return (
    <EnterpriseTopbarActions
      locale={extra.locale ?? "zh-CN"}
      localeOptions={[{ code: "zh-CN", label: "简体中文" }, { code: "en", label: "English" }]}
      onLocaleChange={() => undefined}
      labels={labels}
      notifications={{ items: extra.items ?? items, viewAllHref: "/notifications", onDismiss: () => undefined, onDismissAll: () => undefined, loadMore }}
      user={{ name: "张三", identity: "管理员" }}
      securityHref="/security"
      renderLink={renderLink}
      onLogout={() => undefined}
    />
  );
}

const bell = () => byTestId(view!.host, "admin-topbar-actions-notifications").querySelector("button") as HTMLButtonElement;
const surface = () => byTestId(view!.host, "admin-topbar-actions-notifications-menu");

async function frame(): Promise<void> {
  await act(async () => { await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))); });
}

describe("铃铛弹层是对话框", () => {
  it("触发器 aria-haspopup=dialog,弹层 role=dialog 且带名称;用户 / 语言弹层仍是 menu", async () => {
    view = await mount(actions());
    expect(bell().getAttribute("aria-haspopup")).toBe("dialog");
    expect(bell().getAttribute("aria-label")).toBe("通知");
    await click(bell());
    expect(bell().getAttribute("aria-expanded")).toBe("true");
    expect(surface().getAttribute("role")).toBe("dialog");
    expect(surface().getAttribute("aria-label")).toBe("通知");
    // 「查看全部」是普通链接,不再冒充 menuitem。
    expect(byTestId(view.host, "admin-topbar-actions-notifications-view-all").getAttribute("role")).toBeNull();
    expect(surface().querySelector("[role='menuitem']")).toBeNull();

    await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));
    expect(byTestId(view.host, "admin-topbar-actions-user-trigger").getAttribute("aria-haspopup")).toBe("menu");
    expect(byTestId(view.host, "admin-topbar-actions-user-menu").getAttribute("role")).toBe("menu");
    await click(byTestId(view.host, "admin-topbar-actions-language-switcher").querySelector("button") as HTMLElement);
    expect(byTestId(view.host, "admin-topbar-actions-language-menu").getAttribute("role")).toBe("menu");
  });

  it("打开后焦点进弹层;Esc 收起并把焦点还给铃铛", async () => {
    view = await mount(actions());
    await click(bell());
    await frame();
    expect(surface().contains(document.activeElement)).toBe(true);
    await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    await settle();
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-notifications-menu']")).toBeNull();
    expect(document.activeElement).toBe(bell());
    expect(bell().getAttribute("aria-expanded")).toBe("false");
  });

  it("方向键不再被弹层接管(条目自管焦点),Tab 顺序不被拦截", async () => {
    view = await mount(actions());
    await click(bell());
    await frame();
    const dismissAll = byTestId(view.host, "admin-topbar-actions-notifications-clear-all");
    dismissAll.focus();
    for (const key of ["ArrowDown", "ArrowUp", "Home", "End", "Tab"]) {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      await act(async () => { dismissAll.dispatchEvent(event); });
      expect(event.defaultPrevented).toBe(false);
    }
    expect(document.activeElement).toBe(dismissAll);
    // 对照:用户菜单仍由方向键漫游。
    await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));
    await frame();
    const menu = byTestId(view.host, "admin-topbar-actions-user-menu");
    const down = new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true });
    await act(async () => { menu.querySelector("a,button")!.dispatchEvent(down); });
    expect(down.defaultPrevented).toBe(true);
  });

  it("弹层里所有可聚焦项按文档顺序排列:清除 → 深链 → 忽略 → 查看全部", async () => {
    view = await mount(actions());
    await click(bell());
    const order = Array.from(surface().querySelectorAll<HTMLElement>("button, a[href]")).map((node) => node.getAttribute("data-test-id"));
    expect(order).toEqual([
      "admin-topbar-actions-notifications-clear-all",
      "admin-topbar-actions-notification-deeplink",
      "admin-topbar-actions-notification-dismiss",
      "admin-topbar-actions-notification-dismiss",
      "admin-topbar-actions-notifications-view-all",
    ]);
  });
});

describe("铃铛 loadMore", () => {
  it("没传 loadMore 时没有按钮", async () => {
    view = await mount(actions());
    await click(bell());
    expect(view.host.querySelector("[data-part='load-more']")).toBeNull();
  });

  it("按钮在列表滚动区里,子部件 test id 派生自铃铛;点击调用 onLoadMore", async () => {
    const loadMore: EnterpriseNotificationLoadMore = { hasMore: true, onLoadMore: vi.fn() };
    view = await mount(actions(loadMore));
    await click(bell());
    const button = byTestId(view.host, "admin-topbar-actions-notifications-load-more-button");
    expect(button.textContent).toBe("加载更多");
    expect(button.closest(".overflow-y-auto")).toBe(byTestId(view.host, "admin-topbar-actions-notifications-list").parentElement);
    expect(button.closest("[role='menu']")).toBeNull();
    expect(button.closest("[role='dialog']")).toBe(surface());
    await click(button);
    expect(loadMore.onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("加载中 busy、失败就地重试、翻过页到末页出结尾文字(pagesLoaded)、英文跟随 locale", async () => {
    view = await mount(actions({ hasMore: true, loading: true, onLoadMore: vi.fn() }));
    await click(bell());
    expect(byTestId(view.host, "admin-topbar-actions-notifications-load-more-button").getAttribute("aria-busy")).toBe("true");
    await view.rerender(actions({ hasMore: true, failed: true, onLoadMore: vi.fn() }));
    expect(byTestId(view.host, "admin-topbar-actions-notifications-load-more-button").textContent).toBe("加载失败，重试");
    await view.rerender(actions({ hasMore: false, pagesLoaded: 1, onLoadMore: vi.fn() }));
    expect(byTestId(view.host, "admin-topbar-actions-notifications-load-more-end").textContent).toBe("没有更多了");
    await view.rerender(actions({ hasMore: false, pagesLoaded: 0, onLoadMore: vi.fn() }));
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-notifications-load-more-end']")).toBeNull();
    await view.rerender(actions({ hasMore: true, onLoadMore: vi.fn() }, { locale: "en" }));
    expect(byTestId(view.host, "admin-topbar-actions-notifications-load-more-button").textContent).toBe("Load more");
  });

  it("条目被忽略至空而仍有下一页:空态与加载更多同时在,仍可继续加载", async () => {
    const onLoadMore = vi.fn();
    view = await mount(actions({ hasMore: true, onLoadMore }, { items: [] }));
    await click(bell());
    expect(view.host.textContent).toContain("暂无通知");
    await click(byTestId(view.host, "admin-topbar-actions-notifications-load-more-button"));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("弹层开着时忽略最后一条:加载更多不消失", async () => {
    const lm = { hasMore: true, onLoadMore: vi.fn() };
    view = await mount(actions(lm, { items: [items[0]!] }));
    await click(bell());
    await view.rerender(actions(lm, { items: [] }));
    // 被忽略的条目先收起再移除,空态在收起结束后出现。
    await settle(Math.round(MOTION_PRESETS.default.exit.duration * 1000) + 40);
    expect(view.host.textContent).toContain("暂无通知");
    expect(byTestId(view.host, "admin-topbar-actions-notifications-load-more-button")).toBeTruthy();
  });

  it("空列表且没有下一页、没翻过页:不出加载更多", async () => {
    view = await mount(actions({ hasMore: false, onLoadMore: vi.fn() }, { items: [] }));
    await click(bell());
    expect(view.host.textContent).toContain("暂无通知");
    expect(view.host.querySelector("[data-part='load-more']")).toBeNull();
  });
});
