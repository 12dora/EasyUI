// @vitest-environment happy-dom
/**
 * 用户风险:外壳身份接线出错 —— 首屏一直骨架、`/auth/me` 失败却不回登录页、强制改密能绕过、
 * 引导页「重新检查」转圈不停、换人后通知中心还显示上一个人的数据。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider } from "../../router";
import { mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseIdentityLabels } from "../identity-label";
import type { EnterpriseTopbarActionsProps } from "../topbar-actions";
import { createEnterpriseShellSession, type EnterpriseShellSession } from "./create-shell-session";
import type { EnterpriseShellSessionAdapter, EnterpriseShellSessionIdentity, EnterpriseShellSessionSettled } from "./types";
import type { EnterpriseShellIdentityState } from "./use-shell-identity";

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

function setup(load: EnterpriseShellSessionAdapter<TestIdentity>["loadIdentity"], notifications?: EnterpriseShellSessionAdapter<TestIdentity>["notifications"]) {
  counter += 1;
  const endLocalSession = vi.fn();
  const adapter: EnterpriseShellSessionAdapter<TestIdentity> = {
    loadIdentity: load,
    endLocalSession,
    parseSnapshot: (raw) => (raw && typeof raw === "object" ? (raw as TestIdentity) : null),
    notifications,
  };
  const session = createEnterpriseShellSession(adapter, {
    storageKey: `test.shell.${counter}`,
    authInvalidatedEvent: "test:auth-invalidated",
    idleTimeoutMs: 1,
    recheckIntervalMs: 0,
    onAccountSwitch: () => undefined,
    onSessionCleared: () => undefined,
  });
  return { session, endLocalSession };
}

function settledLoad(value: TestIdentity, settled: EnterpriseShellSessionSettled = SETTLED) {
  return vi.fn(async () => ({ identity: value, session: Promise.resolve(settled) }));
}

async function renderIdentity(session: EnterpriseShellSession<TestIdentity, unknown>, pathname = "/zh-CN/app") {
  const navigate = vi.fn();
  const state: { current: EnterpriseShellIdentityState<TestIdentity> | null } = { current: null };
  function Probe() {
    state.current = session.useShellIdentity({ locale: "zh-CN", pathname, fallbackName: "App", identityLabels: LABELS });
    return <span data-test-id="name">{state.current.identity?.name ?? "skeleton"}</span>;
  }
  view = await mount(<EasyRouterProvider router={{ navigate }}><Probe /></EasyRouterProvider>);
  await settle();
  return { navigate, state };
}

beforeEach(() => {
  Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: undefined });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  window.sessionStorage.clear();
});

describe("useShellIdentity", () => {
  it("身份落地后画出,并补齐 /auth/session 的偏好与申请地址", async () => {
    const { session } = setup(settledLoad(identity()));
    const { state } = await renderIdentity(session);
    expect(state.current?.identity).toMatchObject({ name: "王小明", tableDensity: "comfortable", permissionRequestUrl: "https://example.com/apply" });
    expect(state.current?.permissionUrlPending).toBe(false);
    expect(session.store.read("zh-CN")?.name).toBe("王小明");
  });

  it("/auth/me 401:清会话并经路由替换到登录页", async () => {
    const { session, endLocalSession } = setup(vi.fn(async () => { throw Object.assign(new Error("401"), { status: 401 }); }));
    const { navigate, state } = await renderIdentity(session, "/zh-CN/app/orders");
    expect(state.current?.identity).toBeNull();
    expect(endLocalSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/zh-CN/login?next=%2Fzh-CN%2Fapp%2Forders", { replace: true });
  });

  it("平台层 401 事件:踢回登录页且只踢一次", async () => {
    const { session, endLocalSession } = setup(settledLoad(identity()));
    const { navigate } = await renderIdentity(session);
    await act(async () => {
      window.dispatchEvent(new Event("test:auth-invalidated"));
      window.dispatchEvent(new Event("test:auth-invalidated"));
    });
    expect(endLocalSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it("强制改密:改密页之外扣下身份并跳过去", async () => {
    const { session } = setup(settledLoad(identity({ mustChangePassword: true })));
    const { navigate, state } = await renderIdentity(session);
    expect(state.current?.identity).toBeNull();
    expect(navigate).toHaveBeenCalledWith("/zh-CN/app/settings/security/password", { replace: true });
  });

  it("refreshIdentity 在这次重取落定后 resolve,并拿到新权限地址", async () => {
    const load = settledLoad(identity());
    const { session } = setup(load);
    const { state } = await renderIdentity(session);
    load.mockImplementation(async () => ({ identity: identity({ name: "已授权" }), session: Promise.resolve(SETTLED) }));
    let done = false;
    await act(async () => { void state.current?.refreshIdentity().then(() => { done = true; }); });
    await settle();
    expect(done).toBe(true);
    expect(state.current?.identity?.name).toBe("已授权");
  });
});

describe("useShellNotifications", () => {
  it("空闲后首拉;忽略为乐观移除,失败时重拉", async () => {
    const load = vi.fn(async () => [{ id: "n1", title: "审批", detail: "", createdAt: "2026-10-17T00:00:00Z", urgent: false }, { id: "n2", title: "提醒", detail: "", createdAt: "2026-10-17T00:00:00Z", urgent: false }]);
    const dismiss = vi.fn(async () => { throw new Error("offline"); });
    const { session } = setup(settledLoad(identity()), { load, dismiss, dismissAll: vi.fn(async () => undefined) });
    const state: { current: EnterpriseTopbarActionsProps["notifications"] } = { current: undefined };
    function Probe({ enabled }: { enabled: boolean }) {
      state.current = session.useShellNotifications(enabled, "/zh-CN/app/notifications", "acc-1");
      return null;
    }
    view = await mount(<Probe enabled />);
    await settle();
    expect(state.current?.items.map((item) => item.id)).toEqual(["n1", "n2"]);
    await act(async () => { await state.current?.onDismiss?.("n1"); });
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    await view.rerender(<Probe enabled={false} />);
    expect(state.current).toBeUndefined();
  });

  it("动作函数随状态变化保持同一引用(页面可放进 effect 依赖)", async () => {
    const load = vi.fn(async () => [{ id: "n1", title: "审批", detail: "", createdAt: "2026-10-17T00:00:00Z", urgent: false }]);
    const { session } = setup(settledLoad(identity()), { load, dismiss: vi.fn(async () => undefined), dismissAll: vi.fn(async () => undefined) });
    const seen: ReturnType<typeof session.useShellNotifications>[] = [];
    function Probe() {
      seen.push(session.useShellNotifications(true, "/zh-CN/app/notifications", "acc-1"));
      return null;
    }
    view = await mount(<Probe />);
    await settle();
    const [first, last] = [seen[0], seen[seen.length - 1]];
    expect(last?.items).toHaveLength(1);
    expect(last).not.toBe(first);
    expect(last?.refresh).toBe(first?.refresh);
    expect(last?.loadMore.onLoadMore).toBe(first?.loadMore.onLoadMore);
    expect(last?.onDismiss).toBe(first?.onDismiss);
  });
});
