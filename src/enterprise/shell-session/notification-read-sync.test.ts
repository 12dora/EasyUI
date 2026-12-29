import { describe, expect, it } from "vitest";
import {
  applyNotificationReadEvent,
  EMPTY_NOTIFICATION_READ_SYNC_STATE,
  notificationReadPendingIds,
  pruneNotificationReadState,
  type NotificationReadSyncState,
} from "./notification-read-sync";

/**
 * 用户风险:通知页与铃铛不同步 —— 铃铛「全部清除」后页面还挂着旧条目;失败后已读成功的条目被一起撤回;
 * 别的账号的事件改了当前列表;藏起的 id 越积越多。
 * `start` 乐观藏起,`success` 保持藏起并让缓存作废,`failure` 撤回并重取;别的账号的事件不理。
 */

const LISTED = ["n1", "n2", "n3"];

function hidden(state: NotificationReadSyncState): string[] {
  return [...state.hidden].sort();
}

function pending(state: NotificationReadSyncState): string[] {
  return [...notificationReadPendingIds(state)].sort();
}

describe("applyNotificationReadEvent", () => {
  it("hides a single item on start and keeps it hidden on success", () => {
    const started = applyNotificationReadEvent(EMPTY_NOTIFICATION_READ_SYNC_STATE, { id: "n2", phase: "start", accountKey: "u1" }, "u1", LISTED);
    expect(hidden(started.state)).toEqual(["n2"]);
    expect(pending(started.state)).toEqual(["n2"]);
    expect(started.effect).toBe("none");
    const settled = applyNotificationReadEvent(started.state, { id: "n2", phase: "success", accountKey: "u1" }, "u1", LISTED);
    expect(hidden(settled.state)).toEqual(["n2"]);
    expect(pending(settled.state)).toEqual([]);
    expect(settled.effect).toBe("invalidate");
  });

  it("restores a single item and reloads on failure", () => {
    const started = applyNotificationReadEvent(EMPTY_NOTIFICATION_READ_SYNC_STATE, { id: "n2", phase: "start" }, "u1", LISTED);
    const failed = applyNotificationReadEvent(started.state, { id: "n2", phase: "failure" }, "u1", LISTED);
    expect(hidden(failed.state)).toEqual([]);
    expect(pending(failed.state)).toEqual([]);
    expect(failed.effect).toBe("reload");
  });

  // 「全部清除」藏的是开始时列表里的那一批;失败只撤回这一批,之前单独藏起的照旧。
  it("hides the listed batch on a clear-all and restores only that batch on failure", () => {
    const single = applyNotificationReadEvent(EMPTY_NOTIFICATION_READ_SYNC_STATE, { id: "n0", phase: "start" }, "u1", ["n0"]).state;
    // 列表是服务端原样数据,仍含单条忽略在途的 n0。
    const started = applyNotificationReadEvent(single, { all: true, phase: "start", accountKey: "u1" }, "u1", ["n0", ...LISTED]);
    expect(hidden(started.state)).toEqual(["n0", "n1", "n2", "n3"]);
    expect(started.state.batch).toEqual(LISTED);
    expect(pending(started.state)).toEqual(["n0", "n1", "n2", "n3"]);
    const failed = applyNotificationReadEvent(started.state, { all: true, phase: "failure", accountKey: "u1" }, "u1", ["n4"]);
    expect(hidden(failed.state)).toEqual(["n0"]);
    expect(pending(failed.state)).toEqual(["n0"]);
    expect(failed.effect).toBe("reload");
  });

  it("keeps the batch hidden and ends it on a clear-all success", () => {
    const started = applyNotificationReadEvent(EMPTY_NOTIFICATION_READ_SYNC_STATE, { all: true, phase: "start" }, "u1", LISTED).state;
    const settled = applyNotificationReadEvent(started, { all: true, phase: "success" }, "u1", LISTED);
    expect(hidden(settled.state)).toEqual(LISTED);
    expect(settled.state.batch).toEqual([]);
    expect(settled.effect).toBe("invalidate");
    // 已落定的一批不会被之后游离的 failure 撤回。
    expect(hidden(applyNotificationReadEvent(settled.state, { all: true, phase: "failure" }, "u1", LISTED).state)).toEqual(LISTED);
  });

  it("treats an event without a phase as settled", () => {
    expect(applyNotificationReadEvent(EMPTY_NOTIFICATION_READ_SYNC_STATE, { all: true }, "u1", LISTED)).toEqual({ state: EMPTY_NOTIFICATION_READ_SYNC_STATE, effect: "invalidate" });
  });

  it("ignores another account's events", () => {
    expect(applyNotificationReadEvent(EMPTY_NOTIFICATION_READ_SYNC_STATE, { all: true, phase: "start", accountKey: "u2" }, "u1", LISTED)).toEqual({ state: EMPTY_NOTIFICATION_READ_SYNC_STATE, effect: "none" });
  });
});

describe("pruneNotificationReadState", () => {
  it("drops settled hidden ids the reloaded list no longer returns", () => {
    const started = applyNotificationReadEvent(EMPTY_NOTIFICATION_READ_SYNC_STATE, { id: "n1", phase: "start" }, "u1", LISTED).state;
    const settled = applyNotificationReadEvent(started, { id: "n1", phase: "success" }, "u1", LISTED).state;
    expect(hidden(pruneNotificationReadState(settled, ["n2", "n3"]))).toEqual([]);
  });

  it("keeps settled ids still listed (stale cache) and in-flight ids even when unlisted", () => {
    const single = applyNotificationReadEvent(EMPTY_NOTIFICATION_READ_SYNC_STATE, { id: "n1", phase: "start" }, "u1", LISTED).state;
    const all = applyNotificationReadEvent(single, { all: true, phase: "start" }, "u1", LISTED).state;
    const pruned = pruneNotificationReadState(all, []);
    expect(hidden(pruned)).toEqual(LISTED);
    expect(pruned).toBe(all);
  });

  it("returns the same state when nothing is stale", () => {
    const settled = applyNotificationReadEvent(EMPTY_NOTIFICATION_READ_SYNC_STATE, { all: true, phase: "start" }, "u1", LISTED).state;
    const done = applyNotificationReadEvent(settled, { all: true, phase: "success" }, "u1", LISTED).state;
    expect(pruneNotificationReadState(done, LISTED)).toBe(done);
  });
});
