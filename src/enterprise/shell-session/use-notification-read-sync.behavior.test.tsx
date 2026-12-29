// @vitest-environment happy-dom
/**
 * 用户风险:通知页点了忽略 / 铃铛点了全部清除,页面条目不消失或要等刷新;失败后撤回了别人已读成功的条目;
 * 别的账号的事件改了当前列表;成功后列表不重取,服务端已读状态迟迟不落到页面。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../behavior-test-utils";
import { createEnterpriseShellSession } from "./create-shell-session";
import { createNotificationReadChannel, type NotificationReadChannel } from "./notification-read-channel";
import type { EnterpriseShellSessionIdentity } from "./types";
import { useNotificationReadSync, type NotificationReadSyncResult } from "./use-notification-read-sync";

const invalidate = vi.hoisted(() => vi.fn());
vi.mock("../../data/async-data-cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../data/async-data-cache")>()),
  invalidateAsyncData: invalidate,
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row { id: string; title: string }
const ROWS: Row[] = [{ id: "n1", title: "审批" }, { id: "n2", title: "提醒" }, { id: "n3", title: "公告" }];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  invalidate.mockReset();
});

interface ProbeProps { channel: NotificationReadChannel; rows: Row[] | null; account?: string; reload?: () => void; onInvalidate?: () => void; cacheKey?: string }

async function render(props: ProbeProps) {
  const state: { current: NotificationReadSyncResult<Row> | undefined } = { current: undefined };
  function Probe({ channel, rows, account = "u1", reload, onInvalidate, cacheKey }: ProbeProps) {
    state.current = useNotificationReadSync(rows, { getId: (row) => row.id, accountKey: account, subscribe: channel.subscribe, reload, onInvalidate, cacheKey });
    return null;
  }
  view = await mount(<Probe {...props} />);
  const rerender = (next: Partial<ProbeProps>) => view?.rerender(<Probe {...props} {...next} />);
  const ids = () => state.current?.items.map((row) => row.id);
  return { state, rerender, ids };
}

function publish(channel: NotificationReadChannel, event: Parameters<NotificationReadChannel["publish"]>[0]) {
  act(() => channel.publish(event));
}

describe("useNotificationReadSync", () => {
  it("hides on start, marks it pending, and invalidates the cache key on success", async () => {
    const channel = createNotificationReadChannel();
    const { state, ids } = await render({ channel, rows: ROWS, cacheKey: "/notifications" });
    publish(channel, { id: "n2", phase: "start", accountKey: "u1" });
    expect(ids()).toEqual(["n1", "n3"]);
    expect([...(state.current?.pendingIds ?? [])]).toEqual(["n2"]);
    publish(channel, { id: "n2", phase: "success", accountKey: "u1" });
    expect(ids()).toEqual(["n1", "n3"]);
    expect(state.current?.pendingIds.size).toBe(0);
    expect(invalidate).toHaveBeenCalledWith("/notifications");
  });

  it("keeps the same items array across rerenders with a new inline getId and callbacks", async () => {
    const channel = createNotificationReadChannel();
    const { state, rerender } = await render({ channel, rows: ROWS });
    publish(channel, { id: "n2", phase: "start" });
    const before = state.current?.items;
    await rerender({ reload: () => undefined, onInvalidate: () => undefined });
    expect(state.current?.items).toBe(before);
    expect(before?.map((row) => row.id)).toEqual(["n1", "n3"]);
  });

  it("calls onInvalidate when no cache key is given", async () => {
    const channel = createNotificationReadChannel();
    const onInvalidate = vi.fn();
    await render({ channel, rows: ROWS, onInvalidate });
    publish(channel, { all: true });
    expect(onInvalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("restores only its own clear-all batch on failure and reloads", async () => {
    const channel = createNotificationReadChannel();
    const reload = vi.fn();
    const { state, ids } = await render({ channel, rows: ROWS, reload });
    publish(channel, { id: "n1", phase: "start", accountKey: "u1" });
    publish(channel, { all: true, phase: "start", accountKey: "u1" });
    expect(ids()).toEqual([]);
    // 全部清除这一批不含单条在途的 n1。
    expect([...(state.current?.pendingIds ?? [])].sort()).toEqual(["n1", "n2", "n3"]);
    publish(channel, { all: true, phase: "failure", accountKey: "u1" });
    expect(ids()).toEqual(["n2", "n3"]);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("ignores another account's events", async () => {
    const channel = createNotificationReadChannel();
    const reload = vi.fn();
    const { ids } = await render({ channel, rows: ROWS, reload });
    publish(channel, { all: true, phase: "start", accountKey: "u2" });
    publish(channel, { all: true, phase: "failure", accountKey: "u2" });
    expect(ids()).toEqual(["n1", "n2", "n3"]);
    expect(reload).not.toHaveBeenCalled();
  });

  it("prunes settled ids once the reloaded list drops them, and resets on account switch", async () => {
    const channel = createNotificationReadChannel();
    const { state, rerender, ids } = await render({ channel, rows: ROWS });
    publish(channel, { id: "n1", phase: "start" });
    publish(channel, { id: "n1", phase: "success" });
    await rerender({ rows: ROWS.slice(1) });
    expect(state.current?.hidden.size).toBe(0);
    publish(channel, { id: "n2", phase: "start" });
    expect(ids()).toEqual(["n3"]);
    await rerender({ rows: ROWS.slice(1), account: "u2" });
    expect(ids()).toEqual(["n2", "n3"]);
  });

  it("is bound to the session channel via session.useNotificationReadSync", async () => {
    let finish: () => void = () => undefined;
    const session = createEnterpriseShellSession<EnterpriseShellSessionIdentity>({
      loadIdentity: async () => { throw new Error("unused"); },
      endLocalSession: () => undefined,
      parseSnapshot: () => null,
      notifications: { load: async () => [], dismiss: async () => undefined, dismissAll: () => new Promise<void>((resolve) => { finish = resolve; }) },
    }, { storageKey: "test.shell.read-sync", onAccountSwitch: () => undefined, onSessionCleared: () => undefined });
    const state: { current: Row[] | undefined } = { current: undefined };
    function Page() {
      state.current = session.useNotificationReadSync(ROWS, { getId: (row) => row.id, accountKey: "u1", cacheKey: "/notifications" }).items;
      return null;
    }
    view = await mount(<Page />);
    let run: Promise<void> = Promise.resolve();
    act(() => { run = session.markAllNotificationsRead("u1"); });
    expect(state.current).toEqual([]);
    await act(async () => { finish(); await run; });
    await settle();
    expect(state.current).toEqual([]);
    expect(invalidate).toHaveBeenCalledWith("/notifications");
  });
});
