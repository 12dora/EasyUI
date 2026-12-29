// @vitest-environment happy-dom
/**
 * 用户风险:冷启动不可达整页停着不动(没导航、没切标签页就永远不重试);重试途中的 401 / 失效事件不按
 * 挂载参数优先接手、或接手刚续上的令牌又被踢掉;保留提示与整页互相打架;重试与例行复查赛跑时旧结果盖掉新身份;
 * 强制改密与服务端种子这两种「已有身份」被误当成冷启动。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider } from "../../router";
import { toastBus } from "../../toast";
import { mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { EnterpriseShellUnavailable } from "../shell-unavailable";
import { createEnterpriseShellSession, type EnterpriseShellSession } from "./create-shell-session";
import type { EnterpriseShellSessionAdapter, EnterpriseShellSessionIdentity, EnterpriseShellSessionOptions, EnterpriseShellSessionSettled } from "./types";
import { SHELL_UNREACHABLE_TOAST_ID } from "./use-load-failure";
import type { EnterpriseShellIdentityParams, EnterpriseShellIdentityState } from "./use-shell-identity";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
}

type Load = EnterpriseShellSessionAdapter<TestIdentity>["loadIdentity"];
type Loaded = Awaited<ReturnType<Load>>;
type Params = Partial<EnterpriseShellIdentityParams<unknown, TestIdentity>>;
type State = { current: EnterpriseShellIdentityState<TestIdentity> | null };
type Session = EnterpriseShellSession<TestIdentity, unknown>;

const LABELS = {} as EnterpriseIdentityLabels;
const SETTLED: EnterpriseShellSessionSettled = { permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact" };
const IDENTITY: TestIdentity = { accountId: "acc-1", name: "王小明", mustChangePassword: false, ...SETTLED };
const AUTH_EVENT = "test:auth-invalidated";

let view: MountedView | null = null;
let counter = 0;

function offline(): never {
  throw Object.assign(new TypeError("Failed to fetch"), { status: 0 });
}

function unauthorized(): never {
  throw Object.assign(new Error("401"), { status: 401 });
}

function loaded(overrides: Partial<TestIdentity> = {}): Loaded {
  return { identity: { ...IDENTITY, ...overrides }, session: Promise.resolve(SETTLED) };
}

/** 每次调用挂起一个加载,由测试按顺序决定结果。 */
function queuedLoad() {
  const pending: { resolve: (value: Loaded) => void; reject: (cause: unknown) => void }[] = [];
  const load = () => new Promise<Loaded>((resolve, reject) => { pending.push({ resolve, reject }); });
  return { load, pending };
}

/** 假计时器下推进时间(同时冲掉微任务);真计时器下照常等一会儿。 */
async function wait(ms = 10): Promise<void> {
  if (!vi.isFakeTimers()) { await settle(ms); return; }
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

function setup(load: Load, options: Partial<EnterpriseShellSessionOptions> = {}) {
  counter += 1;
  const endLocalSession = vi.fn();
  const onEject = vi.fn();
  const session = createEnterpriseShellSession<TestIdentity>({
    loadIdentity: load,
    endLocalSession,
    parseSnapshot: (raw) => (raw && typeof raw === "object" ? (raw as TestIdentity) : null),
  }, {
    storageKey: `test.shell.unavailable-races.${counter}`,
    authInvalidatedEvent: AUTH_EVENT,
    idleTimeoutMs: 1,
    onEject,
    onAccountSwitch: () => undefined,
    onSessionCleared: () => undefined,
    ...options,
  });
  return { session, endLocalSession, onEject };
}

interface ShellProps {
  session: Session;
  locale: string;
  state: State;
  params: Params;
}

function Shell({ session, locale, state, params }: ShellProps) {
  state.current = session.useShellIdentity({ locale, pathname: `/${locale}/app`, fallbackName: "App", identityLabels: LABELS, ...params });
  const { identity, unavailable } = state.current;
  if (identity) return <span data-test-id="name">{identity.name}</span>;
  if (unavailable) return <EnterpriseShellUnavailable locale={locale} onRetry={unavailable.retry} />;
  return <span data-test-id="skeleton" />;
}

async function renderShell(session: Session, params: Params = {}, locale = "zh-CN") {
  const navigate = vi.fn();
  const state: State = { current: null };
  const tree = (next: string) => <EasyRouterProvider router={{ navigate }}><Shell session={session} locale={next} state={state} params={params} /></EasyRouterProvider>;
  view = await mount(tree(locale));
  await wait();
  const switchLocale = async (next: string) => {
    await view?.rerender(tree(next));
    await wait();
  };
  return { navigate, state, switchLocale };
}

function retry(state: State): { done: () => boolean } {
  let finished = false;
  void state.current?.unavailable?.retry().then(() => { finished = true; });
  return { done: () => finished };
}

beforeEach(() => {
  Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: undefined });
});

