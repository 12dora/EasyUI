// @vitest-environment happy-dom
/**
 * 用户风险:外壳 v2 把桌面顶栏拿掉了 —— 品牌进侧栏头部、用户区进侧栏底部、页脚进主滚动区末尾;
 * 手机保持原来的 48px 顶栏 + 抽屉。落点一旦错位,用户会在桌面上看到两份头像 / 通知(两套弹层同时订阅),
 * 或者手机上页脚、用户区整条消失。这些都没有报错信号,所以逐条钉住:
 * 手机 / 桌面各自只挂一份用户区、页脚的两个落点、覆盖层不随内容滚动、`showFooter={false}` 两处都关。
 */
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EnterpriseAppFrame } from "../enterprise/app-frame";
import { createEnterpriseLabelCatalog } from "../enterprise/label-catalog";
import { PHONE_MEDIA_QUERY } from "../primitives/use-media-query";
import { AppShell, type AppShellLabels, type AppShellNav, type ShellActionsPlacement } from "./AppShell";
import type { NavModel, RenderNavLink } from "./nav-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

/** matchMedia 桩:`phone` 为真时只有手机断点命中,其余查询(窄屏、减弱动效、hover)一律不命中。 */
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

const model: NavModel = {
  groups: [
    {
      key: "main",
      nodes: [{ kind: "link", link: { key: "home", label: "工作台", href: "/app", active: true, testId: "nav-home" } }],
    },
  ],
};

const renderLink: RenderNavLink = ({ href, className, testId, onNavigate, children }) => (
  <a href={href} className={className} data-test-id={testId} onClick={onNavigate}>
    {children}
  </a>
);

const nav: AppShellNav = {
  model,
  openPanelId: null,
  onOpenPanel: () => undefined,
  onBack: () => undefined,
  renderLink,
  pathKey: "/app",
};

const labels: AppShellLabels = {
  navLabel: "主导航",
  menu: "菜单",
  close: "关闭",
  backToMain: "返回主菜单",
  collapseSidebar: "收起侧栏",
  expandSidebar: "展开侧栏",
  loading: "加载中",
};

function renderActionsSpy() {
  return vi.fn((placement: ShellActionsPlacement) => <span data-test-id={`actions-${placement}`}>用户区</span>);
}

const brand = <span data-test-id="brand">品牌</span>;

function phoneTopbar(host: HTMLElement): HTMLElement {
  return byTestId(host, "app-shell-phone-topbar");
}

function sidebar(host: HTMLElement): HTMLElement {
  return byTestId(host, "app-shell-sidebar");
}

describe("AppShell 用户区与品牌的落点", () => {
  it("桌面:用户区只交给侧栏(sidebar / rail),品牌只在侧栏头部,手机顶栏里没有品牌和用户区", async () => {
    installViewport(false);
    const renderActions = renderActionsSpy();
    view = await mount(
      <AppShell testId="app-shell" brand={brand} renderActions={renderActions} nav={nav} labels={labels}>
        <p>内容</p>
      </AppShell>,
    );
    const placements = renderActions.mock.calls.map(([placement]) => placement);
    expect(placements.length).toBeGreaterThan(0);
    expect(placements).not.toContain("topbar");
    for (const placement of placements) expect(["sidebar", "rail"]).toContain(placement);
    expect(sidebar(view.host).querySelector("[data-test-id='brand']")).not.toBeNull();
    // 品牌只挂一份:隐藏的手机顶栏里不能再留一份(E2E 严格模式按文本定位会命中两次)。
    expect(view.host.querySelectorAll("[data-test-id='brand']")).toHaveLength(1);
    expect(sidebar(view.host).querySelector("[data-test-id^='actions-']")).not.toBeNull();
    // 顶栏包裹层仍在(SSR 首帧手机也要有顶栏),但只在 md 以下显示、且不带用户区。
    const topbar = phoneTopbar(view.host);
    expect(topbar.className.split(/\s+/)).toContain("md:hidden");
    expect(topbar.querySelector("[data-test-id^='actions-']")).toBeNull();
    expect(topbar.querySelector("[data-test-id='brand']")).toBeNull();
  });

  it("手机:用户区只挂在顶栏,汉堡按钮排在品牌之前,侧栏里没有品牌和用户区", async () => {
    installViewport(true);
    const renderActions = renderActionsSpy();
    view = await mount(
      <AppShell testId="app-shell" brand={brand} renderActions={renderActions} nav={nav} labels={labels}>
        <p>内容</p>
      </AppShell>,
    );
    const placements = new Set(renderActions.mock.calls.map(([placement]) => placement));
    expect([...placements]).toEqual(["topbar"]);
    const topbar = phoneTopbar(view.host);
    expect(topbar.querySelector("[data-test-id='actions-topbar']")).not.toBeNull();
    expect(topbar.querySelector("[data-test-id='app-shell-topbar']")).not.toBeNull();
    const trigger = byTestId(topbar, "app-shell-mobile-nav-trigger");
    expect(trigger.nextElementSibling?.getAttribute("data-test-id")).toBe("brand");
    expect(sidebar(view.host).querySelector("[data-test-id^='actions-']")).toBeNull();
    // 品牌只挂一份:侧栏在手机上隐藏,头部不再带品牌。
    expect(view.host.querySelectorAll("[data-test-id='brand']")).toHaveLength(1);
    expect(sidebar(view.host).querySelector("[data-test-id='brand']")).toBeNull();
  });

  it("水合前(SSR)品牌两处各一份:手机首屏顶栏也有品牌,由 md:hidden / hidden md:flex 只露出一份", () => {
    installViewport(false);
    const host = document.createElement("div");
    host.innerHTML = renderToString(
      <AppShell testId="app-shell" brand={brand} renderActions={renderActionsSpy()} nav={nav} labels={labels}>
        <p>内容</p>
      </AppShell>,
    );
    expect(host.querySelectorAll("[data-test-id='brand']")).toHaveLength(2);
    expect(phoneTopbar(host).querySelector("[data-test-id='brand']")).not.toBeNull();
    expect(sidebar(host).querySelector("[data-test-id='brand']")).not.toBeNull();
    // 用户区不跟着翻倍:水合前只有侧栏那份
    expect(phoneTopbar(host).querySelector("[data-test-id^='actions-']")).toBeNull();
  });
});

