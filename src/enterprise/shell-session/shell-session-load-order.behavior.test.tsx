// @vitest-environment happy-dom
/**
 * 用户风险:有快照的首屏一挂载就打 `/auth/me` + `/auth/session`,和页面第一批数据请求抢后端与连接池;
 * 反过来,冷启动(没有快照)被推迟则骨架多挂一个空闲期。踢出 / 登出之后排在空闲里的加载还拿旧会话出发;
 * 被踢回登录页时丢掉了查询串(筛选、分页),或把 OIDC 回调 fragment 里的令牌带进 `next`。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider } from "../../router";
import { mount, type MountedView } from "../behavior-test-utils";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { createEnterpriseShellSession, type EnterpriseShellSession } from "./create-shell-session";
import type { EnterpriseShellSessionAdapter, EnterpriseShellSessionIdentity, EnterpriseShellSessionOptions, EnterpriseShellSessionSettled } from "./types";
import type { EnterpriseShellIdentityState } from "./use-shell-identity";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
}

type Load = EnterpriseShellSessionAdapter<TestIdentity>["loadIdentity"];

const LABELS = {} as EnterpriseIdentityLabels;
const SETTLED: EnterpriseShellSessionSettled = { permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact" };
const IDENTITY: TestIdentity = { accountId: "acc-1", name: "王小明", mustChangePassword: false, ...SETTLED };
const IDLE_MS = 1000;

let view: MountedView | null = null;
let counter = 0;

function loaded(name = "实时") {
  return vi.fn<Load>(async () => ({ identity: { ...IDENTITY, name }, session: Promise.resolve(SETTLED) }));
}

function unauthorized() {
  return vi.fn<Load>(async () => { throw Object.assign(new Error("401"), { status: 401 }); });
}

function setup(load: Load, options: Partial<EnterpriseShellSessionOptions> = {}) {
  counter += 1;
  const session = createEnterpriseShellSession<TestIdentity>({
    loadIdentity: load,
    endLocalSession: vi.fn(),
    parseSnapshot: (raw) => (raw && typeof raw === "object" ? (raw as TestIdentity) : null),
  }, {
    storageKey: `test.shell.load-order.${counter}`,
    authInvalidatedEvent: "test:auth-invalidated",
    idleTimeoutMs: IDLE_MS,
    onAccountSwitch: () => undefined,
    onSessionCleared: () => undefined,
    ...options,
  });
  return session;
}

async function render(session: EnterpriseShellSession<TestIdentity, unknown>, pathname = "/zh-CN/app") {
  const navigate = vi.fn();
  const state: { current: EnterpriseShellIdentityState<TestIdentity> | null } = { current: null };
  function Probe() {
    state.current = session.useShellIdentity({ locale: "zh-CN", pathname, fallbackName: "App", identityLabels: LABELS });
    return null;
  }
  view = await mount(<EasyRouterProvider router={{ navigate }}><Probe /></EasyRouterProvider>);
  return { navigate, state };
}

/** 假计时器下推进时间,并冲掉随后的微任务(加载答复)。 */
async function advance(ms: number): Promise<void> {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

beforeEach(() => {
  Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: undefined });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(async () => {
  vi.useRealTimers();
  await view?.unmount();
  view = null;
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

describe("首屏身份加载的时机", () => {
  it("已有快照:先画快照,/auth/me 推到空闲期限才出发", async () => {
    const load = loaded();
    const session = setup(load);
    session.store.write("zh-CN", { ...IDENTITY, name: "快照" });
    const { state } = await render(session);
    expect(state.current?.identity?.name).toBe("快照");
    expect(load).not.toHaveBeenCalled();
    await advance(IDLE_MS - 1);
    expect(load).not.toHaveBeenCalled();
    await advance(1);
    expect(load).toHaveBeenCalledTimes(1);
    expect(state.current?.identity?.name).toBe("实时");
  });

  it("没有快照(冷启动):挂载 effect 里立即加载,不等空闲", async () => {
    const load = loaded();
    const { state } = await render(setup(load));
    expect(load).toHaveBeenCalledTimes(1);
    await advance(0);
    expect(state.current?.identity?.name).toBe("实时");
  });

  it("refreshIdentity 立即发出,并取代排在空闲里的首屏加载", async () => {
    const load = loaded();
    const session = setup(load);
    session.store.write("zh-CN", IDENTITY);
    const { state } = await render(session);
    expect(load).not.toHaveBeenCalled();
    await act(async () => { void state.current?.refreshIdentity(); });
    expect(load).toHaveBeenCalledTimes(1);
    await advance(IDLE_MS);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("已有快照、空闲后 /auth/me 401:照常踢回登录页", async () => {
    const load = unauthorized();
    const session = setup(load);
    session.store.write("zh-CN", IDENTITY);
    const { navigate, state } = await render(session, "/zh-CN/app/orders");
    expect(navigate).not.toHaveBeenCalled();
    await advance(IDLE_MS);
    expect(load).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/zh-CN/login?next=%2Fzh-CN%2Fapp%2Forders", { replace: true });
    expect(state.current?.identity).toBeNull();
  });

  it("已有快照、空闲到点前回到前台:回到窗口的复查与排队的首屏加载只发一次", async () => {
    const load = loaded();
    const session = setup(load);
    session.store.write("zh-CN", IDENTITY);
    await render(session);
    expect(load).not.toHaveBeenCalled();
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(load).toHaveBeenCalledTimes(1);
    await advance(IDLE_MS * 2);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("空闲到点前已登出(踢出):排队的加载不再出发", async () => {
    const load = loaded();
    const session = setup(load);
    session.store.write("zh-CN", IDENTITY);
    const { navigate } = await render(session);
    await act(async () => { session.signOut(); });
    expect(navigate).toHaveBeenCalledTimes(1);
    await advance(IDLE_MS * 2);
    expect(load).not.toHaveBeenCalled();
    expect(session.store.read("zh-CN")).toBeNull();
  });
});

describe("踢出时的 next", () => {
  it("带上查询串,不带 hash", async () => {
    window.history.replaceState(null, "", "/zh-CN/app/grading?status=review&examId=e1#token=abc");
    const { navigate } = await render(setup(unauthorized()), "/zh-CN/app/grading");
    await advance(0);
    const next = encodeURIComponent("/zh-CN/app/grading?status=review&examId=e1");
    expect(navigate).toHaveBeenCalledWith(`/zh-CN/login?next=${next}`, { replace: true });
  });

  it("会话选项的 loginHref 拿到同一个 next", async () => {
    window.history.replaceState(null, "", "/zh-CN/app/grading?status=review");
    const loginHref = vi.fn(({ locale, next }: { locale: string; next: string }) => `/${locale}/sso?back=${encodeURIComponent(next)}`);
    const { navigate } = await render(setup(unauthorized(), { loginHref }), "/zh-CN/app/grading");
    await advance(0);
    expect(loginHref).toHaveBeenCalledWith({ locale: "zh-CN", next: "/zh-CN/app/grading?status=review" });
    expect(navigate).toHaveBeenCalledWith(`/zh-CN/sso?back=${encodeURIComponent("/zh-CN/app/grading?status=review")}`, { replace: true });
  });
});
