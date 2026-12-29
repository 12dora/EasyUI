// @vitest-environment happy-dom
/**
 * 用户风险:登出后迟到的 `/auth/me` 把上一个人写回内存与快照(Next 在 /login 提交前外壳仍挂着);
 * 宿主接手凭据失效却一直不复查,冷启动停在骨架屏;接手无效时反复复查成死循环。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider } from "../../router";
import { mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { createEnterpriseShellSession, type EnterpriseShellSession } from "./create-shell-session";
import type { EnterpriseShellSessionAdapter, EnterpriseShellSessionIdentity, EnterpriseShellSessionOptions, EnterpriseShellSessionSettled } from "./types";
import type { EnterpriseShellIdentityState } from "./use-shell-identity";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
}

type Load = EnterpriseShellSessionAdapter<TestIdentity>["loadIdentity"];

const SETTLED: EnterpriseShellSessionSettled = { permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact" };
const IDENTITY: TestIdentity = { accountId: "acc-1", name: "王小明", mustChangePassword: false, ...SETTLED };
const KEY = "test.shell.stale";

let view: MountedView | null = null;

function setup(load: Load, options: Partial<EnterpriseShellSessionOptions> = {}) {
  return createEnterpriseShellSession<TestIdentity>(
    { loadIdentity: load, endLocalSession: () => undefined, parseSnapshot: (raw) => (raw && typeof raw === "object" ? (raw as TestIdentity) : null) },
    { storageKey: KEY, idleTimeoutMs: 1, onAccountSwitch: () => undefined, onSessionCleared: () => undefined, ...options },
  );
}

async function render(session: EnterpriseShellSession<TestIdentity, unknown>) {
  const navigate = vi.fn();
  const state: { current: EnterpriseShellIdentityState<TestIdentity> | null } = { current: null };
  function Probe() {
    state.current = session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: {} as EnterpriseIdentityLabels });
    return null;
  }
  view = await mount(<EasyRouterProvider router={{ navigate }}><Probe /></EasyRouterProvider>);
  await settle();
  return { navigate, state };
}

function unauthorized(): never {
  throw Object.assign(new Error("401"), { status: 401 });
}

beforeEach(() => {
  Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: undefined });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  window.sessionStorage.clear();
});

describe("会话纪元", () => {
  it("登出(store.clear)之后迟到的身份加载不再写回上一个人", async () => {
    let release: () => void = () => undefined;
    const load = vi.fn<Load>(async () => ({ identity: IDENTITY, session: Promise.resolve(SETTLED) }));
    load.mockImplementationOnce(async () => ({ identity: IDENTITY, session: Promise.resolve(SETTLED) }));
    load.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => { release = resolve; });
      return { identity: IDENTITY, session: new Promise<EnterpriseShellSessionSettled>(() => undefined) };
    });
    const session = setup(load);
    const { state } = await render(session);
    expect(state.current?.identity?.name).toBe("王小明");
    await act(async () => { void state.current?.refreshIdentity(); });
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    act(() => { session.store.clear(); });
    expect(session.store.read("zh-CN")).toBeNull();
    await act(async () => { release(); });
    await settle();
    expect(session.store.read("zh-CN")).toBeNull();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
    expect(state.current?.identity).toBeNull();
  });
});

describe("onAuthFailure 接手之后的复查", () => {
  it("冷启动:接手后复查一次,成功即画出身份", async () => {
    const load = vi.fn<Load>(async () => ({ identity: IDENTITY, session: Promise.resolve(SETTLED) }));
    load.mockImplementationOnce(async () => unauthorized());
    const onAuthFailure = vi.fn(async () => true);
    const { state, navigate } = await render(setup(load, { onAuthFailure }));
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(2);
    expect(state.current?.identity?.name).toBe("王小明");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("复查仍失效且又被接手:不再复查,踢回登录页", async () => {
    const load = vi.fn<Load>(async () => unauthorized());
    const onAuthFailure = vi.fn(async () => true);
    const { navigate } = await render(setup(load, { onAuthFailure }));
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    expect(onAuthFailure).toHaveBeenCalledTimes(2);
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});
