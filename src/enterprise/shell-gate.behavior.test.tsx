// @vitest-environment happy-dom
/**
 * 用户风险:身份未就绪时业务页面提前挂载(拿着空身份发请求)、停用 / 零授权时看到的是空工作台,
 * 或者冷启动连不上服务器时整页的重试与返回登录没接上。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "./behavior-test-utils";
import { EnterpriseShellGate } from "./shell-gate";
import type { EnterpriseShellSessionIdentity } from "./shell-session/types";
import type { EnterpriseShellIdentityState } from "./shell-session/use-shell-identity";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
  email: string | null;
  avatarUrl: string | null;
  appAccessState: string;
  isLocalSuperadmin: boolean;
  canWork: boolean;
}

function identity(overrides: Partial<TestIdentity> = {}): TestIdentity {
  return {
    accountId: "u1",
    mustChangePassword: false,
    permissionRequestUrl: "https://example.com/apply",
    tableDensity: "compact",
    rowSpacing: "compact",
    name: "王小明",
    email: "alice@example.com",
    avatarUrl: null,
    appAccessState: "active",
    isLocalSuperadmin: false,
    canWork: true,
    ...overrides,
  };
}

function session(value: TestIdentity | null, extra: Partial<EnterpriseShellIdentityState<TestIdentity>> = {}): EnterpriseShellIdentityState<TestIdentity> {
  return { identity: value, permissionUrlPending: false, refreshIdentity: () => Promise.resolve(), unavailable: null, ...extra };
}

const hasBusinessAccess = (value: TestIdentity) => value.canWork;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function has(testId: string): boolean {
  return view?.host.querySelector(`[data-test-id='${testId}']`) != null;
}

describe("EnterpriseShellGate", () => {
  it("身份未就绪画骨架,不挂载子树;就绪后才挂载", async () => {
    const children = vi.fn((value: TestIdentity) => <p data-test-id="app">{value.name}</p>);
    view = await mount(<EnterpriseShellGate session={session(null)} onLogout={() => undefined}>{children}</EnterpriseShellGate>);
    expect(has("shell-pending")).toBe(true);
    expect(children).not.toHaveBeenCalled();
    await view.rerender(<EnterpriseShellGate session={session(identity())} onLogout={() => undefined}>{children}</EnterpriseShellGate>);
    expect(byTestId(view.host, "app").textContent).toBe("王小明");
    expect(has("shell-pending")).toBe(false);
  });

  it("缺省不可达页接上重试与返回登录", async () => {
    const retry = vi.fn(() => Promise.resolve());
    const onSignOut = vi.fn();
    view = await mount(
      <EnterpriseShellGate session={session(null, { unavailable: { cause: null, retry } })} onSignOut={onSignOut} onLogout={() => undefined}>
        {() => <p data-test-id="app" />}
      </EnterpriseShellGate>,
    );
    await click(byTestId(view.host, "shell-unavailable-retry"));
    await settle();
    expect(retry).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "shell-unavailable-sign-out"));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(has("app")).toBe(false);
  });

  it("不给 onSignOut 时不可达页没有返回登录", async () => {
    view = await mount(
      <EnterpriseShellGate session={session(null, { unavailable: { cause: null, retry: () => Promise.resolve() } })} onLogout={() => undefined}>
        {() => null}
      </EnterpriseShellGate>,
    );
    expect(has("shell-unavailable-retry")).toBe(true);
    expect(has("shell-unavailable-sign-out")).toBe(false);
  });

  it("缺省停用页:徽章、目录文案,重新检查走 refreshIdentity,退出走 onLogout", async () => {
    const refreshIdentity = vi.fn(() => Promise.resolve());
    const onLogout = vi.fn();
    view = await mount(
      <EnterpriseShellGate session={session(identity({ appAccessState: "disabled" }), { refreshIdentity })} onLogout={onLogout} recheckOnFocus={false} hasBusinessAccess={hasBusinessAccess}>
        {() => <p data-test-id="app" />}
      </EnterpriseShellGate>,
    );
    const page = byTestId(view.host, "app-access-state");
    expect(page.getAttribute("data-state")).toBe("disabled");
    expect(page.querySelector("h1")?.textContent).toBe("该应用已被管理员停用");
    expect(page.textContent).toContain("alice@example.com");
    await click(byTestId(view.host, "app-access-state-recheck"));
    await settle();
    expect(refreshIdentity).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "app-access-state-logout"));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(has("app")).toBe(false);
  });

  it("缺省引导页:申请地址来自身份,英文与逐键覆盖", async () => {
    view = await mount(
      <EnterpriseShellGate
        session={session(identity({ canWork: false }))}
        locale="en"
        onLogout={() => undefined}
        recheckOnFocus={false}
        hasBusinessAccess={hasBusinessAccess}
        labels={{ onboarding: { requestAccess: "Ask for access" } }}
      >
        {() => <p data-test-id="app" />}
      </EnterpriseShellGate>,
    );
    const request = byTestId(view.host, "permission-onboarding-request");
    expect(request.getAttribute("href")).toBe("https://example.com/apply");
    expect(request.textContent).toBe("Ask for access");
    expect(byTestId(view.host, "permission-onboarding-logout").textContent).toBe("Sign out");
    expect(has("app")).toBe(false);
  });

  it("插槽替换缺省页面", async () => {
    const value = identity({ appAccessState: "credential_invalid" });
    view = await mount(
      <EnterpriseShellGate
        session={session(value)}
        onLogout={() => undefined}
        renderAppDisabled={(current, state) => <p data-test-id="custom-blocked">{`${current.name}:${state}`}</p>}
      >
        {() => <p data-test-id="app" />}
      </EnterpriseShellGate>,
    );
    expect(byTestId(view.host, "custom-blocked").textContent).toBe("王小明:credential_invalid");
    expect(has("app-access-state")).toBe(false);
    await view.rerender(
      <EnterpriseShellGate session={session(null)} onLogout={() => undefined} renderPending={() => <p data-test-id="custom-pending" />}>
        {() => <p data-test-id="app" />}
      </EnterpriseShellGate>,
    );
    expect(has("custom-pending")).toBe(true);
    expect(has("shell-pending")).toBe(false);
  });

  it("改密页缺省直接画子树;给了插槽用插槽", async () => {
    const value = identity({ mustChangePassword: true });
    view = await mount(<EnterpriseShellGate session={session(value)} onLogout={() => undefined}>{() => <p data-test-id="app" />}</EnterpriseShellGate>);
    expect(has("app")).toBe(true);
    await view.rerender(
      <EnterpriseShellGate session={session(value)} onLogout={() => undefined} renderPasswordChange={(current) => <section data-test-id="public-shell">{current.name}</section>}>
        {() => <p data-test-id="app" />}
      </EnterpriseShellGate>,
    );
    expect(byTestId(view.host, "public-shell").textContent).toBe("王小明");
    expect(has("app")).toBe(false);
  });

  it("关掉引导判定(考试 / 打印 / H5)时零授权也放行", async () => {
    view = await mount(
      <EnterpriseShellGate session={session(identity({ canWork: false }))} onLogout={() => undefined} hasBusinessAccess={hasBusinessAccess} gates={{ onboarding: false }}>
        {() => <p data-test-id="app" />}
      </EnterpriseShellGate>,
    );
    expect(has("app")).toBe(true);
    expect(has("permission-onboarding")).toBe(false);
  });
});

describe("EnterpriseShellGate wrapIdentityPage", () => {
  it("wrapIdentityPage 包住缺省引导页与停用页(含 credential_invalid),拿到当前身份", async () => {
    const wrap = (current: TestIdentity, page: ReactNode) => <div data-test-id="site-wrap" data-name={current.name}>{page}</div>;
    const render = (value: TestIdentity) => (
      <EnterpriseShellGate session={session(value)} onLogout={() => undefined} recheckOnFocus={false} hasBusinessAccess={hasBusinessAccess} wrapIdentityPage={wrap}>
        {() => <p data-test-id="app" />}
      </EnterpriseShellGate>
    );
    view = await mount(render(identity({ canWork: false })));
    const wrapper = byTestId(view.host, "site-wrap");
    expect(wrapper.dataset.name).toBe("王小明");
    expect(wrapper.querySelector("[data-test-id='permission-onboarding']")).not.toBeNull();
    for (const appAccessState of ["disabled", "credential_invalid"]) {
      await view.rerender(render(identity({ appAccessState })));
      expect(view.host.querySelectorAll("[data-test-id='site-wrap']")).toHaveLength(1);
      expect(byTestId(view.host, "site-wrap").querySelector(`[data-test-id='app-access-state'][data-state='${appAccessState}']`)).not.toBeNull();
    }
  });

  it("wrapIdentityPage 也包插槽画的页;不可达、加载中、改密页与放行内容不包", async () => {
    const wrap = (_: TestIdentity, page: ReactNode) => <div data-test-id="site-wrap">{page}</div>;
    const gate = (state: EnterpriseShellIdentityState<TestIdentity>) => (
      <EnterpriseShellGate
        session={state}
        onLogout={() => undefined}
        hasBusinessAccess={hasBusinessAccess}
        wrapIdentityPage={wrap}
        renderOnboarding={() => <p data-test-id="custom-onboarding" />}
        renderAppDisabled={() => <p data-test-id="custom-blocked" />}
      >
        {() => <p data-test-id="app" />}
      </EnterpriseShellGate>
    );
    view = await mount(gate(session(identity({ canWork: false }))));
    expect(byTestId(view.host, "site-wrap").querySelector("[data-test-id='custom-onboarding']")).not.toBeNull();
    await view.rerender(gate(session(identity({ appAccessState: "disabled" }))));
    expect(byTestId(view.host, "site-wrap").querySelector("[data-test-id='custom-blocked']")).not.toBeNull();
    const unwrapped: EnterpriseShellIdentityState<TestIdentity>[] = [
      session(null, { unavailable: { cause: null, retry: () => Promise.resolve() } }),
      session(null),
      session(identity({ mustChangePassword: true })),
      session(identity()),
    ];
    for (const state of unwrapped) {
      await view.rerender(gate(state));
      expect(has("site-wrap")).toBe(false);
    }
    expect(has("app")).toBe(true);
  });
});
