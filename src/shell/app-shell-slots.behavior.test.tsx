// @vitest-environment happy-dom
/**
 * 用户风险:宿主为了在测试里换掉侧栏 / 顶栏只能 `vi.mock` EasyUI 内部文件路径,文件一挪测试就静默失效;
 * 侧栏页脚多放一行(演示身份切换)时只能写 :has() 选择器去改内部类的高度。
 * `components` 槽与 `sidebarFooterRows` 把这两件事收进公开 API。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PHONE_MEDIA_QUERY } from "../primitives/use-media-query";
import { AppShell, type AppShellLabels, type AppShellNav } from "./AppShell";
import { SIDEBAR_FOOTER_ROWS_VAR, sidebarFooterRowsStyle } from "./app-shell-slots";
import type { MobileNavProps } from "./MobileNav";
import { Sidebar, type SidebarProps } from "./Sidebar";
import type { TopbarProps } from "./Topbar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

function installViewport(phone: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: phone && query === PHONE_MEDIA_QUERY,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

const nav: AppShellNav = {
  model: { groups: [{ key: "main", nodes: [{ kind: "link", link: { key: "home", label: "工作台", href: "/app", active: true } }] }] },
  openPanelId: null,
  onOpenPanel: () => undefined,
  onBack: () => undefined,
  renderLink: ({ href, className, children }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
  pathKey: "/app",
};

const labels: AppShellLabels = {
  navLabel: "主导航",
  menu: "菜单",
  close: "关闭",
  backToMain: "返回主菜单",
  collapseSidebar: "收起侧栏",
  expandSidebar: "展开侧栏",
};

function StubSidebar(props: SidebarProps) {
  return <aside data-test-id="stub-sidebar">{props.labels?.navLabel}</aside>;
}

function StubTopbar(props: TopbarProps) {
  return (
    <header data-test-id="stub-topbar">
      {props.leading}
      {props.brand}
    </header>
  );
}

function StubMobileNav(props: MobileNavProps) {
  return <button type="button" data-test-id="stub-mobile-nav">{props.labels?.menu}</button>;
}

describe("AppShell components 槽", () => {
  it("桌面:Sidebar 槽替换内置侧栏,收到同一份 props", async () => {
    installViewport(false);
    view = await mount(
      <AppShell testId="app-shell" brand="品牌" nav={nav} labels={labels} components={{ Sidebar: StubSidebar }}>
        <p>内容</p>
      </AppShell>,
    );
    expect(view.host.querySelector("[data-test-id='stub-sidebar']")?.textContent).toBe("主导航");
    expect(view.host.querySelector("[data-test-id='app-shell-sidebar']")).toBeNull();
  });

  it("手机:Topbar 与 MobileNav 槽各自替换", async () => {
    installViewport(true);
    view = await mount(
      <AppShell testId="app-shell" brand="品牌" nav={nav} labels={labels} components={{ Topbar: StubTopbar, MobileNav: StubMobileNav }}>
        <p>内容</p>
      </AppShell>,
    );
    const topbar = view.host.querySelector("[data-test-id='stub-topbar']");
    expect(topbar?.querySelector("[data-test-id='stub-mobile-nav']")?.textContent).toBe("菜单");
    expect(topbar?.textContent).toContain("品牌");
  });

  it("包装内置组件:宿主可以在槽里再渲染 Sidebar 本体", async () => {
    installViewport(false);
    const Wrapped = (props: SidebarProps) => (
      <div data-test-id="wrapped-sidebar">
        <Sidebar {...props} />
      </div>
    );
    view = await mount(
      <AppShell testId="app-shell" brand="品牌" nav={nav} labels={labels} components={{ Sidebar: Wrapped }}>
        <p>内容</p>
      </AppShell>,
    );
    expect(view.host.querySelector("[data-test-id='wrapped-sidebar'] [data-test-id='app-shell-sidebar']")).not.toBeNull();
  });
});

describe("sidebarFooterRows", () => {
  it("一行(默认)不写变量,两行写到外壳根节点", () => {
    expect(sidebarFooterRowsStyle(undefined)).toBeUndefined();
    expect(sidebarFooterRowsStyle(1)).toBeUndefined();
    expect(sidebarFooterRowsStyle(2)).toEqual({ [SIDEBAR_FOOTER_ROWS_VAR]: "2" });
  });
});
