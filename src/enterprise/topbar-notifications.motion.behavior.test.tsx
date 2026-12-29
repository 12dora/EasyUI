// @vitest-environment happy-dom
/**
 * 用户风险:铃铛未读数变化时数字直接覆盖、忽略一条通知时其余条目瞬间上跳、加载中只有一个裸「…」。
 * 角标数值变化重挂并播一次 `easy-nav-badge-pop`;忽略的条目先收起再移除;加载骨架延迟出现、不闪。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MOTION_PRESETS } from "../motion-policy";
import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";
import type { EnterpriseLinkRenderer, EnterpriseNotification, EnterpriseShellLabels } from "./models";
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

const renderLink: EnterpriseLinkRenderer = ({ href, className, testId, onClick, children }) => (
  <a href={href} className={className} onClick={onClick} data-test-id={testId}>{children}</a>
);

const N1: EnterpriseNotification = { id: "n1", title: "合同待审批" };
const N2: EnterpriseNotification = { id: "n2", title: "发货已完成" };
const exitMs = Math.round(MOTION_PRESETS.default.exit.duration * 1000);
const PREFIX = "admin-topbar-actions";

interface Extra {
  items: EnterpriseNotification[];
  unreadCount?: number;
  loading?: boolean;
}

function actions({ items, unreadCount, loading }: Extra) {
  return (
    <EnterpriseTopbarActions
      locale="zh-CN"
      localeOptions={[{ code: "zh-CN", label: "简体中文" }]}
      onLocaleChange={() => undefined}
      labels={labels}
      notifications={{ items, unreadCount, loading, viewAllHref: "/notifications", onDismiss: () => undefined }}
      user={{ name: "张三", identity: "管理员" }}
      securityHref="/security"
      renderLink={renderLink}
      onLogout={() => undefined}
    />
  );
}

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

const badge = (): HTMLElement => byTestId(view!.host, `${PREFIX}-notifications-badge`);
const openBell = () => click(byTestId(view!.host, `${PREFIX}-notifications`).querySelector("button")!);
const itemTitles = (): string[] =>
  Array.from(view!.host.querySelectorAll(`[data-test-id='${PREFIX}-notification-item']`)).map((node) => (node.textContent ?? "").replace("×", ""));

describe("铃铛角标", () => {
  it("带 easy-nav-badge-pop;数值变化时重挂节点(重播一次),数值不变的重渲染不重挂", async () => {
    view = await mount(actions({ items: [], unreadCount: 3 }));
    const first = badge();
    expect(first.className).toContain("easy-nav-badge-pop");
    await view.rerender(actions({ items: [], unreadCount: 3 }));
    expect(badge()).toBe(first);
    await view.rerender(actions({ items: [], unreadCount: 4 }));
    expect(badge()).not.toBe(first);
    expect(badge().textContent).toBe("4");
    expect(badge().className).toContain("easy-nav-badge-pop");
  });

  it("超过 99 显示 99+,继续增长不再重挂", async () => {
    view = await mount(actions({ items: [], unreadCount: 100 }));
    const first = badge();
    expect(first.textContent).toBe("99+");
    await view.rerender(actions({ items: [], unreadCount: 120 }));
    expect(badge()).toBe(first);
  });
});

describe("铃铛条目", () => {
  it("条目与关闭按钮带颜色过渡(hover 不闪切)", async () => {
    view = await mount(actions({ items: [N1] }));
    await openBell();
    const row = view.host.querySelector<HTMLElement>(`[data-test-id='${PREFIX}-notification-item'] .easy-collapse-inner > div > div`);
    expect(row?.className).toContain("transition-colors");
    expect(byTestId(view.host, `${PREFIX}-notification-dismiss`).className).toContain("transition-colors");
  });

  it("被忽略的条目先收起(inert)再移除,其余条目留在原位", async () => {
    view = await mount(actions({ items: [N1, N2] }));
    await openBell();
    await view.rerender(actions({ items: [N2] }));
    expect(itemTitles()).toHaveLength(2);
    const leaving = view.host.querySelector<HTMLElement>(`[data-test-id='${PREFIX}-notification-item'][data-exiting='true']`);
    expect(leaving?.textContent).toContain("合同待审批");
    expect(leaving?.querySelector(".easy-collapse")?.hasAttribute("inert")).toBe(true);
    // 退场中的 li 不再算列表项(读屏不报空条目)。
    expect(leaving?.getAttribute("aria-hidden")).toBe("true");
    expect(view.host.querySelector(`[data-test-id='${PREFIX}-notification-item']:not([data-exiting])`)?.hasAttribute("aria-hidden")).toBe(false);
    await settle(exitMs + 40);
    expect(itemTitles()).toEqual(["发货已完成"]);
  });

  it("减少动态:被忽略的条目立即移除", async () => {
    installReducedMotion(true);
    view = await mount(actions({ items: [N1, N2] }));
    await openBell();
    await view.rerender(actions({ items: [N2] }));
    expect(itemTitles()).toEqual(["发货已完成"]);
  });
});

describe("铃铛加载态", () => {
  it("加载中是延迟出现的骨架行,不再是字面 …", async () => {
    view = await mount(actions({ items: [], loading: true }));
    await openBell();
    const loading = byTestId(view.host, `${PREFIX}-notifications-loading`);
    expect(loading.textContent).not.toContain("…");
    expect(loading.querySelector("[data-pending]")).not.toBeNull();
    await settle(260);
    expect(loading.querySelector("[data-part='skeleton']")).not.toBeNull();
    expect(loading.querySelector("[data-pending]")).toBeNull();
  });
});
