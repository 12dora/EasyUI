// @vitest-environment happy-dom
/**
 * 用户风险:外网里没开通「外网访问」的人看到「暂时连不上服务器」一直转圈;钉钉外打开被踢回一个画不出表单的登录页;
 * 钉钉内令牌不是免登来的,外壳反复踢出 / 重新免登死循环;没开启外网模式的宿主行为被改。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ensureDingTalkH5Session, resetDingTalkH5Session, type DingTalkH5AuthAdapter } from "../../dingtalk/session";
import { EasyRouterProvider } from "../../router";
import { toastBus } from "../../toast";
import { mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { EnterpriseShellGate } from "../shell-gate";
import { createEnterpriseShellSession, type EnterpriseShellSession } from "./create-shell-session";
import type { EnterpriseShellSessionAdapter, EnterpriseShellSessionIdentity, EnterpriseShellSessionOptions, EnterpriseShellSessionSettled } from "./types";

vi.mock("../../dingtalk/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../dingtalk/session")>()),
  ensureDingTalkH5Session: vi.fn(),
  resetDingTalkH5Session: vi.fn(),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
}

type Load = EnterpriseShellSessionAdapter<TestIdentity>["loadIdentity"];

const LABELS = {} as EnterpriseIdentityLabels;
const SETTLED: EnterpriseShellSessionSettled = { permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact" };
const IDENTITY: TestIdentity = { accountId: "acc-1", name: "王小明", mustChangePassword: false, ...SETTLED };
const ensureMock = vi.mocked(ensureDingTalkH5Session);
const resetMock = vi.mocked(resetDingTalkH5Session);

let view: MountedView | null = null;
let counter = 0;

function refused(status: number, code: string): never {
  throw Object.assign(new Error(code), { status, detail: { detail: code, code } });
}

const live: Load = async () => ({ identity: IDENTITY, session: Promise.resolve(SETTLED) });

function dingTalkAdapter(): DingTalkH5AuthAdapter {
  return { loadConfig: vi.fn(), exchangeCode: vi.fn(), persistToken: vi.fn(), currentToken: vi.fn(() => "t"), clearToken: vi.fn() };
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
    storageKey: `test.shell.public-zone.${counter}`,
    idleTimeoutMs: 1,
    onEject,
    onAccountSwitch: () => undefined,
    onSessionCleared: () => undefined,
    ...options,
  });
  return { session, endLocalSession, onEject };
}

type Session = EnterpriseShellSession<TestIdentity, unknown>;

function Shell({ session }: { session: Session }) {
  const state = session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: LABELS });
  return (
    <EnterpriseShellGate session={state} onLogout={() => undefined} onSignOut={() => session.signOut("unavailable")}>
      {(identity) => <span data-test-id="name">{identity.name}</span>}
    </EnterpriseShellGate>
  );
}

async function renderShell(session: Session) {
  const navigate = vi.fn();
  view = await mount(<EasyRouterProvider router={{ navigate }}><Shell session={session} /></EasyRouterProvider>);
  await settle();
  return { navigate };
}

function query(testId: string): HTMLElement | null {
  return view?.host.querySelector<HTMLElement>(`[data-test-id="${testId}"]`) ?? null;
}

function publicZoneKind(): string | null {
  return query("public-zone-state")?.getAttribute("data-public-zone-kind") ?? null;
}

beforeEach(() => {
  Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: undefined });
  ensureMock.mockReset();
  resetMock.mockReset();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  window.sessionStorage.clear();
  toastBus.clear();
});

describe("外网模式开启(publicZone)", () => {
  it("403 remote_access_denied:门画「未开通外网访问」,不画连不上服务器、不踢出、不动凭据", async () => {
    const { session, endLocalSession, onEject } = setup(async () => refused(403, "remote_access_denied"), { publicZone: true });
    const { navigate } = await renderShell(session);
    expect(publicZoneKind()).toBe("remote-access-denied");
    expect(query("shell-unavailable")).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(onEject).not.toHaveBeenCalled();
    expect(endLocalSession).not.toHaveBeenCalled();
  });

  it("403 public_zone_blocked → 「外网不可用」;之后复查成功即收起、放行", async () => {
    let refuse = true;
    const { session } = setup(async () => (refuse ? refused(403, "public_zone_blocked") : live({} as never)), { publicZone: true, recheckIntervalMs: 0 });
    await renderShell(session);
    expect(publicZoneKind()).toBe("unavailable-outside");
    refuse = false;
    window.dispatchEvent(new Event("focus"));
    await settle();
    expect(query("public-zone-state")).toBeNull();
    expect(query("name")?.textContent).toBe("王小明");
  });

  it("401 public_login_required 钉钉外 →「请在钉钉中打开」,不踢回登录页", async () => {
    const { session, onEject } = setup(async () => refused(401, "public_login_required"), { publicZone: { isInDingTalk: () => false } });
    const { navigate } = await renderShell(session);
    expect(publicZoneKind()).toBe("open-in-dingtalk");
    expect(navigate).not.toHaveBeenCalled();
    expect(onEject).not.toHaveBeenCalled();
    expect(ensureMock).not.toHaveBeenCalled();
  });

  it("401 public_login_required 钉钉内:丢令牌、就地重新免登一次,成功后复查放行", async () => {
    ensureMock.mockResolvedValue({ ok: true });
    let calls = 0;
    const adapter = dingTalkAdapter();
    const { session, onEject } = setup(async () => (calls++ === 0 ? refused(401, "public_login_required") : live({} as never)), {
      publicZone: { isInDingTalk: () => true, dingTalk: { adapter } },
    });
    await renderShell(session);
    await settle();
    expect(adapter.clearToken).toHaveBeenCalledTimes(1);
    expect(resetMock).toHaveBeenCalledTimes(1);
    expect(ensureMock).toHaveBeenCalledTimes(1);
    expect(ensureMock.mock.calls[0][0]).toBe(adapter);
    expect(query("name")?.textContent).toBe("王小明");
    expect(onEject).not.toHaveBeenCalled();
  });

  it("钉钉内重新免登后仍被拒:防循环窗口内不再免登,照常踢回登录页", async () => {
    ensureMock.mockResolvedValue({ ok: true });
    const { session, onEject } = setup(async () => refused(401, "public_login_required"), {
      publicZone: { isInDingTalk: () => true, dingTalk: { adapter: dingTalkAdapter() } },
    });
    const { navigate } = await renderShell(session);
    await settle();
    expect(ensureMock).toHaveBeenCalledTimes(1);
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it("钉钉内重新免登失败:踢回登录页", async () => {
    ensureMock.mockResolvedValue({ ok: false, error: new Error("authcode_failed") });
    const { session, onEject } = setup(async () => refused(401, "public_login_required"), {
      publicZone: { isInDingTalk: () => true, dingTalk: { adapter: dingTalkAdapter() } },
    });
    await renderShell(session);
    await settle();
    expect(ensureMock).toHaveBeenCalledTimes(1);
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
  });

  it("钉钉内没给 dingTalk:照常按凭据失效踢出(宿主的 dingTalkH5EjectOptions 接手)", async () => {
    const { session, onEject } = setup(async () => refused(401, "public_login_required"), { publicZone: { isInDingTalk: () => true } });
    await renderShell(session);
    expect(ensureMock).not.toHaveBeenCalled();
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
  });

  it("身份门插槽 renderPublicZone 接手画面", async () => {
    const { session } = setup(async () => refused(403, "remote_access_denied"), { publicZone: true });
    function Custom() {
      const state = session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: LABELS });
      return (
        <EnterpriseShellGate session={state} onLogout={() => undefined} renderPublicZone={(kind) => <p data-test-id="custom">{kind}</p>}>
          {() => null}
        </EnterpriseShellGate>
      );
    }
    view = await mount(<EasyRouterProvider router={{ navigate: vi.fn() }}><Custom /></EasyRouterProvider>);
    await settle();
    expect(query("custom")?.textContent).toBe("remote-access-denied");
  });
});

describe("外网模式开启:401 public_session_expired(与 public_login_required 同一处理)", () => {
  it("401 public_session_expired 钉钉外 →「请在钉钉中打开」,不踢回登录页", async () => {
    const { session, onEject } = setup(async () => refused(401, "public_session_expired"), { publicZone: { isInDingTalk: () => false } });
    const { navigate } = await renderShell(session);
    expect(publicZoneKind()).toBe("open-in-dingtalk");
    expect(navigate).not.toHaveBeenCalled();
    expect(onEject).not.toHaveBeenCalled();
    expect(ensureMock).not.toHaveBeenCalled();
  });

  it("401 public_session_expired 钉钉内:与 public_login_required 一样丢令牌、就地重新免登一次,成功后复查放行(不闪「请在钉钉中打开」)", async () => {
    ensureMock.mockResolvedValue({ ok: true });
    let calls = 0;
    const adapter = dingTalkAdapter();
    const { session, onEject } = setup(async () => (calls++ === 0 ? refused(401, "public_session_expired") : live({} as never)), {
      publicZone: { isInDingTalk: () => true, dingTalk: { adapter } },
    });
    await renderShell(session);
    await settle();
    expect(adapter.clearToken).toHaveBeenCalledTimes(1);
    expect(resetMock).toHaveBeenCalledTimes(1);
    expect(ensureMock).toHaveBeenCalledTimes(1);
    expect(query("public-zone-state")).toBeNull();
    expect(query("name")?.textContent).toBe("王小明");
    expect(onEject).not.toHaveBeenCalled();
  });

  it("public_session_expired 钉钉内重新免登后仍被拒:防循环窗口内不再免登,照常踢回登录页", async () => {
    ensureMock.mockResolvedValue({ ok: true });
    const first = setup(async () => refused(401, "public_session_expired"), {
      publicZone: { isInDingTalk: () => true, dingTalk: { adapter: dingTalkAdapter() } },
    });
    const { navigate } = await renderShell(first.session);
    await settle();
    expect(ensureMock).toHaveBeenCalledTimes(1);
    expect(first.onEject).toHaveBeenCalledWith({ reason: "auth" });
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it("public_session_expired 钉钉内重新免登失败:踢回登录页", async () => {
    ensureMock.mockResolvedValue({ ok: false, error: new Error("authcode_failed") });
    const { session, onEject } = setup(async () => refused(401, "public_session_expired"), {
      publicZone: { isInDingTalk: () => true, dingTalk: { adapter: dingTalkAdapter() } },
    });
    await renderShell(session);
    await settle();
    expect(ensureMock).toHaveBeenCalledTimes(1);
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
  });
});

describe("没开启外网模式的宿主不变", () => {
  it("403 remote_access_denied 照旧按不可达:画「暂时连不上服务器」", async () => {
    const { session, endLocalSession } = setup(async () => refused(403, "remote_access_denied"));
    await renderShell(session);
    expect(query("shell-unavailable")).not.toBeNull();
    expect(query("public-zone-state")).toBeNull();
    expect(endLocalSession).not.toHaveBeenCalled();
  });

  it("401 public_login_required 照旧踢回登录页,不碰钉钉会话", async () => {
    const { session, onEject } = setup(async () => refused(401, "public_login_required"));
    const { navigate } = await renderShell(session);
    expect(onEject).toHaveBeenCalledWith({ reason: "auth" });
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(ensureMock).not.toHaveBeenCalled();
    expect(query("public-zone-state")).toBeNull();
  });
});
