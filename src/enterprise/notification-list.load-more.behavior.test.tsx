// @vitest-environment happy-dom
/**
 * 用户风险:通知页分页时没有「加载更多」入口、失败后无法就地重试、首页失败时还露出一个孤零零的按钮。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "./behavior-test-utils";
import type { EnterpriseNotification } from "./models";
import { EnterpriseNotificationCenter } from "./notification-center";
import { EnterpriseNotificationList, type EnterpriseNotificationListProps, type EnterpriseNotificationLoadMore } from "./notification-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = { title: "通知", empty: "暂无通知", loadFailed: "加载失败", retry: "重试", refresh: "刷新", readAll: "全部已读", markRead: "标记已读" };
const items: EnterpriseNotification[] = [
  { id: "n1", title: "合同待审批", unread: true },
  { id: "n2", title: "发货已完成", readAt: "2026-10-01T00:00:00Z" },
];

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function props(overrides: Partial<EnterpriseNotificationListProps> = {}): EnterpriseNotificationListProps {
  return { labels, items, loading: false, error: false, onRefresh: vi.fn(), onRead: vi.fn(), ...overrides };
}

describe("EnterpriseNotificationList loadMore", () => {
  it("no LoadMore without the prop", async () => {
    view = await mount(<EnterpriseNotificationList {...props()} />);
    expect(view.host.querySelector('[data-part="load-more"]')).toBeNull();
  });

  it("renders LoadMore under the list with derived test ids; click calls onLoadMore", async () => {
    const loadMore: EnterpriseNotificationLoadMore = { hasMore: true, onLoadMore: vi.fn() };
    view = await mount(<EnterpriseNotificationList {...props({ loadMore })} />);
    const button = byTestId(view.host, "notification-list-load-more-button")!;
    expect(button.textContent).toBe("加载更多");
    await click(button);
    expect(loadMore.onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("busy and inline retry follow loading / failed; end text on the last page; English via locale", async () => {
    view = await mount(<EnterpriseNotificationList {...props({ loadMore: { hasMore: true, loading: true, onLoadMore: vi.fn() } })} />);
    expect(byTestId(view.host, "notification-list-load-more-button")!.getAttribute("aria-busy")).toBe("true");
    await view.rerender(<EnterpriseNotificationList {...props({ loadMore: { hasMore: true, failed: true, onLoadMore: vi.fn() } })} />);
    expect(byTestId(view.host, "notification-list-load-more-button")!.textContent).toBe("加载失败，重试");
    // 翻过页(pagesLoaded > 0)且没有更多:出结尾文字;单页列表不出。
    await view.rerender(<EnterpriseNotificationList {...props({ loadMore: { hasMore: false, pagesLoaded: 1, onLoadMore: vi.fn() } })} />);
    expect(byTestId(view.host, "notification-list-load-more-end")!.textContent).toBe("没有更多了");
    await view.rerender(<EnterpriseNotificationList {...props({ locale: "en-US", loadMore: { hasMore: true, onLoadMore: vi.fn() } })} />);
    expect(byTestId(view.host, "notification-list-load-more-button")!.textContent).toBe("Load more");
  });

  it("hidden when the first page failed with no rows", async () => {
    view = await mount(<EnterpriseNotificationList {...props({ items: [], error: true, loadMore: { hasMore: true, onLoadMore: vi.fn() } })} />);
    expect(view.host.querySelector('[data-part="load-more"]')).toBeNull();
  });
});

describe("EnterpriseNotificationCenter loadMore", () => {
  it("renders LoadMore with the center's test id prefix", async () => {
    const onLoadMore = vi.fn();
    view = await mount(
      <EnterpriseNotificationCenter
        title="通知" description="" empty="暂无通知" loadFailed="加载失败" retry="重试" refresh="刷新" dismiss="忽略"
        items={items} loading={false} error={false} onReload={vi.fn()} onDismiss={vi.fn()}
        loadMore={{ hasMore: true, total: 9, onLoadMore }}
      />,
    );
    expect(byTestId(view.host, "notification-center-page-load-more-count")!.textContent).toBe("已显示 2 / 共 9 条");
    await click(byTestId(view.host, "notification-center-page-load-more-button")!);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });
});
