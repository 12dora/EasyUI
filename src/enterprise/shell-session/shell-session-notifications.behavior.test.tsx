// @vitest-environment happy-dom
/**
 * 用户风险:通知拉取 / 标已读失败时毫无反馈(宿主只能包一层 adapter 自己弹);重复失败堆成一摞提示;
 * 上一个账号迟到的失败弹在新账号的屏幕上;铃铛的「全部已读」绕过会话路径 —— 重复调接口、已打开的通知页不同步。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast, toastBus } from "../../toast";
import { mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseNotification } from "../models";
import { createEnterpriseShellSession } from "./create-shell-session";
import type {
  EnterpriseShellNotificationReadEvent,
  EnterpriseShellNotificationsAdapter,
  EnterpriseShellNotificationsOptions,
  EnterpriseShellSessionIdentity,
  EnterpriseShellSessionOptions,
} from "./types";
import { SHELL_NOTIFICATIONS_UNREAD_TOAST_ID, type EnterpriseShellNotificationsState } from "./use-shell-notifications";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ITEMS: EnterpriseNotification[] = [{ id: "n1", title: "审批" }, { id: "n2", title: "提醒" }];
const IDENTITY: EnterpriseShellSessionIdentity = { accountId: "acc-1", mustChangePassword: false, permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact" };

function deferred() {
  let resolve: () => void = () => undefined;
  let reject: (cause: Error) => void = () => undefined;
  const promise = new Promise<void>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

let view: MountedView | null = null;
let counter = 0;

function setup(notifications: Partial<EnterpriseShellNotificationsAdapter>, options: Partial<EnterpriseShellSessionOptions> = {}) {
  counter += 1;
  return createEnterpriseShellSession<EnterpriseShellSessionIdentity>({
    loadIdentity: async () => { throw new Error("unused"); },
    endLocalSession: () => undefined,
    parseSnapshot: () => null,
    notifications: { load: async () => ITEMS, dismiss: async () => undefined, dismissAll: async () => undefined, ...notifications },
  }, { storageKey: `test.shell.notifications.${counter}`, idleTimeoutMs: 1, onAccountSwitch: () => undefined, onSessionCleared: () => undefined, ...options });
}

type Session = ReturnType<typeof setup>;

async function renderBell(session: Session, accountKey = "acc-1", options?: EnterpriseShellNotificationsOptions) {
  const state: { current: EnterpriseShellNotificationsState | undefined } = { current: undefined };
  function Probe({ account, extra }: { account: string; extra?: EnterpriseShellNotificationsOptions }) {
    state.current = session.useShellNotifications(true, "/zh-CN/app/notifications", account, extra);
    return null;
  }
  view = await mount(<Probe account={accountKey} extra={options} />);
  await settle();
  const rerender = (account: string, extra?: EnterpriseShellNotificationsOptions) => view?.rerender(<Probe account={account} extra={extra} />);
  return { state, rerender };
}

function shown() {
  return toastBus.getSnapshot().map(({ id, variant, message }) => ({ id, variant, message }));
}

beforeEach(() => {
  Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: undefined });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  toastBus.clear();
});

describe("通知失败的缺省提示", () => {
  it("角标失败:按界面语言出警告(固定 id),取到角标后收起;列表 / 加载更多失败不弹,只交给回调", async () => {
    const loadPage = vi.fn(async (cursor: string | null) => ({ items: cursor ? [] : ITEMS, unreadCount: 2, nextCursor: cursor ? null : "c2" }));
    loadPage.mockRejectedValueOnce(new Error("offline"));
    const unreadCount = vi.fn(async () => 1).mockRejectedValueOnce(new Error("offline"));
    const onNotificationError = vi.fn();
    const session = setup({ loadPage, unreadCount });
    const { state } = await renderBell(session, "acc-1", { locale: "en", onNotificationError });
    expect(shown()).toEqual([{ id: SHELL_NOTIFICATIONS_UNREAD_TOAST_ID, variant: "warning", message: "Failed to load notifications. Try again later." }]);
    expect(onNotificationError).toHaveBeenLastCalledWith({ action: "unread", cause: expect.any(Error) });

    await act(async () => { state.current?.onOpen?.(); });
    await settle();
    expect(state.current?.error).toBe(true);
    expect(onNotificationError).toHaveBeenLastCalledWith({ action: "page", cause: expect.any(Error) });
    await act(async () => { state.current?.onOpen?.(); });
    await settle();
    loadPage.mockRejectedValueOnce(new Error("offline"));
    await act(async () => { await state.current?.loadMore.onLoadMore(); });
    expect(state.current?.loadMore.failed).toBe(true);
    expect(onNotificationError).toHaveBeenCalledTimes(3);
    expect(shown().map((entry) => entry.id)).toEqual([SHELL_NOTIFICATIONS_UNREAD_TOAST_ID]);

    // 一次成功的忽略之后重取角标:角标恢复,警告收起。
    await act(async () => { await state.current?.onDismiss?.("n1"); });
    await settle();
    expect(shown()).toEqual([]);
  });

  it("角标警告按轮次:用户关掉后本轮不再弹,取到角标后开新一轮;「连不上服务器」在场时不叠加", async () => {
    const offline = new Error("offline");
    const unreadCount = vi.fn(async () => 1);
    for (const fail of [true, true, false, true, false, true]) {
      if (fail) unreadCount.mockRejectedValueOnce(offline);
      else unreadCount.mockResolvedValueOnce(1);
    }
    const session = setup({ loadPage: async () => ({ items: ITEMS, unreadCount: 2, nextCursor: null }), unreadCount });
    const { state } = await renderBell(session);
    const unreadShown = () => shown().filter((entry) => entry.id === SHELL_NOTIFICATIONS_UNREAD_TOAST_ID).length;
    const dismissOne = async (id: string) => { await act(async () => { await state.current?.onDismiss?.(id); }); await settle(); };
    expect(unreadShown()).toBe(1);
    act(() => { toast.dismiss(SHELL_NOTIFICATIONS_UNREAD_TOAST_ID); });
    await dismissOne("x1");
    expect(unreadShown()).toBe(0);
    await dismissOne("x2");
    await dismissOne("x3");
    expect(unreadShown()).toBe(1);
    await dismissOne("x4");
    expect(unreadShown()).toBe(0);
    act(() => { toast.warning("暂时连不上服务器", { id: "shell-session-unreachable", duration: 0 }); });
    await dismissOne("x5");
    expect(unreadCount).toHaveBeenCalledTimes(6);
    expect(shown().map((entry) => entry.id)).toEqual(["shell-session-unreachable"]);
  });

  it("忽略 / 点开标已读失败:一次性错误提示,并交给 onNotificationError;文案给空串只关提示", async () => {
    const dismiss = vi.fn(async () => { throw new Error("503"); });
    const markRead = vi.fn(async () => { throw new Error("503"); });
    const onNotificationError = vi.fn();
    const session = setup({ dismiss, markRead }, { labels: { markReadFailed: "会话文案" } });
    const { state, rerender } = await renderBell(session, "acc-1", { onNotificationError });
    await act(async () => { await state.current?.onDismiss?.("n1"); });
    await settle();
    expect(shown()).toEqual([{ id: expect.any(String), variant: "error", message: "会话文案" }]);
    expect(onNotificationError).toHaveBeenCalledWith({ action: "dismiss", cause: expect.any(Error) });

    toastBus.clear();
    await rerender("acc-1", { onNotificationError, labels: { markReadFailed: "" } });
    await act(async () => { state.current?.onItemOpen?.("n2"); });
    await settle();
    expect(shown()).toEqual([]);
    expect(onNotificationError).toHaveBeenLastCalledWith({ action: "markRead", cause: expect.any(Error) });
    expect(state.current?.items.map((entry) => entry.id)).toEqual(["n1", "n2"]);
  });

  it("不传第 4 个参数:语言跟随身份的界面语言(没有身份时 zh-CN)", async () => {
    const dismiss = vi.fn(async () => { throw new Error("503"); });
    const session = setup({ dismiss });
    const { state } = await renderBell(session);
    await act(async () => { await state.current?.onDismiss?.("n1"); });
    await settle();
    expect(shown().map((entry) => entry.message)).toEqual(["标记已读失败，请重试"]);
    toastBus.clear();
    act(() => { session.store.write("en", IDENTITY); });
    await act(async () => { await state.current?.onDismiss?.("n2"); });
    await settle();
    expect(shown().map((entry) => entry.message)).toEqual(["Failed to mark as read. Try again."]);
  });

  it("换了账号、会话被清空(早于 React 作废铃铛)或卸载之后才回来的失败:不提示、不回调", async () => {
    const pending = [deferred(), deferred(), deferred()];
    let calls = 0;
    const dismiss = vi.fn(() => { calls += 1; return pending[calls - 1]?.promise ?? Promise.resolve(); });
    const onNotificationError = vi.fn();
    const session = setup({ dismiss });
    const { state, rerender } = await renderBell(session, "acc-1", { onNotificationError });

    await act(async () => { void state.current?.onDismiss?.("n1"); });
    await rerender("acc-2", { onNotificationError });
    await settle();
    await act(async () => { pending[0]?.reject(new Error("late")); });
    await settle();

    // 401 踢出:存储同步清空,铃铛此刻还挂着、数据源尚未作废。
    await act(async () => { void state.current?.onDismiss?.("n1"); });
    act(() => { session.store.clear(); });
    await act(async () => { pending[1]?.reject(new Error("late")); });
    await settle();

    await act(async () => { void state.current?.onDismiss?.("n2"); });
    await view?.unmount();
    view = null;
    await act(async () => { pending[2]?.reject(new Error("late")); });
    await settle();
    expect(dismiss).toHaveBeenCalledTimes(3);
    expect(onNotificationError).not.toHaveBeenCalled();
    expect(shown()).toEqual([]);
  });
});

describe("铃铛「全部清除」走会话路径", () => {
  it("调一次 dismissAll,发 all 事件(订阅方可同步),与通知页的同一动作合并", async () => {
    const call = deferred();
    const dismissAll = vi.fn(() => call.promise);
    const session = setup({ dismissAll });
    const events: EnterpriseShellNotificationReadEvent[] = [];
    const unsubscribe = session.subscribeNotificationRead((event) => { events.push(event); });
    const { state } = await renderBell(session);
    expect(state.current?.items).toHaveLength(2);

    await act(async () => { state.current?.onDismissAll?.(); });
    const page = session.markAllNotificationsRead("acc-1");
    expect(state.current?.items).toEqual([]);
    await act(async () => { call.resolve(); await page; });
    await settle();
    expect(dismissAll).toHaveBeenCalledTimes(1);
    expect(events).toEqual([{ all: true, accountKey: "acc-1", phase: "start" }, { all: true, accountKey: "acc-1", phase: "success" }]);
    unsubscribe();
  });

  it("铃铛发起的失败:撤回并提示一次,订阅方收到 failure,Promise 不 reject", async () => {
    const dismissAll = vi.fn(async () => { throw new Error("503"); });
    const session = setup({ dismissAll });
    const events: EnterpriseShellNotificationReadEvent[] = [];
    session.subscribeNotificationRead((event) => { events.push(event); });
    const { state } = await renderBell(session);
    await act(async () => { await state.current?.onDismissAll?.(); });
    await settle();
    expect(state.current?.items.map((entry) => entry.id)).toEqual(["n1", "n2"]);
    expect(shown()).toEqual([{ id: expect.any(String), variant: "error", message: "全部清除失败，请重试" }]);
    expect(events.map((event) => event.phase)).toEqual(["start", "failure"]);
  });

  it("通知页发起的失败(铃铛并入在途那一次也算):铃铛不提示,由页面处理", async () => {
    const call = deferred();
    const dismissAll = vi.fn(() => call.promise);
    const onNotificationError = vi.fn();
    const session = setup({ dismissAll });
    const { state } = await renderBell(session, "acc-1", { onNotificationError });
    let pageFailed = false;
    let page: Promise<void> = Promise.resolve();
    await act(async () => { page = session.markAllNotificationsRead("acc-1").catch(() => { pageFailed = true; }); });
    await act(async () => { state.current?.onDismissAll?.(); });
    await act(async () => { call.reject(new Error("503")); await page; });
    await settle();
    expect(dismissAll).toHaveBeenCalledTimes(1);
    expect(pageFailed).toBe(true);
    expect(onNotificationError).not.toHaveBeenCalled();
    expect(shown()).toEqual([]);
    expect(state.current?.items.map((entry) => entry.id)).toEqual(["n1", "n2"]);
  });
});
