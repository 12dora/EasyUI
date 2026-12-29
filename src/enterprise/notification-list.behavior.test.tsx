// @vitest-environment happy-dom
/**
 * 用户风险：通知页头常驻「重试」造成误解；未读状态、整行跳转与「标记已读」互相干扰。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "./behavior-test-utils";
import type { EnterpriseNotification } from "./models";
import { EnterpriseNotificationCenter } from "./notification-center";
import { EnterpriseNotificationList, isNotificationUnread, type EnterpriseNotificationListProps } from "./notification-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = { title: "通知", empty: "暂无通知", loadFailed: "加载失败", retry: "重试", refresh: "刷新", readAll: "全部已读", markRead: "标记已读" };

const items: EnterpriseNotification[] = [
  { id: "n1", title: "合同待审批", detail: "华东区 · 合同 C-1024", href: "/contracts/1024", unread: true },
  { id: "n2", title: "发货已完成", detail: "订单 S-88", readAt: "2026-10-01T00:00:00Z" },
];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function props(overrides: Partial<EnterpriseNotificationListProps> = {}): EnterpriseNotificationListProps {
  return { labels, items, loading: false, error: false, onRefresh: vi.fn(), onRead: vi.fn(), onReadAll: vi.fn(), ...overrides };
}

const buttonTexts = (root: ParentNode) => Array.from(root.querySelectorAll("button")).map((b) => b.textContent);

describe("EnterpriseNotificationList", () => {
  it("renders rows with unread marker, link and per-row mark-read only for unread", async () => {
    view = await mount(<EnterpriseNotificationList {...props()} />);
    const rows = view.host.querySelectorAll('[data-part="row"]');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.getAttribute("data-unread")).toBe("true");
    expect(rows[1]?.hasAttribute("data-unread")).toBe(false);
    expect(view.host.querySelector('[data-test-id="notification-list-link"]')?.getAttribute("href")).toBe("/contracts/1024");
    expect(view.host.querySelectorAll('[data-test-id="notification-list-mark-read"]')).toHaveLength(1);
    expect(view.host.querySelector('[data-part="detail"]')?.className).toContain("line-clamp-2");
  });

  it("shows refresh and read-all in header, never retry without error", async () => {
    view = await mount(<EnterpriseNotificationList {...props()} />);
    expect(buttonTexts(view.host)).toContain("全部已读");
    expect(buttonTexts(view.host)).not.toContain("重试");
  });

  it("hides read-all without handler or unread items", async () => {
    view = await mount(<EnterpriseNotificationList {...props({ onReadAll: undefined })} />);
    expect(view.host.querySelector('[data-test-id="notification-list-read-all"]')).toBeNull();
    await view.rerender(<EnterpriseNotificationList {...props({ items: [items[1]!] })} />);
    expect(view.host.querySelector('[data-test-id="notification-list-read-all"]')).toBeNull();
  });

  it("row click marks read via renderLink; mark-read does not navigate", async () => {
    const onRead = vi.fn();
    const linkClick = vi.fn();
    view = await mount(
      <EnterpriseNotificationList
        {...props({ onRead })}
        renderLink={({ href, className, testId, onClick, children }) => (
          <span data-href={href} className={className} data-test-id={testId} onClick={(e) => { linkClick(); onClick?.(e as never); }}>
            {children}
          </span>
        )}
      />,
    );
    await click(byTestId(view.host, "notification-list-link"));
    expect(onRead).toHaveBeenCalledWith("n1");
    expect(linkClick).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "notification-list-mark-read"));
    expect(onRead).toHaveBeenCalledTimes(2);
    expect(linkClick).toHaveBeenCalledTimes(1);
  });

  it("error notice carries retry wired to refresh", async () => {
    const onRefresh = vi.fn();
    view = await mount(<EnterpriseNotificationList {...props({ error: true, onRefresh })} />);
    expect(view.host.textContent).toContain("加载失败");
    const retry = Array.from(view.host.querySelectorAll("button")).find((b) => b.textContent === "重试");
    expect(retry).toBeTruthy();
    await click(retry!);
    expect(onRefresh).toHaveBeenCalled();
  });

  it("renders empty state and loading skeleton", async () => {
    view = await mount(<EnterpriseNotificationList {...props({ items: [] })} />);
    await settle(400);
    expect(view.host.textContent).toContain("暂无通知");
    await view.rerender(<EnterpriseNotificationList {...props({ items: [], loading: true })} testId="inbox" />);
    expect(view.host.querySelector('[data-test-id="inbox"]')).not.toBeNull();
    // 子部件由 testId 派生。
    expect(view.host.querySelector('[data-test-id="inbox-async-state"]')).not.toBeNull();
    expect(view.host.querySelector('[data-test-id="inbox-refresh"]')).not.toBeNull();
  });

  it("wraps rows in a divider container and hides empty state on error", async () => {
    view = await mount(<EnterpriseNotificationList {...props()} />);
    expect(view.host.querySelector('[data-part="rows"]')?.className).toContain("divide-y");
    expect(view.host.querySelector('[data-part="rows"]')?.children.length).toBe(2);
    await view.rerender(<EnterpriseNotificationList {...props({ items: [], error: true })} />);
    await settle(400);
    expect(view.host.textContent).toContain("加载失败");
    expect(view.host.textContent).not.toContain("暂无通知");
    expect(view.host.querySelector('[data-part="list"]')).toBeNull();
  });

  it("only marks unread items read on link click", async () => {
    const onRead = vi.fn();
    const list = [{ ...items[0]!, unread: false }];
    view = await mount(<EnterpriseNotificationList {...props({ items: list, onRead })} />);
    const link = byTestId(view.host, "notification-list-link");
    link.addEventListener("click", (e) => e.preventDefault());
    await click(link);
    expect(onRead).not.toHaveBeenCalled();
  });

  it("disables refresh during first load and renders sr-only unread label", async () => {
    view = await mount(<EnterpriseNotificationList {...props({ items: [], loading: true })} />);
    const refresh = byTestId(view.host, "notification-list-refresh") as HTMLButtonElement;
    expect(refresh.getAttribute("aria-busy")).toBe("true");
    await view.rerender(<EnterpriseNotificationList {...props({ labels: { ...labels, unread: "未读" } })} />);
    // 加载 → 就绪有一次交叉淡入,等它换上列表。
    await settle(400);
    const marks = view.host.querySelectorAll('[data-part="unread-label"]');
    expect(marks).toHaveLength(1);
    expect(marks[0]?.className).toContain("sr-only");
  });

  it("derives unread from readAt when unread is absent", () => {
    expect(isNotificationUnread({ id: "a", title: "t" })).toBe(true);
    expect(isNotificationUnread({ id: "a", title: "t", readAt: "2026-10-01" })).toBe(false);
    expect(isNotificationUnread({ id: "a", title: "t", unread: false, readAt: null })).toBe(false);
  });
});

describe("EnterpriseNotificationCenter header", () => {
  const center = (opts: { error: boolean; onReload?: () => void; list?: EnterpriseNotification[] }) => (
    <EnterpriseNotificationCenter
      title="通知" description="数据截至 10:30" empty="暂无通知" loadFailed="加载失败" retry="重试" refresh="刷新" dismiss="标记已读"
      items={opts.list ?? items} loading={false} error={opts.error} onReload={opts.onReload ?? vi.fn()} onDismiss={vi.fn()}
    />
  );
  const named = (root: ParentNode, text: string) => Array.from(root.querySelectorAll("button")).filter((b) => b.textContent === text);

  it("header shows refresh by default and retry only in the error state", async () => {
    const onReload = vi.fn();
    view = await mount(center({ error: false, onReload }));
    expect(named(view.host, "重试")).toHaveLength(0);
    await click(named(view.host, "刷新")[0]!);
    expect(onReload).toHaveBeenCalledTimes(1);
    await view.rerender(center({ error: true, onReload }));
    expect(named(view.host, "刷新")).toHaveLength(0);
    const retries = named(view.host, "重试");
    expect(retries).toHaveLength(1);
    await click(retries[0]!);
    expect(onReload).toHaveBeenCalledTimes(2);
  });

  it("wraps rows in their own divider container and hides empty copy on error", async () => {
    view = await mount(center({ error: false }));
    expect(view.host.querySelector(".divide-y")?.children.length).toBe(2);
    await view.rerender(center({ error: true, list: [] }));
    await settle(400);
    expect(view.host.textContent).not.toContain("暂无通知");
    expect(view.host.querySelector('[data-test-id="notification-center-page-async-state"]')).toBeNull();
  });

  it("derives sub-part test ids from the root testId", async () => {
    view = await mount(center({ error: false }));
    expect(view.host.querySelector('[data-test-id="notification-center-page"]')).not.toBeNull();
    expect(view.host.querySelector('[data-test-id="notification-center-page-reload"]')?.textContent).toBe("刷新");
    expect(view.host.querySelectorAll('[data-test-id="notification-center-page-dismiss"]')).toHaveLength(2);
  });
});