afterEach(async () => {
  vi.useRealTimers();
  await view?.unmount();
  view = null;
  window.sessionStorage.clear();
  toastBus.clear();
  vi.restoreAllMocks();
});

describe("整页在场时自动重试(缺省 recheckIntervalMs)", () => {
  it("5s → 10s 退避重试;online 立即重试;成功后不再重试", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const load = vi.fn<Load>(async () => offline());
    const { session } = setup(load);
    const { state } = await renderShell(session);
    expect(state.current?.unavailable).not.toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
    await wait(4_980);
    expect(load).toHaveBeenCalledTimes(1);
    await wait(20);
    expect(load).toHaveBeenCalledTimes(2);
    await wait(9_980);
    expect(load).toHaveBeenCalledTimes(2);
    await wait(20);
    expect(load).toHaveBeenCalledTimes(3);
    await act(async () => { window.dispatchEvent(new Event("online")); });
    await wait();
    expect(load).toHaveBeenCalledTimes(4);
    load.mockImplementation(async () => loaded());
    await wait(40_000);
    expect(load).toHaveBeenCalledTimes(5);
    expect(state.current?.identity?.name).toBe("王小明");
    expect(state.current?.unavailable).toBeNull();
    await wait(180_000);
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(load).toHaveBeenCalledTimes(5);
  });

  it("换到有快照的语言或卸载即停", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const load = vi.fn<Load>(async () => offline());
    const { session } = setup(load);
    session.store.write("en", { ...IDENTITY, name: "snapshot" });
    const { state, switchLocale } = await renderShell(session, {}, "zh-CN");
    expect(state.current?.unavailable).not.toBeNull();
    const calls = load.mock.calls.length;
    await switchLocale("en");
    expect(state.current?.identity?.name).toBe("snapshot");
    await wait(120_000);
    expect(load).toHaveBeenCalledTimes(calls);
  });
});

