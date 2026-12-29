// @vitest-environment happy-dom
/**
 * 用户风险(按账号的会话状态):原地换账号后零授权引导页不等新账号的申请地址就判「无地址」;
 * 服务端种子与本标签页旧快照不是同一人时,首帧之后被当成「换账号」把这个人自己的缓存清掉、第一批请求作废;
 * 按账号分区的缓存绑定晚于子组件的第一批请求。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider } from "../../router";
import { toastBus } from "../../toast";
import { mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { createEnterpriseShellSession, type EnterpriseShellSession } from "./create-shell-session";
import type { EnterpriseShellIdentityLoad, EnterpriseShellSessionAdapter, EnterpriseShellSessionIdentity, EnterpriseShellSessionSettled } from "./types";
import type { EnterpriseShellIdentityParams, EnterpriseShellIdentityState } from "./use-shell-identity";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
}

type Load = EnterpriseShellSessionAdapter<TestIdentity>["loadIdentity"];

const LABELS = {} as EnterpriseIdentityLabels;
const SETTLED: EnterpriseShellSessionSettled = { permissionRequestUrl: "https://example.com/apply", tableDensity: "comfortable", rowSpacing: "compact" };

function identity(overrides: Partial<TestIdentity> = {}): TestIdentity {
  return { accountId: "acc-1", name: "王小明", mustChangePassword: false, permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact", ...overrides };
}

let view: MountedView | null = null;
let counter = 0;

function setup(load: Load, extra: Partial<EnterpriseShellSessionAdapter<TestIdentity>> = {}) {
  counter += 1;
  const storageKey = `test.shell.account.${counter}`;
  const onAccountSwitch = vi.fn();
  const onSessionCleared = vi.fn();
  const session = createEnterpriseShellSession<TestIdentity>({
    loadIdentity: load,
    endLocalSession: () => undefined,
    parseSnapshot: (raw) => (raw && typeof raw === "object" ? (raw as TestIdentity) : null),
    ...extra,
  }, {
    storageKey,
    authInvalidatedEvent: "test:auth-invalidated",
    idleTimeoutMs: 1,
    revalidateAfterMs: 60_000,
    onAccountSwitch,
    onSessionCleared,
  });
  return { session, storageKey, onAccountSwitch, onSessionCleared };
}

/** 本标签页上一位留下的快照(上一次页面加载写的,本页还没碰过存储)。 */
function persistSnapshot(storageKey: string, value: TestIdentity) {
  window.sessionStorage.setItem(storageKey, JSON.stringify({ v: 1, locale: "zh-CN", identity: value }));
}

function settledLoad(value: TestIdentity) {
  return vi.fn<Load>(async () => ({ identity: value, session: Promise.resolve(SETTLED) }));
}

/** `/auth/me` 立即答复、`/auth/session` 由测试手动落定。 */
function deferredSession(value: TestIdentity) {
  let resolve: (settled: EnterpriseShellSessionSettled) => void = () => undefined;
  const session = new Promise<EnterpriseShellSessionSettled>((done) => { resolve = done; });
  const load = async (): Promise<EnterpriseShellIdentityLoad<TestIdentity>> => ({ identity: value, session });
  return { load, resolve: (settled: EnterpriseShellSessionSettled = SETTLED) => act(async () => { resolve(settled); }) };
}

async function renderIdentity(session: EnterpriseShellSession<TestIdentity, unknown>, extra: Partial<EnterpriseShellIdentityParams<unknown, TestIdentity>> = {}, log: string[] = []) {
  const state: { current: EnterpriseShellIdentityState<TestIdentity> | null } = { current: null };
  const pendings: boolean[] = [];
  function Child({ name }: { name: string }) {
    log.push(`child:${name}`);
    return null;
  }
  function Probe() {
    state.current = session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: LABELS, ...extra });
    pendings.push(state.current.permissionUrlPending);
    const name = state.current.identity?.name ?? null;
    log.push(`paint:${name ?? "skeleton"}`);
    return name ? <Child name={name} /> : null;
  }
  view = await mount(<EasyRouterProvider router={{ navigate: vi.fn() }}><Probe /></EasyRouterProvider>);
  await settle();
  return { state, pendings };
}