describe("AppShell 页脚", () => {
  it("桌面:页脚排在 <main> 滚动内容末尾,内容包裹层 flex-1,页脚用变量出血到 main 边缘", async () => {
    installViewport(false);
    view = await mount(
      <AppShell testId="app-shell" brand={brand} nav={nav} labels={labels} footer={<span data-test-id="footer-text">© 示例</span>}>
        <p>内容</p>
      </AppShell>,
    );
    const main = view.host.querySelector("main") as HTMLElement;
    const footer = byTestId(view.host, "app-shell-footer");
    expect(footer.parentElement).toBe(main);
    expect(main.lastElementChild).toBe(footer);
    expect(footer.contains(byTestId(view.host, "footer-text"))).toBe(true);
    const footerClasses = footer.className.split(/\s+/);
    expect(footerClasses).toEqual(expect.arrayContaining(["hidden", "md:block", "shrink-0"]));
    expect(footerClasses).toContain("mx-[calc(var(--app-shell-main-px)*-1)]");
    expect(footerClasses).toContain("mb-[calc(var(--app-shell-main-pb)*-1)]");
    // 悬浮的 RecordNavigator 滚到底时要让开版权页脚。
    expect(footer.getAttribute("data-easy-float-avoid")).toBe("true");
    const content = byTestId(view.host, "app-shell-content");
    expect(content.parentElement).toBe(main);
    expect(content.className.split(/\s+/)).toContain("flex-1");
    expect(main.className.split(/\s+/)).toEqual(expect.arrayContaining(["flex", "flex-col", "overflow-y-auto"]));
  });

  it("手机:主区不渲染页脚,drawerFooter 落在抽屉底部", async () => {
    installViewport(true);
    view = await mount(
      <AppShell testId="app-shell"
        brand={brand}
        nav={nav}
        labels={labels}
        footer={<span data-test-id="footer-text">© 示例</span>}
        drawerFooter={<span data-test-id="drawer-footer-text">© 示例</span>}
      >
        <p>内容</p>
      </AppShell>,
    );
    expect(view.host.querySelector("[data-test-id='app-shell-footer']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='footer-text']")).toBeNull();
    await click(byTestId(view.host, "app-shell-mobile-nav-trigger"));
    const drawerFooter = byTestId(document.body, "app-shell-mobile-nav-footer");
    expect(drawerFooter.querySelector("[data-test-id='drawer-footer-text']")).not.toBeNull();
  });

  it("不传 footer 时 <main> 里只有内容包裹层", async () => {
    installViewport(false);
    view = await mount(
      <AppShell testId="app-shell" brand={brand} nav={nav} labels={labels}>
        <p>内容</p>
      </AppShell>,
    );
    const main = view.host.querySelector("main") as HTMLElement;
    expect(main.children).toHaveLength(1);
    expect(main.firstElementChild?.getAttribute("data-test-id")).toBe("app-shell-content");
  });
});

