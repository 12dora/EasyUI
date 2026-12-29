// @vitest-environment happy-dom
/**
 * 用户风险:每次点导航,`pending` 先变 true 再变 false,整条侧栏(二三十个导航行 + 窄轨 + 页脚)
 * 跟着重渲两遍,页面本身已经在画了,点击后的那一帧变卡。
 * 外壳部件 memo 之后,`pending` / `busy` 只驱动进度条与 `<main aria-busy>`;导航字段真变了照常重渲。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PHONE_MEDIA_QUERY } from "../primitives/use-media-query";
import { AppShell, type AppShellLabels, type AppShellNav, type AppShellProps, type ShellActionsPlacement } from "./AppShell";
import type { SidebarProps } from "./Sidebar";
import type { TopbarProps } from "./Topbar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

let view: MountedView | null = null;
const renders = { sidebar: 0, topbar: 0 };

afterEach(async () => {
  await view?.unmount();
  view = null;
  renders.sidebar = 0;
  renders.topbar = 0;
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

const model: AppShellNav["model"] = {
  groups: [{ key: "main", nodes: [{ kind: "link", link: { key: "home", label: "工作台", href: "/app", active: true } }] }],
};
const onOpenPanel = () => undefined;
const onBack = () => undefined;

/** 宿主常见写法:每次渲染拼一个新的 nav 对象,字段身份不变。 */
function navOf(openPanelId: string | null = null): AppShellNav {
  return { model, openPanelId, onOpenPanel, onBack, pathKey: "/app" };
}

const labels: AppShellLabels = {
  navLabel: "主导航",
  menu: "菜单",
  close: "关闭",
  backToMain: "返回主菜单",
  collapseSidebar: "收起侧栏",
  expandSidebar: "展开侧栏",
};

function CountingSidebar(props: SidebarProps) {
  renders.sidebar += 1;
  return <aside data-test-id="counting-sidebar">{props.openPanelId ?? "main"}</aside>;
}

function CountingTopbar(props: TopbarProps) {
  renders.topbar += 1;
  return <header data-test-id="counting-topbar">{props.actions}</header>;
}

const renderActions = (placement: ShellActionsPlacement) => <span data-test-id="actions">{placement}</span>;

function shell(props: Partial<AppShellProps> = {}) {
  return (
    <AppShell
      testId="app-shell"
      brand="品牌"
      nav={navOf()}
      labels={{ ...labels }}
      renderActions={renderActions}
      components={{ Sidebar: CountingSidebar, Topbar: CountingTopbar }}
      {...props}
    >
      <p>内容</p>
    </AppShell>
  );
}

function mainBusy(): string | null {
  return view?.host.querySelector("[data-test-id='app-shell-main']")?.getAttribute("aria-busy") ?? null;
}

describe("AppShell 外壳部件不随 pending 重渲", () => {
  it("桌面:pending / busy 翻转只改 aria-busy,侧栏不重渲", async () => {
    installViewport(false);
    view = await mount(shell());
    const baseline = renders.sidebar;
    await view.rerender(shell({ pending: true }));
    expect(mainBusy()).toBe("true");
    await view.rerender(shell({ pending: false }));
    await view.rerender(shell({ busy: true }));
    expect(mainBusy()).toBe("true");
    await view.rerender(shell({ busy: false }));
    expect(mainBusy()).toBeNull();
    expect(renders.sidebar).toBe(baseline);
  });

  it("桌面:nav 字段真变化(下钻面板)时侧栏照常重渲", async () => {
    installViewport(false);
    view = await mount(shell());
    const baseline = renders.sidebar;
    await view.rerender(shell({ nav: navOf("reports") }));
    expect(renders.sidebar).toBe(baseline + 1);
    expect(view.host.querySelector("[data-test-id='counting-sidebar']")?.textContent).toBe("reports");
  });

  it("桌面:nav 是带 getter 的类实例时,按字段值比较,下钻变化照常重渲", async () => {
    installViewport(false);
    class GetterNav implements AppShellNav {
      constructor(private readonly panel: string | null) {}
      get model() {
        return model;
      }
      get openPanelId() {
        return this.panel;
      }
      get pathKey() {
        return "/app";
      }
      onOpenPanel = onOpenPanel;
      onBack = onBack;
    }
    view = await mount(shell({ nav: new GetterNav(null) }));
    const baseline = renders.sidebar;
    await view.rerender(shell({ nav: new GetterNav(null) }));
    expect(renders.sidebar).toBe(baseline);
    await view.rerender(shell({ nav: new GetterNav("reports") }));
    expect(renders.sidebar).toBe(baseline + 1);
    expect(view.host.querySelector("[data-test-id='counting-sidebar']")?.textContent).toBe("reports");
  });

  it("桌面:文案值变化时侧栏重渲", async () => {
    installViewport(false);
    view = await mount(shell());
    const baseline = renders.sidebar;
    await view.rerender(shell({ labels: { ...labels, navLabel: "导航" } }));
    expect(renders.sidebar).toBe(baseline + 1);
  });

  it("手机:pending 翻转顶栏不重渲,用户区仍按 topbar 渲染", async () => {
    installViewport(true);
    view = await mount(shell());
    const baseline = renders.topbar;
    expect(view.host.querySelector("[data-test-id='actions']")?.textContent).toBe("topbar");
    await view.rerender(shell({ pending: true }));
    await view.rerender(shell({ pending: false }));
    expect(renders.topbar).toBe(baseline);
  });

  it("手机:renderActions 换了一个回调时顶栏重渲", async () => {
    installViewport(true);
    view = await mount(shell());
    const baseline = renders.topbar;
    await view.rerender(shell({ renderActions: (placement) => <span data-test-id="actions">{`${placement}-2`}</span> }));
    expect(renders.topbar).toBe(baseline + 1);
    expect(view.host.querySelector("[data-test-id='actions']")?.textContent).toBe("topbar-2");
  });
});
