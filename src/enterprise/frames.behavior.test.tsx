// @vitest-environment happy-dom
/**
 * User risk: two regressions this package kept re-introducing — a parent
 * "Settings" H1 stacked above every settings surface, and an app shell mounted
 * without the configured footer.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AppShellProps } from "../shell/AppShell";
import { NAV_PROGRESS_DELAY_MS } from "../shell/NavigationProgress";
import { EnterpriseAppFrame } from "./app-frame";
import { EnterpriseConfiguredFooter } from "./footer";
import { EnterprisePublicShell, EnterpriseSettingsPageFrame } from "./page-frames";
import { byTestId, mount, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

const shellProps = {
  brand: <span>品牌</span>,
  nav: {
    model: { groups: [] },
    openPanelId: null,
    onOpenPanel: () => undefined,
    onBack: () => undefined,
    renderLink: () => null,
    pathKey: "/app",
  },
  labels: {
    navLabel: "主导航",
    menu: "菜单",
    close: "关闭",
    backToMain: "返回主菜单",
    collapseSidebar: "收起侧栏",
    expandSidebar: "展开侧栏",
    loading: "加载中",
  },
} satisfies Pick<AppShellProps, "brand" | "nav" | "labels">;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("EnterpriseSettingsPageFrame", () => {
  it("wraps the surface without painting a heading of its own", async () => {
    view = await mount(
      <EnterpriseSettingsPageFrame>
        <section>
          <h1>本地账户</h1>
        </section>
      </EnterpriseSettingsPageFrame>,
    );
    const headings = view.host.querySelectorAll("h1");
    expect(headings).toHaveLength(1);
    expect(headings[0]?.textContent).toBe("本地账户");
    // 0.70:占满工作区,不限宽、不居中(正文可读宽度归 EnterpriseSettingsBody)。
    const frame = byTestId(view.host, "enterprise-settings-page");
    expect(frame.className).toBe("w-full");
    expect(frame.hasAttribute("data-page-width")).toBe(false);
  });

  it("width=readable 恢复 64rem 居中并标 data-page-width=narrow;narrowReason 落在 data-width-reason", async () => {
    view = await mount(
      <EnterpriseSettingsPageFrame width="readable" narrowReason="独立偏好页">
        <section />
      </EnterpriseSettingsPageFrame>,
    );
    const frame = byTestId(view.host, "enterprise-settings-page");
    expect(frame.className.split(/\s+/)).toEqual(["mx-auto", "max-w-5xl"]);
    expect(frame.getAttribute("data-page-width")).toBe("narrow");
    expect(frame.getAttribute("data-width-reason")).toBe("独立偏好页");
  });
});

describe("EnterpriseConfiguredFooter bare", () => {
  it("不画 <footer> 地标与外框,test id 带 -inline 后缀", async () => {
    view = await mount(<EnterpriseConfiguredFooter bare html="<strong>企业应用</strong> · © {year}" fallback="回退页脚" />);
    expect(view.host.querySelector("footer")).toBeNull();
    const html = byTestId(view.host, "app-footer-html-inline");
    expect(html.textContent).toContain("企业应用");
    // 页面底部那份的 test id 不能同时出现,否则宿主 e2e 会一次选中两个节点。
    expect(view.host.querySelector("[data-test-id='app-footer-html']")).toBeNull();
    const wrapper = view.host.firstElementChild as HTMLElement;
    const classes = wrapper.className.split(/\s+/);
    expect(classes).not.toContain("border-t");
    expect(classes).not.toContain("bg-paper-deep");
    expect(classes).toContain("text-caption");
  });

  it("bare 的回退文案走 app-footer-fallback-inline", async () => {
    view = await mount(<EnterpriseConfiguredFooter bare html="" fallback="回退页脚" />);
    expect(byTestId(view.host, "app-footer-fallback-inline").textContent).toBe("回退页脚");
    expect(view.host.querySelector("[data-test-id='app-footer-fallback']")).toBeNull();
    expect(view.host.querySelector("footer")).toBeNull();
  });

  it("默认(非 bare)仍然是带地标与外框的页面级页脚", async () => {
    view = await mount(<EnterpriseConfiguredFooter html="" fallback="回退页脚" />);
    const landmark = view.host.querySelector("footer") as HTMLElement;
    expect(landmark).not.toBeNull();
    expect(landmark.className).toContain("border-t");
    expect(byTestId(view.host, "app-footer-fallback").textContent).toBe("回退页脚");
    expect(view.host.querySelector("[data-test-id='app-footer-fallback-inline']")).toBeNull();
    expect(byTestId(view.host, "app-footer")).toBe(landmark);
  });

  it("testId 派生外层与文案;bare 两者都带 -inline", async () => {
    view = await mount(<EnterpriseConfiguredFooter html="" fallback="回退页脚" testId="site-footer" />);
    expect(byTestId(view.host, "site-footer").tagName).toBe("FOOTER");
    expect(byTestId(view.host, "site-footer-fallback").textContent).toBe("回退页脚");
    await view.unmount();
    view = await mount(<EnterpriseConfiguredFooter bare html="" fallback="回退页脚" testId="site-footer" />);
    expect(byTestId(view.host, "site-footer-inline")).toBeTruthy();
    expect(byTestId(view.host, "site-footer-fallback-inline")).toBeTruthy();
  });
});

// 页脚落点(md+ 主区末尾 / 手机抽屉)与 showFooter={false} 两处都关,见 shell/app-shell.behavior.test.tsx。
describe("EnterpriseAppFrame", () => {
  it("renders the configured footer at the end of the scrolling main content", async () => {
    view = await mount(
      <EnterpriseAppFrame {...shellProps} footer={<EnterpriseConfiguredFooter html="<strong>企业应用</strong> · © {year}" fallback="回退页脚" />}>
        <p>内容</p>
      </EnterpriseAppFrame>,
    );
    const html = byTestId(view.host, "app-footer-html");
    expect(html.textContent).toContain("企业应用");
    expect(html.textContent).toContain(String(new Date().getFullYear()));
    expect(view.host.querySelector("[data-test-id='app-footer-fallback']")).toBeNull();
    // 不再钉在视口底部:页脚在 <main> 的滚动内容里,排在内容之后。
    const main = view.host.querySelector("main");
    expect(main?.contains(html)).toBe(true);
    expect(main?.lastElementChild?.contains(html)).toBe(true);
  });

  it("forwards the navigation-pending props down to AppShell", async () => {
    vi.useFakeTimers();
    view = await mount(
      <EnterpriseAppFrame {...shellProps} testId="frame" pending footer={<EnterpriseConfiguredFooter html="" fallback="回退页脚" />}>
        <p>内容</p>
      </EnterpriseAppFrame>,
    );
    // 延迟 150ms 之后细轨才显形(见 NAV_PROGRESS_DELAY_MS),aria-busy 则是立刻就有。
    expect(view.host.querySelector("main")?.getAttribute("aria-busy")).toBe("true");
    await act(async () => vi.advanceTimersByTime(NAV_PROGRESS_DELAY_MS));
    expect(byTestId(view.host, "frame-progress").dataset.state).toBe("running");
    expect(byTestId(view.host, "frame-progress").textContent).toBe("加载中");
  });

  it("falls back to the host string when nothing is configured", async () => {
    view = await mount(
      <EnterpriseAppFrame {...shellProps} footer={<EnterpriseConfiguredFooter html="" fallback="回退页脚" />}>
        <p>内容</p>
      </EnterpriseAppFrame>,
    );
    expect(byTestId(view.host, "app-footer-fallback").textContent).toBe("回退页脚");
  });
});

describe("global footer switch (showFooter)", () => {
  it("EnterprisePublicShell drops the footer wrapper when showFooter is false", async () => {
    view = await mount(
      <EnterprisePublicShell topbar={<header>顶栏</header>} showFooter={false} footer={<EnterpriseConfiguredFooter html="" fallback="回退页脚" />}>
        <p>登录</p>
      </EnterprisePublicShell>,
    );
    const shell = view.host.querySelector("[data-enterprise-surface='public-shell']") as HTMLElement;
    expect(view.host.querySelector("footer")).toBeNull();
    // topbar + content only: the content region (flex-1) takes the whole remaining height.
    expect(shell.children).toHaveLength(2);
    expect(shell.lastElementChild?.tagName).toBe("MAIN");
  });

  it("EnterprisePublicShell keeps the footer by default", async () => {
    view = await mount(
      <EnterprisePublicShell topbar={<header>顶栏</header>} footer={<EnterpriseConfiguredFooter html="" fallback="回退页脚" />}>
        <p>登录</p>
      </EnterprisePublicShell>,
    );
    expect(byTestId(view.host, "app-footer-fallback").textContent).toBe("回退页脚");
  });
});