describe("AppShell 工作区与覆盖层", () => {
  it("<main> 是工作区容器,mainRef 拿到同一个节点", async () => {
    installViewport(false);
    const mainRef = { current: null as HTMLElement | null };
    view = await mount(
      <AppShell testId="app-shell" brand={brand} nav={nav} labels={labels} mainRef={mainRef} mainClassName="extra-main">
        <p>内容</p>
      </AppShell>,
    );
    const main = view.host.querySelector("main") as HTMLElement;
    expect(main.className.split(/\s+/)).toEqual(expect.arrayContaining(["easy-workspace", "extra-main", "bg-paper-deep", "flex-1"]));
    expect(mainRef.current).toBe(main);
  });

  it("mainOverlay 是 <main> 的兄弟层(absolute inset-0),不随内容滚动", async () => {
    installViewport(false);
    view = await mount(
      <AppShell testId="app-shell" brand={brand} nav={nav} labels={labels} mainOverlay={<div data-test-id="route-overlay" />}>
        <p>内容</p>
      </AppShell>,
    );
    const main = view.host.querySelector("main") as HTMLElement;
    const layer = byTestId(view.host, "app-shell-main-overlay");
    expect(main.contains(layer)).toBe(false);
    expect(layer.parentElement).toBe(main.parentElement);
    expect(layer.className.split(/\s+/)).toEqual(expect.arrayContaining(["absolute", "inset-0"]));
    expect((main.parentElement as HTMLElement).className.split(/\s+/)).toContain("relative");
    expect(layer.querySelector("[data-test-id='route-overlay']")).not.toBeNull();
  });

  it("busy 只给 <main> 挂 aria-busy,不驱动进度条", async () => {
    installViewport(false);
    view = await mount(
      <EnterpriseAppFrame testId="app-shell" brand={brand} nav={nav} labels={labels} busy footer={<span />}>
        <p>内容</p>
      </EnterpriseAppFrame>,
    );
    expect(view.host.querySelector("main")?.getAttribute("aria-busy")).toBe("true");
    expect(byTestId(view.host, "app-shell-progress").dataset.state).toBe("idle");
  });

  it("不传 mainOverlay 时不渲染覆盖层", async () => {
    installViewport(false);
    view = await mount(
      <AppShell testId="app-shell" brand={brand} nav={nav} labels={labels}>
        <p>内容</p>
      </AppShell>,
    );
    expect(view.host.querySelector("[data-test-id='app-shell-main-overlay']")).toBeNull();
  });
});

describe("EnterpriseAppFrame showFooter", () => {
  function frame(showFooter?: boolean) {
    return (
      <EnterpriseAppFrame testId="app-shell"
        brand={brand}
        nav={nav}
        labels={labels}
        showFooter={showFooter}
        footer={<span data-test-id="footer-text">© 示例</span>}
        drawerFooter={<span data-test-id="drawer-footer-text">© 示例</span>}
      >
        <p>内容</p>
      </EnterpriseAppFrame>
    );
  }

  it("showFooter={false}:桌面不渲染页脚与包裹层", async () => {
    installViewport(false);
    view = await mount(frame(false));
    expect(view.host.querySelector("[data-test-id='app-shell-footer']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='footer-text']")).toBeNull();
    expect(view.host.textContent).toContain("内容");
  });

  it("showFooter={false}:手机抽屉底部也没有页脚", async () => {
    installViewport(true);
    view = await mount(frame(false));
    await click(byTestId(view.host, "app-shell-mobile-nav-trigger"));
    byTestId(document.body, "app-shell-mobile-nav-drawer");
    expect(document.body.querySelector("[data-test-id='app-shell-mobile-nav-footer']")).toBeNull();
  });

  it("默认保留桌面页脚", async () => {
    installViewport(false);
    view = await mount(frame());
    expect(byTestId(view.host, "app-shell-footer").querySelector("[data-test-id='footer-text']")).not.toBeNull();
  });
});

describe("侧栏收起 / 展开文案", () => {
  it("label catalog 的 navigation 段两种语言都有新键", () => {
    const zh = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" }).navigation;
    const en = createEnterpriseLabelCatalog("en", { appName: "Test", appDescription: "Test" }).navigation;
    expect(zh.collapseSidebar).toBe("收起侧栏");
    expect(zh.expandSidebar).toBe("展开侧栏");
    expect(en.collapseSidebar).toBe("Collapse sidebar");
    expect(en.expandSidebar).toBe("Expand sidebar");
  });
});
