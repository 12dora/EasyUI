// @vitest-environment happy-dom
/**
 * 用户风险:新标签页(没有身份快照)首屏深 → 浅 → 深闪烁 —— `/auth/me` 的身份只带缺省的个人外观,
 * 全站外观(浅)先到就被写进 <html> 与 cookie,`/auth/session` 落地后才换回个人的深色。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAppearance } from "../../appearance/appearance-provider";
import { EasyRouterProvider } from "../../router";
import { mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseGeneralSettingsValue } from "../general-settings-surface";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { createEnterpriseShellSession } from "./create-shell-session";
import type { EnterpriseShellIdentityLoad, EnterpriseShellSessionIdentity, EnterpriseShellSessionSettled } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface TestIdentity extends EnterpriseShellSessionIdentity {
  name: string;
}

const LABELS = {} as EnterpriseIdentityLabels;
const GENERAL = {
  titleZh: "", titleEn: "", subtitleZh: "", subtitleEn: "", footerHtmlZh: "", footerHtmlEn: "",
  appearanceTheme: "corporate", appearanceAccent: null, appearanceColorScheme: "light", appearanceLocked: false,
} as unknown as EnterpriseGeneralSettingsValue;
const ME: TestIdentity = { accountId: "acc-1", name: "王小明", mustChangePassword: false, permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact" };
const SETTLED: EnterpriseShellSessionSettled = { permissionRequestUrl: null, tableDensity: "compact", rowSpacing: "compact", theme: "jade", colorScheme: "dark" };

let view: MountedView | null = null;
let counter = 0;

beforeEach(() => {
  Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: undefined });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  for (const name of ["data-theme", "data-accent", "data-color-scheme"]) document.documentElement.removeAttribute(name);
  document.cookie = "easy-ui-appearance=; path=/; max-age=0";
});

function Probe() {
  const { resolved } = useAppearance();
  return <span data-test-id="resolved" data-theme={resolved.theme} data-scheme={resolved.colorScheme} />;
}

function recordSchemes() {
  const seen: string[] = [];
  const original = document.documentElement.setAttribute.bind(document.documentElement);
  vi.spyOn(document.documentElement, "setAttribute").mockImplementation((name: string, value: string) => {
    if (name === "data-color-scheme") seen.push(value);
    original(name, value);
  });
  return seen;
}

function preloadDarkJade() {
  document.cookie = "easy-ui-appearance=jade.-.dark; path=/";
  document.documentElement.setAttribute("data-theme", "jade");
  document.documentElement.setAttribute("data-color-scheme", "dark");
}

function html() {
  return [document.documentElement.getAttribute("data-theme"), document.documentElement.getAttribute("data-color-scheme")];
}

function setup(sessionPromise: Promise<EnterpriseShellSessionSettled>) {
  counter += 1;
  const storageKey = `test.shell.appearance.${counter}`;
  const session = createEnterpriseShellSession<TestIdentity>({
    loadIdentity: async (): Promise<EnterpriseShellIdentityLoad<TestIdentity>> => ({ identity: ME, session: sessionPromise }),
    endLocalSession: () => undefined,
    parseSnapshot: (raw) => (raw && typeof raw === "object" ? (raw as TestIdentity) : null),
  }, { storageKey, idleTimeoutMs: 1 });
  const pendings: boolean[] = [];
  function Shell() {
    const state = session.useShellIdentity({ locale: "zh-CN", pathname: "/zh-CN/app", fallbackName: "App", identityLabels: LABELS });
    pendings.push(state.permissionUrlPending);
    if (!state.identity) return null;
    return <session.AccountPreferenceProvider identity={state.identity} locale="zh-CN" save={vi.fn()} generalSettings={GENERAL}><Probe /></session.AccountPreferenceProvider>;
  }
  return { session, storageKey, pendings, Shell };
}

async function mountShell(Shell: () => ReactNode) {
  view = await mount(<EasyRouterProvider router={{ navigate: vi.fn() }}><Shell /></EasyRouterProvider>);
  await settle();
}

const resolvedScheme = () => document.querySelector<HTMLElement>("[data-test-id=resolved]")?.dataset.scheme;

describe("外壳会话 × 个人外观", () => {
  it("新标签页:/auth/session 落定前沿用 cookie,不把全站外观写进 <html> / cookie;落定后个人深色生效,全程无浅色", async () => {
    preloadDarkJade();
    const seen = recordSchemes();
    let resolveSession: (settled: EnterpriseShellSessionSettled) => void = () => undefined;
    const { Shell } = setup(new Promise<EnterpriseShellSessionSettled>((done) => { resolveSession = done; }));
    await mountShell(Shell);
    expect(resolvedScheme()).toBe("dark");
    expect(html()).toEqual(["jade", "dark"]);
    expect(document.cookie).toContain("easy-ui-appearance=jade.-.dark");
    await act(async () => { resolveSession(SETTLED); });
    await settle();
    expect(html()).toEqual(["jade", "dark"]);
    expect(document.cookie).toContain("easy-ui-appearance=jade.-.dark");
    expect(seen).not.toContain("light");
  });

  it("/auth/session 的 Promise 被拒绝:放开 permissionUrlPending,个人外观仍沿用 cookie(缺省偏好不当作已确认)", async () => {
    preloadDarkJade();
    const seen = recordSchemes();
    const rejected = Promise.reject<EnterpriseShellSessionSettled>(new Error("session down"));
    void rejected.catch(() => undefined);
    const { Shell, pendings } = setup(rejected);
    await mountShell(Shell);
    expect(pendings[pendings.length - 1]).toBe(false);
    expect(resolvedScheme()).toBe("dark");
    expect(html()).toEqual(["jade", "dark"]);
    expect(seen).not.toContain("light");
  });

  it("同标签页快照(确认之后写下)还原的身份:个人外观视为已知,首帧就按个人外观生效", async () => {
    preloadDarkJade();
    const seen = recordSchemes();
    const { Shell, storageKey } = setup(new Promise<EnterpriseShellSessionSettled>(() => undefined));
    window.sessionStorage.setItem(storageKey, JSON.stringify({ v: 1, locale: "zh-CN", s: true, identity: { ...ME, theme: "orange", colorScheme: "dark" } }));
    await mountShell(Shell);
    expect(html()).toEqual(["orange", "dark"]);
    expect(seen).not.toContain("light");
  });

  it("确认之前写下的快照:个人外观仍未知(沿用 cookie)", async () => {
    preloadDarkJade();
    const { Shell, storageKey } = setup(new Promise<EnterpriseShellSessionSettled>(() => undefined));
    window.sessionStorage.setItem(storageKey, JSON.stringify({ v: 1, locale: "zh-CN", identity: { ...ME } }));
    await mountShell(Shell);
    expect(html()).toEqual(["jade", "dark"]);
  });
});
