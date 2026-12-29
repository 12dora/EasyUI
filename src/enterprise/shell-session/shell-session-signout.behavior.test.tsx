// @vitest-environment happy-dom
/**
 * 用户风险:后台复查已确认上游登出,宿主却只能借平台失效事件「伪造」一次 401 —— 静默复查被再跑一遍,
 * 或者外壳没挂时凭据与快照留在本机;踢出与在途的接手交错时踢两次 / 跳两次登录页。
 */
import { act, useEffect, useLayoutEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider } from "../../router";
import { toastBus } from "../../toast";
import { mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { createEnterpriseShellSession, type EnterpriseShellSession } from "./create-shell-session";
import type { EnterpriseShellSessionAdapter, EnterpriseShellSessionIdentity, EnterpriseShellSessionOptions, EnterpriseShellSessionSettled } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
}

const LABELS = {} as EnterpriseIdentityLabels;
const SETTLED: EnterpriseShellSessionSettled = { permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact" };

function identity(): TestIdentity {
  return { accountId: "acc-1", name: "王小明", mustChangePassword: false, ...SETTLED };
}

let view: MountedView | null = null;
let counter = 0;

type Load = EnterpriseShellSessionAdapter<TestIdentity>["loadIdentity"];

function setup(options: Partial<EnterpriseShellSessionOptions> = {}) {
  counter += 1;
  const endLocalSession = vi.fn();
  const load = vi.fn<Load>(async () => ({ identity: identity(), session: Promise.resolve(SETTLED) }));
  const session = createEnterpriseShellSession<TestIdentity>({
    loadIdentity: load,
    endLocalSession,
    parseSnapshot: (raw) => (raw && typeof raw === "object" ? (raw as TestIdentity) : null),
  }, {
    storageKey: `test.shell.signout.${counter}`,
    authInvalidatedEvent: "test:auth-invalidated",
    idleTimeoutMs: 1,
    onAccountSwitch: () => undefined,
    onSessionCleared: () => undefined,
    ...options,
  });
  return { session, endLocalSession, load };
}

async function renderIdentity(session: EnterpriseShellSession<TestIdentity, unknown>) {
  const navigate = vi.fn();
  function Probe() {
    session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: LABELS });
    return null;
  }
  view = await mount(<EasyRouterProvider router={{ navigate }}><Probe /></EasyRouterProvider>);
  await settle();
  return { navigate };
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

describe("session.signOut", () => {
  it("外壳挂着:走踢出流程(onEject → 清快照 → endLocalSession → 跳登录页),不问 onAuthFailure;重复调用只踢一次", async () => {
    const onAuthFailure = vi.fn(async () => true);
    const onEject = vi.fn();
    const { session, endLocalSession } = setup({ onAuthFailure, onEject });
    const { navigate } = await renderIdentity(session);
    expect(session.store.read("zh-CN")).not.toBeNull();
    await act(async () => {
      session.signOut();
      session.signOut("unavailable");
    });
    expect(onAuthFailure).not.toHaveBeenCalled();
    expect(onEject).toHaveBeenCalledTimes(1);
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
    expect(endLocalSession).toHaveBeenCalledTimes(1);
    expect(session.store.read("zh-CN")).toBeNull();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]?.[1]).toEqual({ replace: true });
  });

  it("onAuthFailure 在途时登出:立即踢出;接手随后回答 true 也不复查、不再踢", async () => {
    let finish: (value: boolean) => void = () => undefined;
    const onAuthFailure = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
    const { session, endLocalSession, load } = setup({ onAuthFailure });
    const { navigate } = await renderIdentity(session);
    const loadsBefore = load.mock.calls.length;
    await act(async () => { window.dispatchEvent(new Event("test:auth-invalidated")); });
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
    await act(async () => { session.signOut("auth"); });
    expect(navigate).toHaveBeenCalledTimes(1);
    await act(async () => { finish(true); });
    await settle();
    // 登出之后的失效直接并入那次踢出,不再问宿主。
    await act(async () => { window.dispatchEvent(new Event("test:auth-invalidated")); });
    await settle();
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
    expect(load.mock.calls.length).toBe(loadsBefore);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(endLocalSession).toHaveBeenCalledTimes(1);
  });

  it("子页面在自己的挂载 effect 里登出:外壳已接上,走完整踢出流程", async () => {
    const onEject = vi.fn();
    const { session, endLocalSession } = setup({ onEject });
    const navigate = vi.fn();
    function Page() {
      useEffect(() => { session.signOut(); }, []);
      return null;
    }
    function Shell() {
      session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: LABELS });
      return <Page />;
    }
    view = await mount(<EasyRouterProvider router={{ navigate }}><Shell /></EasyRouterProvider>);
    await settle();
    expect(onEject).toHaveBeenCalledTimes(1);
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
    expect(endLocalSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]?.[1]).toEqual({ replace: true });
  });

  it("子页面在首次挂载的布局 effect 里登出(先于外壳登记):推迟到外壳接上后走完整踢出流程", async () => {
    const onEject = vi.fn();
    const { session, endLocalSession } = setup({ onEject });
    const navigate = vi.fn();
    function Page() {
      useLayoutEffect(() => { session.signOut(); }, []);
      return null;
    }
    function Shell() {
      session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: LABELS });
      return <Page />;
    }
    view = await mount(<EasyRouterProvider router={{ navigate }}><Shell /></EasyRouterProvider>);
    await settle();
    expect(onEject).toHaveBeenCalledTimes(1);
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
    expect(endLocalSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it("外壳没挂(或已卸载):只清快照并 endLocalSession,不跳转", async () => {
    const onEject = vi.fn();
    const { session, endLocalSession } = setup({ onEject });
    const { navigate } = await renderIdentity(session);
    await view?.unmount();
    view = null;
    expect(session.store.read("zh-CN")).not.toBeNull();
    session.signOut();
    session.signOut();
    // 没有登记时推迟一个微任务再定(等可能随后接上的外壳)。
    await Promise.resolve();
    expect(session.store.read("zh-CN")).toBeNull();
    expect(endLocalSession).toHaveBeenCalledTimes(1);
    expect(onEject).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
