// @vitest-environment happy-dom
/**
 * 用户风险:外壳不渲染 MotionPolicy 时,motion/react 的侧栏 / 标记动画不跟系统「减少动态」,
 * body 下的浮层也拿不到档位,宿主只好各自手包 MotionConfig。这里钉住:外壳默认带一层 Policy、
 * `motionLevel` 可改、宿主外层 Policy 与页面内层 Policy 仍然就近优先。
 */
import { afterEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EnterpriseAppFrame } from "../enterprise/app-frame";
import { MOTION_DOM_ATTRIBUTE, MotionPolicy, useMotionLevel } from "../motion-policy";
import { AppShell, type AppShellLabels, type AppShellNav } from "./AppShell";
import type { RenderNavLink } from "./nav-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");
let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.documentElement.removeAttribute(MOTION_DOM_ATTRIBUTE);
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

const renderLink: RenderNavLink = ({ href, className, children }) => (
  <a href={href} className={className}>
    {children}
  </a>
);

const nav: AppShellNav = {
  model: { groups: [{ key: "main", nodes: [{ kind: "link", link: { key: "home", label: "工作台", href: "/app", active: true } }] }] },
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
};

function LevelProbe() {
  return <output data-part="level">{useMotionLevel()}</output>;
}

const level = (host: HTMLElement) => host.querySelector("[data-part='level']")?.textContent;
const htmlLevel = () => document.documentElement.getAttribute(MOTION_DOM_ATTRIBUTE);

describe("AppShell 动效策略", () => {
  it("默认渲染一层 MotionPolicy:档位 default,镜像到 <html>", async () => {
    installReducedMotion(false);
    view = await mount(
      <AppShell brand="品牌" nav={nav} labels={labels}>
        <LevelProbe />
      </AppShell>,
    );
    // 不加 display:contents 包裹:外壳根节点就是第一个子元素,档位标记写在它身上。
    const root = view.host.firstElementChild;
    expect(root?.classList.contains("h-dvh")).toBe(true);
    expect(root?.getAttribute(MOTION_DOM_ATTRIBUTE)).toBe("default");
    expect(view.host.querySelector("[data-part='motion-policy']")).toBeNull();
    expect(level(view.host)).toBe("default");
    expect(htmlLevel()).toBe("default");
  });

  it("motionLevel 改整站档位(EnterpriseAppFrame 同样透传)", async () => {
    installReducedMotion(false);
    view = await mount(
      <EnterpriseAppFrame brand="品牌" nav={nav} labels={labels} footer={<span />} motionLevel="subtle">
        <LevelProbe />
      </EnterpriseAppFrame>,
    );
    expect(level(view.host)).toBe("subtle");
    expect(htmlLevel()).toBe("subtle");
    expect(view.host.firstElementChild?.getAttribute(MOTION_DOM_ATTRIBUTE)).toBe("subtle");
  });

  it("省略 motionLevel 时宿主外层 Policy 优先;页面内层 Policy 再就近覆盖", async () => {
    installReducedMotion(false);
    view = await mount(
      <MotionPolicy level="none">
        <AppShell brand="品牌" nav={nav} labels={labels}>
          <LevelProbe />
          <MotionPolicy level="subtle">
            <span data-part="inner">
              <LevelProbe />
            </span>
          </MotionPolicy>
        </AppShell>
      </MotionPolicy>,
    );
    const probes = view.host.querySelectorAll("[data-part='level']");
    expect(Array.from(probes, (p) => p.textContent)).toEqual(["none", "subtle"]);
    expect(htmlLevel()).toBe("none");
    // 外壳根节点继承外层 none;页面内层 Policy 用自己的包裹覆盖成 subtle(CSS 就近生效)。
    expect(view.host.querySelector(".h-dvh")?.getAttribute(MOTION_DOM_ATTRIBUTE)).toBe("none");
    const inner = view.host.querySelector("[data-part='inner']")?.closest("[data-part='motion-policy']");
    expect(inner?.getAttribute(MOTION_DOM_ATTRIBUTE)).toBe("subtle");
  });
});