describe("重试途中的凭据失效", () => {
  it("失效事件:挂载参数的 onAuthFailure(不接手)优先于会话选项,以 auth 踢出一次;在途重试的迟到答复丢弃", async () => {
    const queue = queuedLoad();
    const load = vi.fn<Load>(async () => offline());
    const sessionHook = vi.fn(async () => true);
    const mountHook = vi.fn(async () => false);
    const { session, endLocalSession, onEject } = setup(load, { onAuthFailure: sessionHook });
    const { state, navigate } = await renderShell(session, { onAuthFailure: mountHook });
    load.mockImplementation(queue.load);
    await act(async () => { retry(state); });
    await act(async () => { window.dispatchEvent(new Event(AUTH_EVENT)); });
    await wait();
    await act(async () => { queue.pending[0]?.resolve(loaded({ name: "迟到" })); });
    await wait();
    expect(mountHook).toHaveBeenCalledTimes(1);
    expect(sessionHook).not.toHaveBeenCalled();
    expect(onEject).toHaveBeenCalledTimes(1);
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
    expect(endLocalSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(state.current?.identity).toBeNull();
    expect(state.current?.unavailable).toBeNull();
  });

  it("重试答复 401:挂载参数的 onAuthFailure 接手(会话选项不问),随后复查成功即放行", async () => {
    const load = vi.fn<Load>(async () => offline());
    const sessionHook = vi.fn(async () => false);
    const mountHook = vi.fn(async () => true);
    const { session, endLocalSession, onEject } = setup(load, { onAuthFailure: sessionHook });
    const { state, navigate } = await renderShell(session, { onAuthFailure: mountHook });
    load.mockImplementationOnce(async () => unauthorized()).mockImplementation(async () => loaded({ name: "续期" }));
    await act(async () => { retry(state); });
    await wait();
    expect(mountHook).toHaveBeenCalledTimes(1);
    expect(sessionHook).not.toHaveBeenCalled();
    expect(state.current?.identity?.name).toBe("续期");
    expect(onEject).not.toHaveBeenCalled();
    expect(endLocalSession).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("接手后的复查连不上 → 整页 → 重试遇 401:再问一次 onAuthFailure,不把刚续上的令牌踢掉", async () => {
    const load = vi.fn<Load>(async () => loaded({ name: "续期" }));
    load.mockImplementationOnce(async () => unauthorized())
      .mockImplementationOnce(async () => offline())
      .mockImplementationOnce(async () => unauthorized());
    const onAuthFailure = vi.fn(async () => true);
    const { session, endLocalSession, onEject } = setup(load, { onAuthFailure });
    const { state, navigate } = await renderShell(session);
    await wait();
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
    expect(state.current?.unavailable).not.toBeNull();
    await act(async () => { retry(state); });
    await wait();
    await wait();
    expect(onAuthFailure).toHaveBeenCalledTimes(2);
    expect(state.current?.identity?.name).toBe("续期");
    expect(onEject).not.toHaveBeenCalled();
    expect(endLocalSession).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe("保留提示与整页 / 赛跑", () => {
  it("保留身份 → 换到没有快照的语言仍不可达:收起保留提示、出整页;恢复后 onTransportRecovered 一次", async () => {
    const load = vi.fn<Load>(async () => offline());
    const onTransportRecovered = vi.fn();
    const { session } = setup(load, { onTransportRecovered });
    session.store.write("zh-CN", IDENTITY);
    const { state, switchLocale } = await renderShell(session);
    const noticeIds = () => [...toastBus.getSnapshot(), ...toastBus.getQueueSnapshot()].map((entry) => entry.id);
    expect(noticeIds()).toContain(SHELL_UNREACHABLE_TOAST_ID);
    await switchLocale("en");
    expect(state.current?.unavailable).not.toBeNull();
    expect(noticeIds()).not.toContain(SHELL_UNREACHABLE_TOAST_ID);
    load.mockImplementation(async () => loaded({ name: "live" }));
    await act(async () => { retry(state); });
    await wait();
    expect(state.current?.identity?.name).toBe("live");
    expect(onTransportRecovered).toHaveBeenCalledTimes(1);
  });

  it("重试与回到窗口的复查赛跑:后发的复查先成功,先发的重试迟到失败不盖掉身份,retry 照常 resolve", async () => {
    const queue = queuedLoad();
    const load = vi.fn<Load>(async () => offline());
    const { session } = setup(load, { recheckIntervalMs: 0 });
    const { state } = await renderShell(session);
    load.mockImplementation(queue.load);
    let pending: { done: () => boolean } = { done: () => false };
    await act(async () => { pending = retry(state); });
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(queue.pending).toHaveLength(2);
    await act(async () => { queue.pending[1]?.resolve(loaded()); });
    await wait();
    expect(state.current?.identity?.name).toBe("王小明");
    await act(async () => { queue.pending[0]?.reject(new TypeError("Failed to fetch")); });
    await wait();
    expect(state.current?.identity?.name).toBe("王小明");
    expect(state.current?.unavailable).toBeNull();
    expect(pending.done()).toBe(true);
  });
});

describe("已有身份不算冷启动", () => {
  it("强制改密身份:复查连不上走保留路径(不出整页、不踢);重载后没有快照则出整页而不是登出", async () => {
    const load = vi.fn<Load>(async () => loaded({ mustChangePassword: true }));
    const storageKey = `test.shell.unavailable-races.forced.${counter}`;
    const first = setup(load, { storageKey, recheckIntervalMs: 0 });
    const { state, navigate } = await renderShell(first.session);
    expect(state.current?.identity).toBeNull();
    expect(navigate).toHaveBeenLastCalledWith("/zh-CN/app/settings/security/password", { replace: true });
    load.mockImplementation(async () => offline());
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await wait();
    expect(state.current?.unavailable).toBeNull();
    expect(first.onEject).not.toHaveBeenCalled();
    expect(first.endLocalSession).not.toHaveBeenCalled();
    await view?.unmount();
    view = null;
    const reloaded = setup(load, { storageKey });
    const again = await renderShell(reloaded.session);
    expect(again.state.current?.unavailable).not.toBeNull();
    expect(reloaded.onEject).not.toHaveBeenCalled();
    expect(again.navigate).not.toHaveBeenCalled();
  });

  it("服务端种子已过有效期、重取连不上:按保留身份处理(画种子 + 保留提示),不出整页", async () => {
    const { session, onEject } = setup(vi.fn<Load>(async () => offline()), { revalidateAfterMs: 60_000 });
    const { state, navigate } = await renderShell(session, { initialIdentity: { identity: { ...IDENTITY, name: "服务端" }, validatedAt: Date.now() - 600_000 } });
    expect(state.current?.identity?.name).toBe("服务端");
    expect(state.current?.unavailable).toBeNull();
    expect(toastBus.getSnapshot().map((entry) => entry.id)).toContain(SHELL_UNREACHABLE_TOAST_ID);
    expect(navigate).not.toHaveBeenCalled();
    expect(onEject).not.toHaveBeenCalled();
  });
});
