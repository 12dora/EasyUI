// @vitest-environment happy-dom
/**
 * 用户风险:选了深色却没生效 / 刷新后先闪一帧浅色(cookie 没写);「跟随系统」时系统切到深色页面不跟;
 * 管理员锁定后成员还能改;外壳里再挂一层时根部那层把个人外观盖回去。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EasyUIProvider } from "../easy-ui-provider";
import { AppearanceProvider, useAppearance } from "./appearance-provider";
import { APPEARANCE_COOKIE, siteAppearanceFromSettings } from "./resolve";
import type { SiteAppearanceSettings } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SITE: SiteAppearanceSettings = { theme: "corporate", accent: null, colorScheme: "light", locked: false };

let view: MountedView | null = null;
let systemDark = false;
const mediaListeners = new Set<() => void>();

function installMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      get matches() { return systemDark && query.includes("dark"); },
      media: query,
      addEventListener: (_type: string, listener: () => void) => mediaListeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => mediaListeners.delete(listener),
    }),
  });
}

function root() {
  return document.documentElement;
}

function cookieValue(): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${APPEARANCE_COOKIE}=([^;]*)`));
  return match ? decodeURIComponent(match[1] ?? "") : null;
}

function Probe() {
  const { resolved, locked, saving, setUser } = useAppearance();
  return (
    <button
      type="button"
      data-test-id="probe"
      data-theme={resolved.theme}
      data-scheme={resolved.colorScheme}
      data-locked={String(locked)}
      data-saving={String(saving)}
      onClick={() => setUser({ theme: "jade" })}
    />
  );
}

beforeEach(() => {
  systemDark = false;
  mediaListeners.clear();
  installMatchMedia();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  for (const name of ["data-theme", "data-accent", "data-color-scheme"]) root().removeAttribute(name);
  root().style.colorScheme = "";
  document.cookie = `${APPEARANCE_COOKIE}=; path=/; max-age=0`;
});

describe("AppearanceProvider", () => {
  it("写 <html> 属性与 cookie", async () => {
    view = await mount(<AppearanceProvider site={SITE} user={{ accent: "rouge", colorScheme: "dark" }}><Probe /></AppearanceProvider>);
    expect([root().getAttribute("data-theme"), root().getAttribute("data-accent"), root().getAttribute("data-color-scheme"), root().style.colorScheme]).toEqual(["corporate", "rouge", "dark", "dark"]);
    expect(cookieValue()).toBe("corporate.rouge.dark");
  });

  it("跟随系统:系统切换时属性跟着变,cookie 仍存 system", async () => {
    view = await mount(<AppearanceProvider site={{ ...SITE, colorScheme: "system" }}><Probe /></AppearanceProvider>);
    expect(root().getAttribute("data-color-scheme")).toBe("light");
    expect(mediaListeners.size).toBeGreaterThan(0);
    systemDark = true;
    await act(async () => { for (const listener of [...mediaListeners]) listener(); });
    expect(root().getAttribute("data-color-scheme")).toBe("dark");
    expect(byTestId(view.host, "probe").dataset.scheme).toBe("dark");
    expect(cookieValue()).toBe("corporate.-.system");
  });

  it("锁定:个人偏好不生效,setUser 不调用写回", async () => {
    const onUserChange = vi.fn();
    view = await mount(<AppearanceProvider site={{ ...SITE, locked: true }} user={{ theme: "orange" }} onUserChange={onUserChange}><Probe /></AppearanceProvider>);
    const probe = byTestId(view.host, "probe");
    expect([probe.dataset.theme, probe.dataset.locked]).toEqual(["corporate", "true"]);
    await click(probe);
    expect(onUserChange).not.toHaveBeenCalled();
    expect(root().getAttribute("data-theme")).toBe("corporate");
  });

  it("乐观改个人偏好:写回期间 saving,失败撤回", async () => {
    let reject: (cause: unknown) => void = () => undefined;
    const onUserChange = vi.fn(() => new Promise((_ok, fail) => { reject = fail; }));
    const user = { theme: "site" as const };
    view = await mount(<AppearanceProvider site={SITE} user={user} onUserChange={onUserChange}><Probe /></AppearanceProvider>);
    await click(byTestId(view.host, "probe"));
    expect(onUserChange).toHaveBeenCalledWith({ theme: "jade" });
    expect(byTestId(view.host, "probe").dataset.theme).toBe("jade");
    expect(byTestId(view.host, "probe").dataset.saving).toBe("true");
    expect(root().getAttribute("data-theme")).toBe("jade");
    reject(new Error("offline"));
    await settle();
    expect(byTestId(view.host, "probe").dataset.theme).toBe("corporate");
    expect(root().getAttribute("data-theme")).toBe("corporate");
  });

  it("嵌套:里层(外壳)的生效值盖过根部,卸载时交还", async () => {
    const tree = (inner: boolean) => (
      <EasyUIProvider appearance={{ site: SITE }}>
        {inner ? <AppearanceProvider user={{ theme: "orange", colorScheme: "dark" }}><Probe /></AppearanceProvider> : <Probe />}
      </EasyUIProvider>
    );
    view = await mount(tree(true));
    expect([root().getAttribute("data-theme"), root().getAttribute("data-color-scheme")]).toEqual(["orange", "dark"]);
    expect(cookieValue()).toBe("orange.-.dark");
    await view.rerender(tree(false));
    expect([root().getAttribute("data-theme"), root().getAttribute("data-color-scheme")]).toEqual(["corporate", "light"]);
    expect(cookieValue()).toBe("corporate.-.light");
  });

  it("全站外观未知(根部不给 site):不动引导脚本画好的属性与 cookie,resolved 取 cookie;site 到了再生效", async () => {
    document.cookie = `${APPEARANCE_COOKIE}=jade.-.dark; path=/`;
    root().setAttribute("data-theme", "jade");
    root().setAttribute("data-color-scheme", "dark");
    const tree = (site?: SiteAppearanceSettings) => <EasyUIProvider appearance={{ site }}><Probe /></EasyUIProvider>;
    view = await mount(tree());
    expect([root().getAttribute("data-theme"), root().getAttribute("data-color-scheme")]).toEqual(["jade", "dark"]);
    expect(cookieValue()).toBe("jade.-.dark");
    expect([byTestId(view.host, "probe").dataset.theme, byTestId(view.host, "probe").dataset.scheme]).toEqual(["jade", "dark"]);
    await view.rerender(tree(SITE));
    expect([root().getAttribute("data-theme"), root().getAttribute("data-color-scheme")]).toEqual(["corporate", "light"]);
    expect(cookieValue()).toBe("corporate.-.light");
  });

  it("乐观值按键撤回:先改的失败不抹掉后改的(仍在途)", async () => {
    const calls: { patch: unknown; reject: (cause: unknown) => void }[] = [];
    const onUserChange = vi.fn((patch: unknown) => new Promise((_ok, fail) => { calls.push({ patch, reject: fail }); }));
    function TwoKeys() {
      const { resolved, setUser } = useAppearance();
      return (
        <>
          <button type="button" data-test-id="theme" data-theme={resolved.theme} data-scheme={resolved.colorScheme} onClick={() => setUser({ theme: "jade" })} />
          <button type="button" data-test-id="dark" onClick={() => setUser({ colorScheme: "dark" })} />
        </>
      );
    }
    view = await mount(<AppearanceProvider site={SITE} user={{}} onUserChange={onUserChange}><TwoKeys /></AppearanceProvider>);
    await click(byTestId(view.host, "theme"));
    await click(byTestId(view.host, "dark"));
    calls[0].reject(new Error("offline"));
    await settle();
    const probe = byTestId(view.host, "theme");
    expect([probe.dataset.theme, probe.dataset.scheme]).toEqual(["corporate", "dark"]);
    expect(root().getAttribute("data-color-scheme")).toBe("dark");
  });

  it("没有 Provider:useAppearance 返回缺省外观", async () => {
    view = await mount(<Probe />);
    expect(byTestId(view.host, "probe").dataset.theme).toBe("navy");
    expect(root().hasAttribute("data-color-scheme")).toBe(false);
  });
});

describe("AppearanceProvider:未知与待定", () => {
  function preload() {
    document.cookie = `${APPEARANCE_COOKIE}=jade.-.dark; path=/`;
    root().setAttribute("data-theme", "jade");
    root().setAttribute("data-color-scheme", "dark");
  }

  it("site={siteAppearanceFromSettings(设置未读到)}:不写 <html> 与 cookie;读到后才生效", async () => {
    preload();
    const tree = (settings: Parameters<typeof siteAppearanceFromSettings>[0]) => (
      <AppearanceProvider site={siteAppearanceFromSettings(settings)}><Probe /></AppearanceProvider>
    );
    view = await mount(tree(null));
    expect([root().getAttribute("data-theme"), root().getAttribute("data-color-scheme")]).toEqual(["jade", "dark"]);
    expect(cookieValue()).toBe("jade.-.dark");
    expect([byTestId(view.host, "probe").dataset.theme, byTestId(view.host, "probe").dataset.scheme]).toEqual(["jade", "dark"]);
    await view.rerender(tree({ appearanceTheme: "corporate", appearanceColorScheme: "light" }));
    expect([root().getAttribute("data-theme"), root().getAttribute("data-color-scheme")]).toEqual(["corporate", "light"]);
    expect(cookieValue()).toBe("corporate.-.light");
  });

  it("读到设置但没有外观字段(老后端,site=null):按全站缺省写", async () => {
    preload();
    view = await mount(<AppearanceProvider site={siteAppearanceFromSettings({})}><Probe /></AppearanceProvider>);
    expect(root().hasAttribute("data-theme")).toBe(false);
    expect(root().getAttribute("data-color-scheme")).toBe("light");
    expect(cookieValue()).toBe("navy.-.light");
  });

  it("userPending:全站已知也不写,resolved 取 cookie;落定后按全站 × 个人生效", async () => {
    preload();
    const tree = (pending: boolean) => <AppearanceProvider site={SITE} user={{ colorScheme: "dark" }} userPending={pending}><Probe /></AppearanceProvider>;
    view = await mount(tree(true));
    expect([root().getAttribute("data-theme"), root().getAttribute("data-color-scheme")]).toEqual(["jade", "dark"]);
    expect(cookieValue()).toBe("jade.-.dark");
    expect([byTestId(view.host, "probe").dataset.theme, byTestId(view.host, "probe").dataset.scheme]).toEqual(["jade", "dark"]);
    await view.rerender(tree(false));
    expect([root().getAttribute("data-theme"), root().getAttribute("data-color-scheme")]).toEqual(["corporate", "dark"]);
    expect(cookieValue()).toBe("corporate.-.dark");
  });

  it("嵌套里层 userPending:占位,外层(根部已知全站)也不写;落定后里层的值生效", async () => {
    preload();
    const tree = (pending: boolean) => (
      <EasyUIProvider appearance={{ site: SITE }}>
        <AppearanceProvider user={{ theme: "orange" }} userPending={pending}><Probe /></AppearanceProvider>
      </EasyUIProvider>
    );
    view = await mount(tree(true));
    expect([root().getAttribute("data-theme"), root().getAttribute("data-color-scheme")]).toEqual(["jade", "dark"]);
    expect(cookieValue()).toBe("jade.-.dark");
    await view.rerender(tree(false));
    expect(root().getAttribute("data-theme")).toBe("orange");
    expect(cookieValue()).toBe("orange.-.light");
  });
});

