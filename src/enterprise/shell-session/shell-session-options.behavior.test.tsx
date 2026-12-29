// @vitest-environment happy-dom
/**
 * 用户风险:服务端已确认身份却仍闪骨架 / 再打一次 `/auth/me`;静默 IdP 复查还没回答就被踢回登录页;
 * 认证服务短暂不可达把正在干活的人踢出去;换人后按账号分区的缓存没清。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider } from "../../router";
import { toast, toastBus } from "../../toast";
import { mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { createEnterpriseShellSession, type EnterpriseShellSession } from "./create-shell-session";
import type { EnterpriseShellSessionAdapter, EnterpriseShellSessionIdentity, EnterpriseShellSessionOptions, EnterpriseShellSessionSettled } from "./types";
import type { EnterpriseShellIdentityParams, EnterpriseShellIdentityState } from "./use-shell-identity";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
}

const LABELS = {} as EnterpriseIdentityLabels;
const SETTLED: EnterpriseShellSessionSettled = { permissionRequestUrl: "https://example.com/apply", tableDensity: "comfortable", rowSpacing: "compact" };

function identity(overrides: Partial<TestIdentity> = {}): TestIdentity {
  return { accountId: "acc-1", name: "王小明", mustChangePassword: false, permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact", ...overrides };
}

let view: MountedView | null = null;
let counter = 0;

type Load = EnterpriseShellSessionAdapter<TestIdentity>["loadIdentity"];

function setup(load: Load, options: Partial<EnterpriseShellSessionOptions> = {}, extra: Partial<EnterpriseShellSessionAdapter<TestIdentity>> = {}) {
  counter += 1;
  const endLocalSession = vi.fn();
  const session = createEnterpriseShellSession<TestIdentity>({
    loadIdentity: load,
    endLocalSession,
    parseSnapshot: (raw) => (raw && typeof raw === "object" ? (raw as TestIdentity) : null),
    ...extra,
  }, {
    storageKey: `test.shell.options.${counter}`,
    authInvalidatedEvent: "test:auth-invalidated",
    idleTimeoutMs: 1,
    onAccountSwitch: () => undefined,
    onSessionCleared: () => undefined,
    ...options,
  });
  return { session, endLocalSession };
}

function settledLoad(value: TestIdentity) {
  return vi.fn<Load>(async () => ({ identity: value, session: Promise.resolve(SETTLED) }));
}

async function renderIdentity(session: EnterpriseShellSession<TestIdentity, unknown>, extra: Partial<EnterpriseShellIdentityParams<unknown, TestIdentity>> = {}) {
  const navigate = vi.fn();
  const state: { current: EnterpriseShellIdentityState<TestIdentity> | null } = { current: null };
  const painted: string[] = [];
  function Probe() {
    state.current = session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: LABELS, ...extra });
    painted.push(state.current.identity?.name ?? "skeleton");
    return null;
  }
  view = await mount(<EasyRouterProvider router={{ navigate }}><Probe /></EasyRouterProvider>);
  await settle();
  return { navigate, state, painted };
}

beforeEach(() => {
  Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: undefined });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  window.sessionStorage.clear();
  toastBus.clear();
  vi.restoreAllMocks();
});

describe("initialIdentity + revalidateAfterMs", () => {
  it("有效期内:首帧即画服务端身份,不打 /auth/me,只补 /auth/session", async () => {
    const load = settledLoad(identity({ name: "实时" }));
    const loadSession = vi.fn(async () => SETTLED);
    const { session } = setup(load, { revalidateAfterMs: 60_000 }, { loadSession });
    const { state, painted } = await renderIdentity(session, { initialIdentity: { identity: identity({ name: "服务端" }), validatedAt: Date.now() } });
    expect(painted[0]).toBe("服务端");
    expect(load).not.toHaveBeenCalled();
    expect(loadSession).toHaveBeenCalledTimes(1);
    expect(state.current?.permissionUrlPending).toBe(false);
    expect(state.current?.identity).toMatchObject({ name: "服务端", permissionRequestUrl: "https://example.com/apply" });
    expect(session.store.read("zh-CN")?.name).toBe("服务端");
  });

  it("过期或时间戳在未来:立即重取", async () => {
    const load = settledLoad(identity({ name: "实时" }));
    const { session } = setup(load, { revalidateAfterMs: 60_000 });
    const { state } = await renderIdentity(session, { initialIdentity: { identity: identity({ name: "服务端" }), validatedAt: Date.now() + 10_000 } });
    expect(load).toHaveBeenCalledTimes(1);
    expect(state.current?.identity?.name).toBe("实时");
  });

  it("有效期内回到窗口不复查,过期后回到窗口才复查", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const load = settledLoad(identity());
      const { session } = setup(load, { revalidateAfterMs: 60_000 }, { loadSession: async () => SETTLED });
      await renderIdentity(session, { initialIdentity: { identity: identity(), validatedAt: Date.now() } });
      await act(async () => { window.dispatchEvent(new Event("focus")); });
      expect(load).not.toHaveBeenCalled();
      vi.setSystemTime(Date.now() + 60_001);
      await act(async () => { window.dispatchEvent(new Event("focus")); });
      await settle();
      expect(load).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("onAuthFailure / keepIdentityOnTransportError", () => {
  it("401:onAuthFailure 接手(返回 true)则不踢;不接手则带原因踢出", async () => {
    const unauthorized = vi.fn<Load>(async () => { throw Object.assign(new Error("401"), { status: 401 }); });
    const onEject = vi.fn();
    // 宿主接手(如静默复查续上了令牌):随后的复查成功,冷启动也画出身份。
    const renewed = vi.fn<Load>(async () => ({ identity: identity({ name: "续期" }), session: Promise.resolve(SETTLED) }));
    renewed.mockImplementationOnce(async () => { throw Object.assign(new Error("401"), { status: 401 }); });
    const handled = setup(renewed, { onAuthFailure: async () => true, onEject });
    const first = await renderIdentity(handled.session);
    expect(first.navigate).not.toHaveBeenCalled();
    expect(handled.endLocalSession).not.toHaveBeenCalled();
    expect(renewed).toHaveBeenCalledTimes(2);
    expect(first.state.current?.identity?.name).toBe("续期");
    expect(handled.session.store.reportAccountId("zh-CN")).toBe("acc-1");
    await view?.unmount();
    view = null;
    const declined = setup(unauthorized, { onAuthFailure: async () => false, onEject });
    const second = await renderIdentity(declined.session);
    expect(second.navigate).toHaveBeenCalledTimes(1);
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
  });

  it("平台失效事件同样先问 onAuthFailure;在途期间的再次失效并入同一次", async () => {
    let finish: (value: boolean) => void = () => undefined;
    const onAuthFailure = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
    const { session } = setup(settledLoad(identity()), { onAuthFailure });
    const { navigate } = await renderIdentity(session);
    await act(async () => {
      window.dispatchEvent(new Event("test:auth-invalidated"));
      window.dispatchEvent(new Event("test:auth-invalidated"));
    });
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
    expect(onAuthFailure.mock.calls[0]?.[0]).toMatchObject({ accountId: "acc-1" });
    await act(async () => { finish(false); });
    await settle();
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it("认证服务不可达且已有身份:保留并提示,恢复后通知宿主;没有身份时也不踢出", async () => {
    const offline = vi.fn<Load>(async () => { throw new Error("network"); });
    const onTransportError = vi.fn();
    const onTransportRecovered = vi.fn();
    const { session } = setup(offline, { keepIdentityOnTransportError: true, onTransportError, onTransportRecovered, recheckIntervalMs: 0 });
    session.store.write("zh-CN", identity({ name: "快照" }));
    const { state, navigate } = await renderIdentity(session);
    expect(state.current?.identity?.name).toBe("快照");
    expect(navigate).not.toHaveBeenCalled();
    expect(onTransportError).toHaveBeenCalledWith(expect.objectContaining({ kept: true }));
    offline.mockImplementation(async () => ({ identity: identity({ name: "实时" }), session: Promise.resolve(SETTLED) }));
    await act(async () => { void state.current?.refreshIdentity(); });
    await settle();
    expect(onTransportRecovered).toHaveBeenCalledTimes(1);
    await view?.unmount();
    view = null;
    const cold = setup(vi.fn<Load>(async () => { throw new Error("network"); }), { keepIdentityOnTransportError: true, onTransportError });
    const second = await renderIdentity(cold.session);
    expect(second.navigate).not.toHaveBeenCalled();
    expect(cold.endLocalSession).not.toHaveBeenCalled();
    expect(second.state.current?.unavailable).not.toBeNull();
    expect(onTransportError).toHaveBeenLastCalledWith(expect.objectContaining({ kept: false }));
  });
});

describe("连不上服务器的缺省提示(keepIdentityOnTransportError 缺省开)", () => {
  it("缺省保留身份,按界面语言提示一次;恢复后自动收起", async () => {
    const warning = vi.spyOn(toast, "warning");
    const offline = vi.fn<Load>(async () => { throw new Error("network"); });
    const { session } = setup(offline, { recheckIntervalMs: 0 });
    session.store.write("en", identity({ name: "snapshot" }));
    const { state, navigate } = await renderIdentity(session, { locale: "en", pathname: "/en/app" });
    expect(state.current?.identity?.name).toBe("snapshot");
    expect(navigate).not.toHaveBeenCalled();
    await act(async () => { void state.current?.refreshIdentity(); });
    await settle();
    expect(warning).toHaveBeenCalledTimes(1);
    expect(toastBus.getSnapshot().map((entry) => entry.message)).toEqual(["Cannot reach the server. This page is kept and will resume when the connection is back."]);
    offline.mockImplementation(async () => ({ identity: identity({ name: "live" }), session: Promise.resolve(SETTLED) }));
    await act(async () => { void state.current?.refreshIdentity(); });
    await settle();
    expect(state.current?.identity?.name).toBe("live");
    expect(toastBus.getSnapshot()).toEqual([]);
  });

  it("文案可覆盖(挂载参数优先于会话选项);给空串不提示;显式 false 恢复旧行为", async () => {
    const offline = vi.fn<Load>(async () => { throw new Error("network"); });
    const { session } = setup(offline, { labels: { serverUnreachable: "选项文案" } });
    session.store.write("zh-CN", identity());
    await renderIdentity(session, { labels: { serverUnreachable: "挂载文案" } });
    expect(toastBus.getSnapshot().map((entry) => entry.message)).toEqual(["挂载文案"]);
    await view?.unmount();
    view = null;
    expect(toastBus.getSnapshot()).toEqual([]);
    const silent = setup(vi.fn<Load>(async () => { throw new Error("network"); }), { labels: { serverUnreachable: "" } });
    silent.session.store.write("zh-CN", identity());
    const kept = await renderIdentity(silent.session);
    expect(kept.navigate).not.toHaveBeenCalled();
    expect(toastBus.getSnapshot()).toEqual([]);
    await view?.unmount();
    view = null;
    const legacy = setup(vi.fn<Load>(async () => { throw new Error("network"); }), { keepIdentityOnTransportError: false });
    legacy.session.store.write("zh-CN", identity());
    const ejected = await renderIdentity(legacy.session);
    expect(ejected.navigate).toHaveBeenCalledTimes(1);
  });
});

describe("registerReset", () => {
  it("换账号与被踢出时都调用登记的重置", async () => {
    const load = settledLoad(identity({ accountId: "acc-2" }));
    const { session } = setup(load);
    const reasons: string[] = [];
    const unregister = session.registerReset((reason) => reasons.push(reason));
    session.store.write("zh-CN", identity());
    await renderIdentity(session);
    expect(reasons).toEqual(["account-switch"]);
    await act(async () => { window.dispatchEvent(new Event("test:auth-invalidated")); });
    expect(reasons).toEqual(["account-switch", "session-cleared"]);
    unregister();
  });
});

describe("useShellNotifications 分页 + 已读事件", () => {
  it("冷启动只取角标;通知页标已读时顶栏角标同步减少", async () => {
    const loadPage = vi.fn(async () => ({ items: [{ id: "n1", title: "审批" }, { id: "n2", title: "提醒" }], unreadCount: 7, nextCursor: "next" }));
    const markRead = vi.fn(async () => undefined);
    const unreadCount = vi.fn(async () => 6).mockResolvedValueOnce(7);
    const { session } = setup(settledLoad(identity()), {}, {
      notifications: { load: async () => [], loadPage, unreadCount, markRead, dismiss: async () => undefined, dismissAll: async () => undefined },
    });
    const state: { current: ReturnType<typeof session.useShellNotifications> } = { current: undefined };
    function Probe() {
      state.current = session.useShellNotifications(true, "/zh-CN/app/notifications", "acc-1");
      return null;
    }
    view = await mount(<Probe />);
    await settle();
    expect(loadPage).not.toHaveBeenCalled();
    expect(state.current?.unreadCount).toBe(7);
    await act(async () => { state.current?.onOpen?.(); });
    await settle();
    expect(state.current?.items).toHaveLength(2);
    expect(state.current?.loadMore.hasMore).toBe(true);
    await act(async () => { void session.markNotificationRead("n1", "acc-1"); });
    await settle();
    expect(markRead).toHaveBeenCalledWith("n1");
    expect(state.current?.items.map((entry) => entry.id)).toEqual(["n2"]);
    expect(state.current?.unreadCount).toBe(6);
    await act(async () => { session.publishNotificationRead({ id: "n2", accountKey: "someone-else" }); });
    expect(state.current?.items).toHaveLength(1);
  });
});

describe("markAllNotificationsRead", () => {
  it("通知页的全部已读与铃铛同效:清空列表、角标归零、调 dismissAll;失败撤回并 reject", async () => {
    const loadPage = vi.fn(async () => ({ items: [{ id: "n1", title: "审批" }, { id: "n2", title: "提醒" }], unreadCount: 7, nextCursor: "next" }));
    const dismissAll = vi.fn(async () => undefined);
    const { session } = setup(settledLoad(identity()), {}, {
      notifications: { load: async () => [], loadPage, unreadCount: async () => 0, dismiss: async () => undefined, dismissAll },
    });
    const state: { current: ReturnType<typeof session.useShellNotifications> } = { current: undefined };
    function Probe() {
      state.current = session.useShellNotifications(true, "/zh-CN/app/notifications", "acc-1");
      return null;
    }
    view = await mount(<Probe />);
    await settle();
    await act(async () => { state.current?.onOpen?.(); });
    await settle();
    expect(state.current?.items).toHaveLength(2);
    dismissAll.mockRejectedValueOnce(new Error("offline"));
    let failed: unknown = null;
    await act(async () => { await session.markAllNotificationsRead("acc-1").catch((cause: unknown) => { failed = cause; }); });
    await settle();
    expect(failed).toBeInstanceOf(Error);
    expect(state.current?.items.map((entry) => entry.id)).toEqual(["n1", "n2"]);
    await act(async () => { await session.markAllNotificationsRead("acc-1"); });
    await settle();
    expect(dismissAll).toHaveBeenCalledTimes(2);
    expect(state.current?.items).toEqual([]);
    expect(state.current?.unreadCount).toBe(0);
    expect(state.current?.loadMore.hasMore).toBe(false);
  });
});

describe("markAllNotificationsRead 并发 / 无 adapter", () => {
  it("同一账号在途时再调返回同一次,只调一次 dismissAll;没有通知 adapter 时直接 resolve", async () => {
    let finish: () => void = () => undefined;
    const dismissAll = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const { session } = setup(settledLoad(identity()), {}, {
      notifications: { load: async () => [], dismiss: async () => undefined, dismissAll },
    });
    const first = session.markAllNotificationsRead("acc-1");
    const second = session.markAllNotificationsRead("acc-1");
    expect(second).toBe(first);
    finish();
    await first;
    expect(dismissAll).toHaveBeenCalledTimes(1);
    const third = session.markAllNotificationsRead("acc-1");
    expect(third).not.toBe(first);
    finish();
    await third;
    expect(dismissAll).toHaveBeenCalledTimes(2);
    const bare = setup(settledLoad(identity()));
    await expect(bare.session.markAllNotificationsRead("acc-1")).resolves.toBeUndefined();
  });
});

describe("不可达提示随界面语言换文案", () => {
  it("保留期间换语言:同 id 换成新文案;用户关掉后换语言不再补出", async () => {
    const offline = vi.fn<Load>(async () => { throw new Error("network"); });
    const { session } = setup(offline);
    session.store.write("zh-CN", identity());
    const navigate = vi.fn();
    let notice = "中文提示";
    function Probe() {
      session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: LABELS, labels: { serverUnreachable: notice } });
      return null;
    }
    const tree = () => <EasyRouterProvider router={{ navigate }}><Probe /></EasyRouterProvider>;
    view = await mount(tree());
    await settle();
    expect(toastBus.getSnapshot().map((entry) => entry.message)).toEqual(["中文提示"]);
    notice = "English notice";
    await view?.rerender(tree());
    expect(toastBus.getSnapshot().map((entry) => entry.message)).toEqual(["English notice"]);
    toast.dismiss("shell-session-unreachable");
    notice = "第三版";
    await view?.rerender(tree());
    expect(toastBus.getSnapshot()).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe("失败钩子逐次覆盖(useShellIdentity 参数优先于会话选项)", () => {
  it("挂载参数的 onAuthFailure 接手则不踢,换了函数不必重挂;onTransportError / onTransportRecovered 同理", async () => {
    const created = { onAuthFailure: vi.fn(async () => false), onTransportError: vi.fn(), onTransportRecovered: vi.fn() };
    const load = settledLoad(identity());
    const { session, endLocalSession } = setup(load, { ...created, recheckIntervalMs: 0 });
    const navigate = vi.fn();
    const firstHook = vi.fn(async () => true);
    const secondHook = vi.fn(async () => false);
    const transport = { onTransportError: vi.fn(), onTransportRecovered: vi.fn() };
    let onAuthFailure = firstHook;
    function Probe() {
      session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: LABELS, onAuthFailure, ...transport });
      return null;
    }
    const tree = () => <EasyRouterProvider router={{ navigate }}><Probe /></EasyRouterProvider>;
    view = await mount(tree());
    await settle();
    // 不可达:参数里的回调拿到 kept,会话选项的不再调用;恢复同理。
    load.mockImplementationOnce(async () => { throw new Error("network"); });
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await settle();
    expect(transport.onTransportError).toHaveBeenCalledWith(expect.objectContaining({ kept: true }));
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await settle();
    expect(transport.onTransportRecovered).toHaveBeenCalledTimes(1);
    expect(created.onTransportError).not.toHaveBeenCalled();
    expect(created.onTransportRecovered).not.toHaveBeenCalled();
    // 凭据失效:参数里的接手返回 true,会话选项的 false 不生效。
    await act(async () => { window.dispatchEvent(new Event("test:auth-invalidated")); });
    await settle();
    expect(firstHook).toHaveBeenCalledWith(expect.objectContaining({ accountId: "acc-1" }));
    expect(navigate).not.toHaveBeenCalled();
    // 换成另一个函数(不重挂):下一次失效现读新函数,不接手则踢出。
    onAuthFailure = secondHook;
    await view?.rerender(tree());
    await act(async () => { window.dispatchEvent(new Event("test:auth-invalidated")); });
    await settle();
    expect(secondHook).toHaveBeenCalledTimes(1);
    expect(created.onAuthFailure).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(endLocalSession).toHaveBeenCalledTimes(1);
  });
});
