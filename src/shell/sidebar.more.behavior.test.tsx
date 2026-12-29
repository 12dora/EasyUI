// @vitest-environment happy-dom
/**
 * 用户风险:收起 / 展开时宿主页脚组件被重挂(通知重新拉取、角标闪一下)、切换后焦点掉到 <body>、
 * 宽度动画结束后工作区没重新测量、手机上快捷键在背后切侧栏。共用夹具见 sidebar.test-fixtures。
 */
import { act, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { PHONE_MEDIA_QUERY } from "../primitives/use-media-query";
import type { SidebarFooterVariant } from "./Sidebar";
import { SIDEBAR_NARROW_QUERY, SIDEBAR_STORAGE_KEY } from "./sidebar-state";
import { aside, element, stubViewport, stubWideViewport } from "./sidebar.test-fixtures";
import { notifyWorkspaceResized } from "./workspace";

vi.mock("./workspace", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./workspace")>()),
  notifyWorkspaceResized: vi.fn(),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => {
  stubWideViewport();
  vi.mocked(notifyWorkspaceResized).mockClear();
  window.localStorage.removeItem(SIDEBAR_STORAGE_KEY);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
  window.localStorage.removeItem(SIDEBAR_STORAGE_KEY);
});

let footerMounts = 0;

/** 模拟宿主的用户 / 通知组件:挂载一次计一次(重挂 = 宿主状态丢失、通知重新拉取)。 */
function FooterProbe({ variant }: { variant: SidebarFooterVariant }) {
  useEffect(() => {
    footerMounts += 1;
  }, []);
  return <span data-test-id={`footer-${variant}`}>用户</span>;
}

describe("Sidebar 常驻页脚槽", () => {
  beforeEach(() => {
    footerMounts = 0;
  });

  it("收起 / 展开时宿主页脚组件不重挂,只是换形态", async () => {
    view = await mount(element({ renderFooter: (variant) => <FooterProbe variant={variant} /> }));
    const slot = byTestId(view.host, "sidebar-footer");
    expect(footerMounts).toBe(1);

    await click(byTestId(view.host, "sidebar-collapse"));
    expect(byTestId(view.host, "sidebar-footer")).toBe(slot);
    expect(byTestId(slot, "footer-rail")).toBeTruthy();
    await click(byTestId(view.host, "sidebar-expand"));
    expect(byTestId(slot, "footer-sidebar")).toBeTruthy();
    expect(footerMounts).toBe(1);
    expect(view.host.querySelectorAll("[data-test-id='sidebar-footer']")).toHaveLength(1);
  });
});

describe("Sidebar 焦点", () => {
  it("点收起 → 焦点到展开按钮;点展开 → 焦点回到收起按钮", async () => {
    view = await mount(element());
    const collapse = byTestId(view.host, "sidebar-collapse");
    collapse.focus();
    await click(collapse);
    expect(document.activeElement).toBe(byTestId(view.host, "sidebar-expand"));

    await click(byTestId(view.host, "sidebar-expand"));
    expect(document.activeElement).toBe(byTestId(view.host, "sidebar-collapse"));
  });

  it("焦点无处可落时用快捷键切换,焦点也交给对面按钮", async () => {
    view = await mount(element());
    (document.activeElement as HTMLElement | null)?.blur();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "\\", code: "Backslash", ctrlKey: true, bubbles: true }));
    });
    expect(document.activeElement).toBe(byTestId(view.host, "sidebar-expand"));
  });
});

/** 宽度 transitionend;React 视环境监听带或不带前缀的事件名,两种都发。 */
async function widthTransitionEnd(target: Element): Promise<void> {
  await act(async () => {
    for (const type of ["transitionend", "webkitTransitionEnd"]) {
      const event = new Event(type, { bubbles: true });
      Object.defineProperty(event, "propertyName", { value: "width" });
      target.dispatchEvent(event);
    }
  });
}

async function mountReady(): Promise<{ host: HTMLElement; node: HTMLElement }> {
  view = await mount(element());
  // 水合后再等一帧才开启 transition
  await settle(40);
  const node = aside(view.host);
  expect(node.hasAttribute("data-ready")).toBe(true);
  return { host: view.host, node };
}

describe("Sidebar 宽度动画", () => {
  it("切换时挂 data-animating(展开层内容同一次提交里仍在),transitionend 后清掉并通知工作区", async () => {
    const { host, node } = await mountReady();
    vi.mocked(notifyWorkspaceResized).mockClear();
    await click(byTestId(host, "sidebar-collapse"));
    expect(node.hasAttribute("data-animating")).toBe(true);
    expect(node.querySelector(".easy-sidebar-expanded [data-test-id='sidebar-collapse']")).not.toBeNull();
    expect(notifyWorkspaceResized).not.toHaveBeenCalled();

    await widthTransitionEnd(node);
    expect(node.hasAttribute("data-animating")).toBe(false);
    expect(notifyWorkspaceResized).toHaveBeenCalled();
    expect(node.querySelector(".easy-sidebar-expanded [data-test-id='sidebar-collapse']")).toBeNull();
  });

  it("transitionend 没来时由兜底计时清掉 data-animating", async () => {
    const { host, node } = await mountReady();
    // 兜底时长取侧栏实际 transition 时长 + 余量;读不到时按默认值,两种情况都在等待时间之内。
    node.style.transitionDuration = "50ms";
    vi.mocked(notifyWorkspaceResized).mockClear();
    await click(byTestId(host, "sidebar-collapse"));
    expect(node.hasAttribute("data-animating")).toBe(true);
    await settle(700);
    expect(node.hasAttribute("data-animating")).toBe(false);
    expect(notifyWorkspaceResized).toHaveBeenCalled();
  });

  it("减少动态:不进入动画,切换后立即通知工作区", async () => {
    installReducedMotion(true);
    const { host, node } = await mountReady();
    vi.mocked(notifyWorkspaceResized).mockClear();
    await click(byTestId(host, "sidebar-collapse"));
    expect(node.dataset.sidebarState).toBe("collapsed");
    expect(node.hasAttribute("data-animating")).toBe(false);
    expect(notifyWorkspaceResized).toHaveBeenCalledTimes(1);
  });
});

describe("Sidebar 跟随 MotionPolicy", () => {
  it("级别 none:不进入动画,切换后立即通知工作区", async () => {
    view = await mount(
      <MotionPolicy level="none" mirrorToDocument={false}>
        {element()}
      </MotionPolicy>,
    );
    await settle(40);
    const node = aside(view.host);
    vi.mocked(notifyWorkspaceResized).mockClear();
    await click(byTestId(view.host, "sidebar-collapse"));
    expect(node.dataset.sidebarState).toBe("collapsed");
    expect(node.hasAttribute("data-animating")).toBe(false);
    expect(notifyWorkspaceResized).toHaveBeenCalledTimes(1);
  });
});

describe("Sidebar 手机视口", () => {
  it("侧栏隐藏时 Ctrl+\\ 不在背后切换", async () => {
    stubViewport([PHONE_MEDIA_QUERY, SIDEBAR_NARROW_QUERY]);
    view = await mount(element());
    const before = aside(view.host).dataset.sidebarState;
    const event = new KeyboardEvent("keydown", { key: "\\", code: "Backslash", ctrlKey: true, bubbles: true, cancelable: true });
    await act(async () => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(aside(view.host).dataset.sidebarState).toBe(before);
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBeNull();
  });
});