async function refresh(state: { current: EnterpriseShellIdentityState<TestIdentity> | null }) {
  await act(async () => { void state.current?.refreshIdentity(); });
  await settle();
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

describe("permissionUrlPending 按账号", () => {
  it("原地换账号:回到等待态,直到新账号的 /auth/session 落定", async () => {
    const load = settledLoad(identity());
    const { session } = setup(load);
    const { state } = await renderIdentity(session);
    expect(state.current?.permissionUrlPending).toBe(false);
    const next = deferredSession(identity({ accountId: "acc-2", name: "张三" }));
    load.mockImplementation(next.load);
    await refresh(state);
    expect(state.current?.identity?.name).toBe("张三");
    expect(state.current?.permissionUrlPending).toBe(true);
    await next.resolve();
    expect(state.current?.permissionUrlPending).toBe(false);
    expect(state.current?.identity?.permissionRequestUrl).toBe("https://example.com/apply");
  });

  it("同一账号复查:/auth/session 在途时也不回到等待态", async () => {
    const load = settledLoad(identity());
    const { session } = setup(load);
    const { state, pendings } = await renderIdentity(session);
    const firstSettled = pendings.indexOf(false);
    const next = deferredSession(identity({ name: "改名" }));
    load.mockImplementation(next.load);
    await refresh(state);
    expect(state.current?.identity?.name).toBe("改名");
    await next.resolve();
    expect(pendings.slice(firstSettled)).not.toContain(true);
  });

  it("换到的新账号随后 /auth/me 失败(保留身份):不再等待", async () => {
    const load = settledLoad(identity());
    const { session } = setup(load);
    const { state } = await renderIdentity(session);
    load.mockImplementation(deferredSession(identity({ accountId: "acc-2", name: "张三" })).load);
    await refresh(state);
    expect(state.current?.permissionUrlPending).toBe(true);
    load.mockImplementation(async () => { throw new Error("network"); });
    await refresh(state);
    expect(state.current?.identity?.name).toBe("张三");
    expect(state.current?.permissionUrlPending).toBe(false);
  });

  it("会话清空后同一账号重新登录:重新等待", async () => {
    const load = settledLoad(identity());
    const { session } = setup(load);
    const { state } = await renderIdentity(session);
    expect(state.current?.permissionUrlPending).toBe(false);
    await act(async () => { session.store.clear(); });
    const next = deferredSession(identity());
    load.mockImplementation(next.load);
    await refresh(state);
    expect(state.current?.identity?.accountId).toBe("acc-1");
    expect(state.current?.permissionUrlPending).toBe(true);
    await next.resolve();
    expect(state.current?.permissionUrlPending).toBe(false);
  });
});

describe("首屏只补 /auth/session 的迟到失败", () => {
  it("登出后再登录同一账号:上一会话迟到的失败不记到新会话名下", async () => {
    let reject: (cause: unknown) => void = () => undefined;
    const loadSession = vi.fn(() => new Promise<EnterpriseShellSessionSettled>((_, fail) => { reject = fail; }));
    const { session } = setup(settledLoad(identity()), { loadSession });
    const { state } = await renderIdentity(session, { initialIdentity: { identity: identity(), validatedAt: Date.now() } });
    expect(loadSession).toHaveBeenCalledTimes(1);
    expect(state.current?.permissionUrlPending).toBe(true);
    await act(async () => {
      session.store.clear();
      session.store.write("zh-CN", identity());
    });
    await act(async () => { reject(new Error("late")); });
    await settle();
    expect(state.current?.identity?.accountId).toBe("acc-1");
    expect(state.current?.permissionUrlPending).toBe(true);
  });
});

describe("服务端种子是权威", () => {
  it("旧快照是另一个人:首帧画种子,不触发换账号回调与重置,存储落为种子账号", async () => {
    const load = settledLoad(identity({ name: "实时" }));
    const { session, storageKey, onAccountSwitch, onSessionCleared } = setup(load, { loadSession: async () => SETTLED });
    persistSnapshot(storageKey, identity({ accountId: "acc-old", name: "上一位" }));
    const reset = vi.fn();
    session.registerReset(reset);
    const log: string[] = [];
    const { state } = await renderIdentity(session, { initialIdentity: { identity: identity({ accountId: "acc-2", name: "服务端" }), validatedAt: Date.now() } }, log);
    expect(log[0]).toBe("paint:服务端");
    expect(log).not.toContain("paint:上一位");
    expect(onAccountSwitch).not.toHaveBeenCalled();
    expect(onSessionCleared).not.toHaveBeenCalled();
    expect(reset).not.toHaveBeenCalled();
    expect(session.store.read("zh-CN")?.accountId).toBe("acc-2");
    expect(state.current?.permissionUrlPending).toBe(false);
  });

  it("旧快照是同一个人:同样不重置", async () => {
    const { session, storageKey, onAccountSwitch } = setup(settledLoad(identity()), { loadSession: async () => SETTLED });
    persistSnapshot(storageKey, identity({ name: "快照" }));
    const reset = vi.fn();
    session.registerReset(reset);
    await renderIdentity(session, { initialIdentity: { identity: identity({ name: "服务端" }), validatedAt: Date.now() } });
    expect(onAccountSwitch).not.toHaveBeenCalled();
    expect(reset).not.toHaveBeenCalled();
    expect(session.store.read("zh-CN")?.name).toBe("服务端");
  });

  it("种子落地后的标签页内换人仍按换账号重置", async () => {
    const { session, storageKey, onAccountSwitch } = setup(settledLoad(identity()), { loadSession: async () => SETTLED });
    persistSnapshot(storageKey, identity({ accountId: "acc-old" }));
    const reasons: string[] = [];
    session.registerReset((reason) => reasons.push(reason));
    await renderIdentity(session, { initialIdentity: { identity: identity({ accountId: "acc-2" }), validatedAt: Date.now() } });
    await act(async () => { session.store.write("zh-CN", identity({ accountId: "acc-3" })); });
    expect(onAccountSwitch).toHaveBeenCalledTimes(1);
    expect(reasons).toEqual(["account-switch"]);
  });
});

describe("registerBind", () => {
  it("种子首帧:渲染期绑定种子账号,先于子组件渲染,且只绑一次", async () => {
    const { session, storageKey } = setup(settledLoad(identity()), { loadSession: async () => SETTLED });
    persistSnapshot(storageKey, identity({ accountId: "acc-old" }));
    const log: string[] = [];
    session.registerBind((value) => log.push(`bind:${value.accountId}`));
    await renderIdentity(session, { initialIdentity: { identity: identity({ accountId: "acc-2", name: "服务端" }), validatedAt: Date.now() } }, log);
    expect(log.slice(0, 3)).toEqual(["bind:acc-2", "paint:服务端", "child:服务端"]);
    expect(log.filter((entry) => entry.startsWith("bind:"))).toEqual(["bind:acc-2"]);
  });

  it("登录后首次拿到身份:绑定先于子组件渲染", async () => {
    const { session } = setup(settledLoad(identity()));
    const log: string[] = [];
    session.registerBind((value) => log.push(`bind:${value.accountId}`));
    await renderIdentity(session, {}, log);
    const bind = log.indexOf("bind:acc-1");
    expect(bind).toBeGreaterThanOrEqual(0);
    expect(bind).toBeLessThan(log.indexOf("child:王小明"));
    expect(log.filter((entry) => entry.startsWith("bind:"))).toEqual(["bind:acc-1"]);
  });

  it("换账号:重置先跑完,再为新账号绑定一次;注销后不再调用", async () => {
    const load = settledLoad(identity());
    const { session } = setup(load);
    const log: string[] = [];
    session.registerReset((reason) => log.push(`reset:${reason}`));
    const unregister = session.registerBind((value) => log.push(`bind:${value.accountId}`));
    const { state } = await renderIdentity(session, {}, log);
    load.mockImplementation(async () => ({ identity: identity({ accountId: "acc-2", name: "张三" }), session: Promise.resolve(SETTLED) }));
    await refresh(state);
    const events = log.filter((entry) => !entry.startsWith("paint:") && !entry.startsWith("child:"));
    expect(events).toEqual(["bind:acc-1", "reset:account-switch", "bind:acc-2"]);
    expect(log.indexOf("bind:acc-2")).toBeLessThan(log.indexOf("child:张三"));
    unregister();
    load.mockImplementation(settledLoad(identity({ accountId: "acc-3" })));
    await refresh(state);
    expect(log.filter((entry) => entry === "bind:acc-3")).toEqual([]);
  });
});
