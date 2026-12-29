// @vitest-environment happy-dom
/**
 * 用户风险:浮层(Dialog / PopoverSurface / Toaster / 手机抽屉)无视 MotionPolicy ——
 * 「关闭」档下关掉的弹窗还隐形地占着焦点与滚动锁、弹层退场克隆残留、重新打开时新旧两层叠在一起,
 * 或者 subtle 档 CSS 已经缩短、JS 还按旧时长卸载。这里逐条钉住在场时序与 DOM 档位标记。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { DURATION } from "../motion";
import { MotionPolicy, type MotionProp } from "../motion-policy";
import { MobileNav } from "../shell/MobileNav";
import type { NavModel, RenderNavLink } from "../shell/nav-model";
import { toast } from "../toast";
import { Dialog } from "./dialog";
import { PopoverSurface } from "./popover-surface";
import { Toaster } from "./toaster";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion(false);
});

afterEach(async () => {
  toast.clear();
  await view?.unmount();
  view = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else Reflect.deleteProperty(window, "matchMedia");
});

const dialogRoot = () => document.body.querySelector<HTMLElement>("[data-dialog-phase]");
const dialogPanel = () => document.body.querySelector<HTMLElement>("[role='dialog']");

function dialog(open: boolean, motion?: MotionProp): ReactNode {
  return (
    <Dialog open={open} onClose={() => undefined} title="合同" labels={{ close: "关闭" }} motion={motion}>
      正文
    </Dialog>
  );
}

async function fireAnimationEnd(node: Element): Promise<void> {
  await act(async () => {
    node.dispatchEvent(new Event("animationend", { bubbles: true }));
  });
}

describe("Dialog 退场", () => {
  it("默认档:关闭后保留退场类,面板 animationend 即卸载", async () => {
    view = await mount(dialog(true));
    // 不在任何 Policy 里:不写标记,CSS 跟随 <html> 镜像。
    expect(dialogRoot()?.hasAttribute("data-easy-motion")).toBe(false);
    await view.rerender(dialog(false));
    expect(dialogRoot()?.getAttribute("data-dialog-phase")).toBe("exit");
    expect(dialogPanel()?.classList.contains("easy-dialog-panel-exit")).toBe(true);
    const panel = dialogPanel();
    if (!panel) throw new Error("面板不存在");
    // 子元素冒泡上来的 animationend 不算。
    const child = panel.querySelector("h3");
    if (child) await fireAnimationEnd(child);
    expect(dialogRoot()).not.toBeNull();
    await fireAnimationEnd(panel);
    expect(dialogRoot()).toBeNull();
  });

  it("animationend 没来时按 --duration-dialog 兜底卸载", async () => {
    view = await mount(dialog(true));
    await view.rerender(dialog(false));
    await settle(Math.round(DURATION.dialog * 1000) + 40);
    expect(dialogRoot()).toBeNull();
  });

  it("MotionPolicy none:关闭的同一次渲染里卸载,根节点标记 none", async () => {
    view = await mount(<MotionPolicy level="none">{dialog(true)}</MotionPolicy>);
    expect(dialogRoot()?.getAttribute("data-easy-motion")).toBe("none");
    await view.rerender(<MotionPolicy level="none">{dialog(false)}</MotionPolicy>);
    expect(dialogRoot()).toBeNull();
  });

  it('motion="none" 与系统减少动态同样立即卸载', async () => {
    view = await mount(dialog(true, "none"));
    await view.rerender(dialog(false, "none"));
    expect(dialogRoot()).toBeNull();
    installReducedMotion(true);
    await view.rerender(dialog(true));
    await view.rerender(dialog(false));
    expect(dialogRoot()).toBeNull();
  });

  it("不在 Policy 里时跟随 <html> 镜像:镜像为 none 即立即卸载", async () => {
    document.documentElement.setAttribute("data-easy-motion", "none");
    try {
      view = await mount(dialog(true));
      expect(dialogRoot()?.getAttribute("data-easy-motion")).toBe("none");
      await view.rerender(dialog(false));
      expect(dialogRoot()).toBeNull();
    } finally {
      document.documentElement.removeAttribute("data-easy-motion");
    }
  });

    it("subtle:兜底时长 ×0.6", async () => {
    view = await mount(dialog(true, "subtle"));
    expect(dialogRoot()?.getAttribute("data-easy-motion")).toBe("subtle");
    await view.rerender(dialog(false, "subtle"));
    await settle(Math.round(DURATION.dialog * 1000 * 0.6) + 40);
    expect(dialogRoot()).toBeNull();
  });

  it("motion={{ duration }} 写 --easy-motion-duration 到遮罩与面板", async () => {
    view = await mount(dialog(true, { duration: 0.5 }));
    expect(dialogRoot()?.style.getPropertyValue("--easy-motion-duration")).toBe("0.5s");
    expect(dialogPanel()?.style.getPropertyValue("--easy-motion-duration")).toBe("0.5s");
  });
});

function surfaceTree(open: boolean, motion?: MotionProp, level = "default"): ReactNode {
  return (
    <MotionPolicy level={level}>
      <div data-test-id="anchor">
        {open ? (
          <PopoverSurface data-test-id="surface" motion={motion}>
            菜单
          </PopoverSurface>
        ) : null}
      </div>
    </MotionPolicy>
  );
}

const clones = () => document.body.querySelectorAll("[data-popover-exit]");

describe("PopoverSurface 退场克隆", () => {
  it("默认档:卸载后留一个 inert 退场克隆;重新打开时清掉旧克隆", async () => {
    view = await mount(surfaceTree(true));
    await view.rerender(surfaceTree(false));
    await settle(0);
    expect(clones()).toHaveLength(1);
    expect(clones()[0]?.classList.contains("easy-popover-exit")).toBe(true);
    await view.rerender(surfaceTree(true));
    expect(clones()).toHaveLength(0);
    expect(document.body.querySelectorAll("[data-test-id='surface']")).toHaveLength(1);
  });

  it("级别 none / motion='none':不留克隆,标记 none", async () => {
    view = await mount(surfaceTree(true, undefined, "none"));
    expect(document.body.querySelector("[data-test-id='surface']")?.getAttribute("data-easy-motion")).toBe("none");
    await view.rerender(surfaceTree(false, undefined, "none"));
    await settle(0);
    expect(clones()).toHaveLength(0);
    await view.rerender(surfaceTree(true, "none"));
    await view.rerender(surfaceTree(false, "none"));
    await settle(0);
    expect(clones()).toHaveLength(0);
  });

  it("克隆按 --duration-fast 兜底移除", async () => {
    view = await mount(surfaceTree(true));
    await view.rerender(surfaceTree(false));
    await settle(Math.round(DURATION.fast * 1000) + 40);
    expect(clones()).toHaveLength(0);
  });
});

const cards = () => document.body.querySelectorAll("[data-test-toast]");

describe("Toaster 退场", () => {
  it("MotionPolicy none:点关闭立即移除,容器标记 none", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <Toaster labels={{ dismiss: "close" }} />
      </MotionPolicy>,
    );
    toast.success("已保存", { duration: 0 });
    await settle();
    expect(document.body.querySelector("[data-toaster]")?.getAttribute("data-easy-motion")).toBe("none");
    const close = document.body.querySelector<HTMLButtonElement>('[data-test-toast] button[aria-label="close"]');
    if (!close) throw new Error("关闭按钮不存在");
    await click(close);
    expect(cards()).toHaveLength(0);
  });

  it("默认档:退场类保留到卡片自己的 animationend", async () => {
    view = await mount(<Toaster labels={{ dismiss: "close" }} />);
    toast.success("已保存", { duration: 0 });
    await settle();
    const close = document.body.querySelector<HTMLButtonElement>('[data-test-toast] button[aria-label="close"]');
    if (!close) throw new Error("关闭按钮不存在");
    await click(close);
    const card = cards()[0];
    expect(card?.classList.contains("easy-toast-exit")).toBe(true);
    if (card) await fireAnimationEnd(card);
    expect(cards()).toHaveLength(0);
  });
});

const navModel: NavModel = {
  groups: [{ key: "main", nodes: [{ kind: "link", link: { key: "home", label: "工作台", href: "/app", active: true } }] }],
};

const renderLink: RenderNavLink = ({ href, className, onNavigate, children }) => (
  <a href={href} className={className} onClick={onNavigate}>
    {children}
  </a>
);

describe("MobileNav 抽屉", () => {
  it("MotionPolicy none:关闭即卸载,抽屉根节点标记 none", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <MobileNav model={navModel} renderLink={renderLink} labels={{ backToMain: "返回", menu: "菜单", close: "关闭", navLabel: "主导航" }} testId="admin-mobile-nav" />
      </MotionPolicy>,
    );
    const trigger = view.host.querySelector("[data-test-id='admin-mobile-nav-trigger']");
    if (!trigger) throw new Error("汉堡按钮不存在");
    await click(trigger);
    const drawer = document.body.querySelector("[data-test-id='admin-mobile-nav-drawer']");
    expect(drawer?.parentElement?.getAttribute("data-easy-motion")).toBe("none");
    const close = document.body.querySelector("[data-test-id='admin-mobile-nav-close']");
    if (!close) throw new Error("关闭按钮不存在");
    await click(close);
    expect(document.body.querySelector("[data-test-id='admin-mobile-nav-drawer']")).toBeNull();
  });
});
