/**
 * 用户风险:铃铛角标与列表在并发下错乱 —— 已读的条目被旧响应带回来、角标被变更前的总数盖回去、
 * 通知页标了已读顶栏还亮着、换人后旧回调用新账号的凭据发请求。
 */
import { describe, expect, it, vi } from "vitest";

import type { EnterpriseNotification } from "../models";
import { NotificationFeed } from "./notification-feed";
import type { EnterpriseShellNotificationPage, EnterpriseShellNotificationsAdapter } from "./types";

function item(id: string): EnterpriseNotification {
  return { id, title: `通知 ${id}` };
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (cause: unknown) => void = () => undefined;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function pagedAdapter(overrides: Partial<EnterpriseShellNotificationsAdapter> = {}) {
  const pages: Record<string, EnterpriseShellNotificationPage> = {
    first: { items: [item("a"), item("b")], unreadCount: 5, nextCursor: "c2" },
    c2: { items: [item("b"), item("c")], unreadCount: 5, nextCursor: null },
  };
  const adapter: EnterpriseShellNotificationsAdapter = {
    load: vi.fn(async () => []),
    loadPage: vi.fn(async (cursor: string | null) => pages[cursor ?? "first"] ?? { items: [], unreadCount: 0, nextCursor: null }),
    unreadCount: vi.fn(async () => 5),
    dismiss: vi.fn(async () => undefined),
    dismissAll: vi.fn(async () => undefined),
    ...overrides,
  };
  return adapter;
}

describe("NotificationFeed 分页", () => {
  it("首拉只取角标;打开后取第一页,加载更多去重追加", async () => {
    const adapter = pagedAdapter();
    const feed = new NotificationFeed(adapter);
    await feed.start();
    expect(adapter.loadPage).not.toHaveBeenCalled();
    expect(feed.getState().unreadCount).toBe(5);
    await feed.refresh();
    await feed.loadMore();
    expect(feed.getState().items.map((entry) => entry.id)).toEqual(["a", "b", "c"]);
    expect(feed.getState().nextCursor).toBeNull();
  });

  it("刷新作废在途的加载更多:迟到的下一页不追加到新列表", async () => {
    const more = deferred<EnterpriseShellNotificationPage>();
    const adapter = pagedAdapter();
    const feed = new NotificationFeed(adapter);
    await feed.refresh();
    vi.mocked(adapter.loadPage!).mockImplementationOnce(() => more.promise);
    const loading = feed.loadMore();
    await flush();
    expect(feed.getState().loadingMore).toBe(true);
    await feed.refresh();
    expect(feed.getState().loadingMore).toBe(false);
    more.resolve({ items: [item("late")], nextCursor: null });
    await loading;
    expect(feed.getState().items.map((entry) => entry.id)).toEqual(["a", "b"]);
    expect(feed.getState().nextCursor).toBe("c2");
  });

  it("忽略:乐观移除并减角标;变更前发出的未读总数作废", async () => {
    const count = deferred<number>();
    const unreadCount = vi.fn(async () => 4).mockImplementationOnce(() => count.promise);
    const adapter = pagedAdapter({ unreadCount });
    const feed = new NotificationFeed(adapter);
    await feed.refresh();
    const stale = feed.refreshUnread();
    await feed.dismiss("a");
    expect(feed.getState().items.map((entry) => entry.id)).toEqual(["b"]);
    await flush();
    count.resolve(5);
    await stale;
    await flush();
    expect(feed.getState().unreadCount).toBe(4);
    expect(unreadCount).toHaveBeenCalledTimes(2);
  });

  it("忽略失败:撤回墓碑并重拉", async () => {
    const adapter = pagedAdapter({ dismiss: vi.fn(async () => { throw new Error("offline"); }) });
    const feed = new NotificationFeed(adapter);
    await feed.refresh();
    await feed.dismiss("a");
    await flush();
    expect(adapter.loadPage).toHaveBeenCalledTimes(2);
    expect(feed.getState().items.map((entry) => entry.id)).toEqual(["a", "b"]);
  });

});

describe("NotificationFeed 已读事件与范围隔离", () => {
  it("已读事件:start 乐观移除,在途旧响应带回的条目被滤掉;failure 撤回重拉", async () => {
    const page = deferred<EnterpriseShellNotificationPage>();
    const first: EnterpriseShellNotificationPage = { items: [item("a"), item("b")], unreadCount: 5, nextCursor: null };
    const loadPage = vi.fn(async (): Promise<EnterpriseShellNotificationPage> => first);
    const feed = new NotificationFeed(pagedAdapter({ loadPage }));
    await feed.refresh();
    loadPage.mockImplementationOnce(() => page.promise);
    const inflight = feed.refresh();
    feed.applyReadEvent({ id: "a", phase: "start" });
    expect(feed.getState().unreadCount).toBe(4);
    page.resolve({ items: [item("a"), item("b")], unreadCount: 5, nextCursor: null });
    await inflight;
    expect(feed.getState().items.map((entry) => entry.id)).toEqual(["b"]);
    feed.applyReadEvent({ id: "a", phase: "failure" });
    await flush();
    expect(feed.getState().items.map((entry) => entry.id)).toEqual(["a", "b"]);
  });

  it("没见过 start 的 success:就地移除并重取角标", async () => {
    const unreadCount = vi.fn(async () => 4);
    const feed = new NotificationFeed(pagedAdapter({ unreadCount }));
    await feed.refresh();
    feed.applyReadEvent({ id: "b", count: 1 });
    await flush();
    expect(feed.getState().items.map((entry) => entry.id)).toEqual(["a"]);
    expect(feed.getState().unreadCount).toBe(4);
  });

  it("dispose 之后:回调不再改状态,失败也不再发请求", async () => {
    const dismiss = deferred<unknown>();
    const adapter = pagedAdapter({ dismiss: vi.fn(() => dismiss.promise) });
    const feed = new NotificationFeed(adapter);
    await feed.refresh();
    const pending = feed.dismiss("a");
    feed.dispose();
    dismiss.reject(new Error("offline"));
    await pending;
    await flush();
    expect(adapter.loadPage).toHaveBeenCalledTimes(1);
  });

  it("新范围的请求先等上一个范围的在途请求结束", async () => {
    const slow = deferred<EnterpriseShellNotificationPage>();
    const first = new NotificationFeed(pagedAdapter({ loadPage: vi.fn(() => slow.promise) }));
    void first.refresh();
    const nextAdapter = pagedAdapter();
    const second = new NotificationFeed(nextAdapter, first.idle());
    const started = second.refresh();
    await flush();
    expect(nextAdapter.loadPage).not.toHaveBeenCalled();
    slow.resolve({ items: [], unreadCount: 0, nextCursor: null });
    await started;
    expect(nextAdapter.loadPage).toHaveBeenCalledTimes(1);
  });
});

describe("NotificationFeed 请求中止", () => {
  it("dispose(换范围)中止在途的分页请求:signal 交给 adapter.loadPage", async () => {
    const signals: AbortSignal[] = [];
    const loadPage = vi.fn((_cursor: string | null, context: { signal: AbortSignal }) => {
      signals.push(context.signal);
      return new Promise<EnterpriseShellNotificationPage>(() => undefined);
    });
    const feed = new NotificationFeed(pagedAdapter({ loadPage }));
    void feed.refresh();
    await flush();
    expect(signals).toHaveLength(1);
    expect(signals[0]!.aborted).toBe(false);
    feed.dispose();
    expect(signals[0]!.aborted).toBe(true);
  });

  it("再次刷新中止上一次在途的第一页;简单列表的 adapter.load 同样拿到 signal", async () => {
    const signals: AbortSignal[] = [];
    const load = vi.fn((context: { signal: AbortSignal }) => {
      signals.push(context.signal);
      return new Promise<EnterpriseNotification[]>(() => undefined);
    });
    const feed = new NotificationFeed({ load, dismiss: vi.fn(async () => undefined), dismissAll: vi.fn(async () => undefined) });
    void feed.refresh();
    await flush();
    void feed.refresh();
    await flush();
    expect(signals).toHaveLength(2);
    expect(signals[0]!.aborted).toBe(true);
    expect(signals[1]!.aborted).toBe(false);
    feed.dispose();
    expect(signals[1]!.aborted).toBe(true);
  });
});

describe("NotificationFeed 作废后不再发请求", () => {
  it("排队等 after 期间被 dispose:不接 signal 的 adapter 也不会被调用", async () => {
    const slow = deferred<EnterpriseShellNotificationPage>();
    const first = new NotificationFeed(pagedAdapter({ loadPage: vi.fn(() => slow.promise) }));
    void first.refresh();
    const nextAdapter = pagedAdapter();
    const second = new NotificationFeed(nextAdapter, first.idle());
    void second.refresh();
    void second.refreshUnread();
    await flush();
    second.dispose();
    slow.resolve({ items: [], unreadCount: 0, nextCursor: null });
    await flush();
    expect(nextAdapter.loadPage).not.toHaveBeenCalled();
    expect(nextAdapter.unreadCount).not.toHaveBeenCalled();
  });

  it("角标请求带 signal,dispose 时中止", async () => {
    const signals: AbortSignal[] = [];
    const unreadCount = vi.fn((context: { signal: AbortSignal }) => {
      signals.push(context.signal);
      return new Promise<number>(() => undefined);
    });
    const feed = new NotificationFeed(pagedAdapter({ unreadCount }));
    void feed.refreshUnread();
    await flush();
    expect(signals).toHaveLength(1);
    expect(signals[0]!.aborted).toBe(false);
    feed.dispose();
    expect(signals[0]!.aborted).toBe(true);
  });

  it("pagesLoaded 随加载更多递增、刷新归零", async () => {
    const feed = new NotificationFeed(pagedAdapter());
    await feed.refresh();
    expect(feed.getState().pagesLoaded).toBe(0);
    await feed.loadMore();
    expect(feed.getState().pagesLoaded).toBe(1);
    await feed.refresh();
    expect(feed.getState().pagesLoaded).toBe(0);
  });
});

describe("NotificationFeed 全部已读事件", () => {
  it("all start:清空列表、角标归零,在途旧页带回的条目被滤掉;success 后重取角标", async () => {
    const page = deferred<EnterpriseShellNotificationPage>();
    const unreadCount = vi.fn(async () => 0);
    const loadPage = vi.fn(async (): Promise<EnterpriseShellNotificationPage> => ({ items: [item("a"), item("b")], unreadCount: 5, nextCursor: null }));
    const adapter = pagedAdapter({ loadPage, unreadCount });
    const feed = new NotificationFeed(adapter);
    await feed.refresh();
    loadPage.mockImplementationOnce(() => page.promise);
    const inflight = feed.refresh();
    feed.applyReadEvent({ all: true, phase: "start" });
    expect(feed.getState()).toMatchObject({ items: [], unreadCount: 0, nextCursor: null, loading: false });
    page.resolve({ items: [item("a"), item("b")], unreadCount: 5, nextCursor: "c2" });
    await inflight;
    expect(feed.getState().items).toEqual([]);
    feed.applyReadEvent({ all: true, phase: "success" });
    await flush();
    expect(unreadCount).toHaveBeenCalledTimes(1);
    expect(feed.getState().unreadCount).toBe(0);
    expect(adapter.dismissAll).not.toHaveBeenCalled();
  });

  it("all failure:撤回墓碑并重拉;没见过 start 的 success 不就地清空,向服务端对齐", async () => {
    const loadPage = vi.fn(async (): Promise<EnterpriseShellNotificationPage> => ({ items: [item("a"), item("b")], unreadCount: 5, nextCursor: null }));
    const feed = new NotificationFeed(pagedAdapter({ loadPage }));
    await feed.refresh();
    feed.applyReadEvent({ all: true, phase: "start" });
    feed.applyReadEvent({ all: true, phase: "failure" });
    await flush();
    expect(feed.getState().items.map((entry) => entry.id)).toEqual(["a", "b"]);
    expect(feed.getState().unreadCount).toBe(5);
    const loads = loadPage.mock.calls.length;
    feed.applyReadEvent({ all: true });
    expect(feed.getState().items.map((entry) => entry.id)).toEqual(["a", "b"]);
    await flush();
    expect(loadPage).toHaveBeenCalledTimes(loads + 1);
    expect(feed.getState().unreadCount).toBe(5);
  });

  it("清空之后、落定之前打开铃铛拉到的旧条目:成功后重拉列表,不留在铃铛里", async () => {
    const empty: EnterpriseShellNotificationPage = { items: [], unreadCount: 0, nextCursor: null };
    const stale: EnterpriseShellNotificationPage = { items: [item("x"), item("y")], unreadCount: 2, nextCursor: null };
    const loadPage = vi.fn(async (): Promise<EnterpriseShellNotificationPage> => empty).mockResolvedValueOnce(stale);
    const feed = new NotificationFeed(pagedAdapter({ loadPage, unreadCount: vi.fn(async () => 0) }));
    feed.applyReadEvent({ all: true, phase: "start" });
    await feed.refresh();
    expect(feed.getState().items.map((entry) => entry.id)).toEqual(["x", "y"]);
    feed.applyReadEvent({ all: true, phase: "success" });
    await flush();
    expect(loadPage).toHaveBeenCalledTimes(2);
    expect(feed.getState().items).toEqual([]);
    expect(feed.getState().unreadCount).toBe(0);
  });

  it("清空期间没拉过列表:成功后不重拉列表,只取角标", async () => {
    const adapter = pagedAdapter({ unreadCount: vi.fn(async () => 0) });
    const feed = new NotificationFeed(adapter);
    await feed.refresh();
    await feed.dismissAll();
    await flush();
    expect(adapter.loadPage).toHaveBeenCalledTimes(1);
    expect(adapter.unreadCount).toHaveBeenCalledTimes(1);
  });
});

describe("NotificationFeed 简单列表", () => {
  it("整份列表,角标留给条数;全部忽略清空", async () => {
    const adapter: EnterpriseShellNotificationsAdapter = {
      load: vi.fn(async () => [item("x"), item("y")]),
      dismiss: vi.fn(async () => undefined),
      dismissAll: vi.fn(async () => undefined),
    };
    const feed = new NotificationFeed(adapter);
    await feed.start();
    expect(feed.getState()).toMatchObject({ unreadCount: undefined, nextCursor: null });
    expect(feed.getState().items).toHaveLength(2);
    await feed.dismissAll();
    expect(feed.getState().items).toEqual([]);
    expect(adapter.load).toHaveBeenCalledTimes(1);
  });
});

describe("NotificationFeed 成败报告", () => {
  function reporter() {
    return { failed: vi.fn(), succeeded: vi.fn() };
  }

  it("列表 / 加载更多 / 角标的成败都报告;被新请求取代的列表失败不报告", async () => {
    const first = deferred<EnterpriseShellNotificationPage>();
    const loadPage = vi.fn(async (cursor: string | null) => ({ items: [item(cursor ?? "a")], unreadCount: 1, nextCursor: cursor ? null : "c2" }));
    loadPage.mockImplementationOnce(() => first.promise);
    const report = reporter();
    const feed = new NotificationFeed(pagedAdapter({ loadPage, unreadCount: vi.fn(async () => { throw new Error("offline"); }) }), undefined, report);
    const stale = feed.refresh();
    // 第一次请求真正发出之后才被取代(排队期间就被取代的请求根本不发,见「作废后不再发请求」)。
    await flush();
    await feed.refresh();
    first.reject(new Error("offline"));
    await stale;
    expect(report.failed).not.toHaveBeenCalled();
    expect(report.succeeded).toHaveBeenCalledWith("page");
    loadPage.mockRejectedValueOnce(new Error("offline"));
    await feed.loadMore();
    expect(report.failed).toHaveBeenLastCalledWith("page", expect.any(Error));
    await feed.refreshUnread();
    expect(report.failed).toHaveBeenLastCalledWith("unread", expect.any(Error));
  });

  it("忽略 / 已读 / 全部已读失败按动作报告;作废之后的失败丢弃", async () => {
    const report = reporter();
    const fail = vi.fn(async () => { throw new Error("503"); });
    const feed = new NotificationFeed(pagedAdapter({ dismiss: fail, markRead: fail, dismissAll: fail }), undefined, report);
    await feed.refresh();
    await feed.dismiss("a");
    await feed.markRead("b");
    await feed.dismissAll();
    expect(report.failed.mock.calls.map(([action]) => action)).toEqual(["dismiss", "markRead", "dismissAll"]);

    const late = deferred<unknown>();
    const disposed = new NotificationFeed(pagedAdapter({ dismiss: vi.fn(() => late.promise) }), undefined, report);
    await disposed.refresh();
    report.failed.mockClear();
    const pending = disposed.dismiss("a");
    disposed.dispose();
    late.reject(new Error("late"));
    await pending;
    disposed.reportFailure("dismissAll", new Error("late"));
    expect(report.failed).not.toHaveBeenCalled();
  });

  it("请求发出后会话标记变了(登出 / 被踢出):迟到的成败都不报告", async () => {
    let mark = 1;
    const report = { ...reporter(), session: () => mark };
    const late = deferred<number>();
    const feed = new NotificationFeed(pagedAdapter({ unreadCount: vi.fn(() => late.promise) }), undefined, report);
    const pending = feed.refreshUnread();
    await flush();
    mark = 2;
    late.reject(new Error("401"));
    await pending;
    feed.reportFailure("dismissAll", new Error("late"), 1);
    expect(report.failed).not.toHaveBeenCalled();
    feed.reportFailure("dismissAll", new Error("now"));
    expect(report.failed).toHaveBeenCalledTimes(1);
  });
});
