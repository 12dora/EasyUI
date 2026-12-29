// @vitest-environment happy-dom
/**
 * 用户风险:后端重启 / 网络抖动时按 F5 或切换界面语言(屏幕上还没有身份)就被登出 —— 凭据被删、
 * 本地密码用户要重新输入,别的标签页经 `storage` 事件跟着一起掉线;重试成功后不继续、重试遇 401 不踢。
 */
import { act, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider } from "../../router";
import { toastBus } from "../../toast";
import { byTestId, click, mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { EnterpriseShellUnavailable } from "../shell-unavailable";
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
const TOKEN_KEY = "test.unavailable.token";

let view: MountedView | null = null;
let counter = 0;

function offline(): never {
  throw Object.assign(new TypeError("Failed to fetch"), { status: 0 });
}

function unauthorized(): never {
  throw Object.assign(new Error("401"), { status: 401 });
}

function live(name = "王小明") {
  return async () => ({ identity: { ...IDENTITY, name }, session: Promise.resolve(SETTLED) });
}

function setup(load: Load, options: Partial<EnterpriseShellSessionOptions> = {}) {
  counter += 1;
  // 与宿主一致:结束本地会话 = 删掉存放凭据的 localStorage 键(别的标签页据此跟着登出)。
  const endLocalSession = vi.fn(() => window.localStorage.removeItem(TOKEN_KEY));
  const onEject = vi.fn();
  const session = createEnterpriseShellSession<TestIdentity>({
    loadIdentity: load,
    endLocalSession,
    parseSnapshot: (raw) => (raw && typeof raw === "object" ? (raw as TestIdentity) : null),
  }, {
    storageKey: `test.shell.unavailable.${counter}`,
    credentialStorageKey: TOKEN_KEY,
    authInvalidatedEvent: "test:auth-invalidated",
    idleTimeoutMs: 1,
    onEject,
    onAccountSwitch: () => undefined,
    onSessionCleared: () => undefined,
    ...options,
  });
  return { session, endLocalSession, onEject };
}

type State = { current: EnterpriseShellIdentityState<TestIdentity> | null };
type Session = EnterpriseShellSession<TestIdentity, unknown>;

interface ShellProps {
  session: Session;
  locale: string;
  state: State;
}

/** 宿主外壳的写法:有身份画页面;冷启动不可达画库的整页(「返回登录」接 `session.signOut`);否则骨架。 */
function Shell({ session, locale, state }: ShellProps) {
  state.current = session.useShellIdentity({ locale, pathname: `/${locale}/app`, fallbackName: "App", identityLabels: LABELS });
  const { identity, unavailable } = state.current;
  if (identity) return <span data-test-id="name">{identity.name}</span>;
  if (unavailable) return <EnterpriseShellUnavailable locale={locale} onRetry={unavailable.retry} onSignOut={() => session.signOut("unavailable")} />;
  return <span data-test-id="skeleton" />;
}

async function renderShell(session: Session, { locale = "zh-CN", strict = false } = {}) {
  const navigate = vi.fn();
  const state: State = { current: null };
  // 同一个组件类型重画:换语言是原地换参数,不是卸载重挂。
  const tree = (next: string) => {
    const shell = <EasyRouterProvider router={{ navigate }}><Shell session={session} locale={next} state={state} /></EasyRouterProvider>;
    return strict ? <StrictMode>{shell}</StrictMode> : shell;
  };
  view = await mount(tree(locale));
  await settle();
  const switchLocale = async (next: string) => {
    await view?.rerender(tree(next));
    await settle();
  };
  return { navigate, state, switchLocale };
}

beforeEach(() => {
  Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: undefined });
  window.localStorage.setItem(TOKEN_KEY, "token-1");
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  window.sessionStorage.clear();
  window.localStorage.clear();
  toastBus.clear();
  vi.restoreAllMocks();
});

describe("冷启动不可达(缺省)", () => {
  it("没有身份且连不上:进入不可达整页,凭据保留、不跳转、不调 onEject、不弹保留提示", async () => {
    const onTransportError = vi.fn();
    const { session, endLocalSession, onEject } = setup(vi.fn<Load>(async () => offline()), { onTransportError });
    const { navigate, state } = await renderShell(session);
    expect(state.current?.identity).toBeNull();
    expect(state.current?.unavailable?.cause).toBeInstanceOf(TypeError);
    expect(byTestId(view!.host, "shell-unavailable")).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
    expect(endLocalSession).not.toHaveBeenCalled();
    expect(onEject).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe("token-1");
    expect(onTransportError).toHaveBeenCalledWith(expect.objectContaining({ kept: false }));
    expect(toastBus.getSnapshot()).toEqual([]);
  });

  it("点重试成功:按首次加载继续,整页消失并通知恢复", async () => {
    const load = vi.fn<Load>(async () => offline());
    const onTransportRecovered = vi.fn();
    const { session, endLocalSession } = setup(load, { onTransportRecovered });
    const { state } = await renderShell(session);
    load.mockImplementation(live());
    await click(byTestId(view!.host, "shell-unavailable-retry"));
    await settle();
    expect(state.current?.identity?.name).toBe("王小明");
    expect(state.current?.unavailable).toBeNull();
    expect(view!.host.querySelector("[data-test-id='shell-unavailable']")).toBeNull();
    expect(onTransportRecovered).toHaveBeenCalledTimes(1);
    expect(endLocalSession).not.toHaveBeenCalled();
    expect(session.store.read("zh-CN")?.name).toBe("王小明");
  });

  it("重试仍连不上:停在整页、retry 照常 resolve;重试遇 401:照常以 auth 踢出", async () => {
    const load = vi.fn<Load>(async () => offline());
    const { session, endLocalSession, onEject } = setup(load);
    const { navigate, state } = await renderShell(session);
    let settledOnce = false;
    await act(async () => { void state.current?.unavailable?.retry().then(() => { settledOnce = true; }); });
    await settle();
    expect(settledOnce).toBe(true);
    expect(load).toHaveBeenCalledTimes(2);
    expect(state.current?.unavailable).not.toBeNull();
    load.mockImplementation(async () => unauthorized());
    await act(async () => { void state.current?.unavailable?.retry(); });
    await settle();
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
    expect(endLocalSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(state.current?.unavailable).toBeNull();
  });

  it("回到窗口的例行复查照常重试,成功即放行", async () => {
    const load = vi.fn<Load>(async () => offline());
    const { session } = setup(load, { recheckIntervalMs: 0 });
    const { state } = await renderShell(session);
    load.mockImplementation(live());
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await settle();
    expect(state.current?.identity?.name).toBe("王小明");
    expect(state.current?.unavailable).toBeNull();
  });
});

describe("换语言 / 跨标签页", () => {
  it("换到没有快照的语言且连不上:同样进入不可达整页(不踢出);换回有快照的语言即恢复画面", async () => {
    const load = vi.fn<Load>(live());
    const { session, endLocalSession, onEject } = setup(load);
    const { navigate, state, switchLocale } = await renderShell(session);
    expect(state.current?.identity?.name).toBe("王小明");
    load.mockImplementation(async () => offline());
    await switchLocale("en");
    expect(state.current?.identity).toBeNull();
    expect(state.current?.unavailable).not.toBeNull();
    expect(byTestId(view!.host, "shell-unavailable-retry").textContent).toBe("Retry");
    expect(navigate).not.toHaveBeenCalled();
    expect(endLocalSession).not.toHaveBeenCalled();
    expect(onEject).not.toHaveBeenCalled();
    await switchLocale("zh-CN");
    expect(state.current?.identity?.name).toBe("王小明");
    expect(state.current?.unavailable).toBeNull();
  });

  it("不可达的标签页不动凭据存储;别的标签页换了凭据仍按 credentialChange 整页重载", async () => {
    const { session } = setup(vi.fn<Load>(async () => offline()));
    const reload = vi.spyOn(window.location, "reload").mockImplementation(() => undefined);
    const { state } = await renderShell(session);
    expect(state.current?.unavailable).not.toBeNull();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe("token-1");
    await act(async () => {
      window.dispatchEvent(new StorageEvent("storage", { key: TOKEN_KEY, oldValue: "token-1", newValue: "token-2" }));
    });
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("换语言不闪旧整页 / StrictMode / 返回登录", () => {
  it("en 不可达 → 回 zh → 再到 en:新加载在途期间画骨架,不拿旧记录闪整页", async () => {
    const load = vi.fn<Load>(live());
    const { session } = setup(load);
    const { state, switchLocale } = await renderShell(session);
    load.mockImplementation(async () => offline());
    await switchLocale("en");
    expect(state.current?.unavailable).not.toBeNull();
    await switchLocale("zh-CN");
    expect(state.current?.identity?.name).toBe("王小明");
    let fail: (cause: unknown) => void = () => undefined;
    load.mockImplementation(() => new Promise<Awaited<ReturnType<Load>>>((_, reject) => { fail = reject; }));
    await switchLocale("en");
    expect(state.current?.unavailable).toBeNull();
    expect(byTestId(view!.host, "skeleton")).toBeTruthy();
    await act(async () => { fail(new TypeError("Failed to fetch")); });
    await settle();
    expect(state.current?.unavailable).not.toBeNull();
  });

  it("StrictMode 重复挂载:不可达记录保留,凭据不动", async () => {
    const { session, endLocalSession, onEject } = setup(vi.fn<Load>(async () => offline()));
    const { state, navigate } = await renderShell(session, { strict: true });
    expect(state.current?.unavailable).not.toBeNull();
    expect(byTestId(view!.host, "shell-unavailable")).toBeTruthy();
    expect(endLocalSession).not.toHaveBeenCalled();
    expect(onEject).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("整页上点「返回登录」(session.signOut):记录清掉,onEject 一次,跳登录页并结束本地会话", async () => {
    const { session, endLocalSession, onEject } = setup(vi.fn<Load>(async () => offline()));
    const { state, navigate } = await renderShell(session);
    await click(byTestId(view!.host, "shell-unavailable-sign-out"));
    await settle();
    expect(onEject).toHaveBeenCalledTimes(1);
    expect(onEject).toHaveBeenCalledWith({ reason: "unavailable" });
    expect(endLocalSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/zh-CN/login?next=%2Fzh-CN%2Fapp", { replace: true });
    expect(state.current?.unavailable).toBeNull();
  });
});

describe("keepIdentityOnTransportError: false(显式要「连不上就结束会话」)", () => {
  it("冷启动不可达照旧以 unavailable 踢出", async () => {
    const { session, endLocalSession, onEject } = setup(vi.fn<Load>(async () => offline()), { keepIdentityOnTransportError: false });
    const { navigate, state } = await renderShell(session);
    expect(onEject).toHaveBeenCalledWith({ reason: "unavailable" });
    expect(endLocalSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(state.current?.unavailable).toBeNull();
  });
});
