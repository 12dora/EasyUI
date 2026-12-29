// @vitest-environment happy-dom
/**
 * 用户风险:顶部状态悬浮条(如身份模拟警示条)在容器查询页 / 无外壳错误页位置错乱、占走文档流高度、
 * 在 390px 屏溢出、收起后停靠标签看不出是警示态、刷新丢状态或受控时误写存储。
 * 这里钉住:Portal 顶边 / 底边定位、零占位、色调与图标 / 文案保留到停靠标签、收起 / 展开、
 * 焦点双向交接、storageKey 持久化与隔离、受控模式与中英默认文案。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Icon } from "../icons/icon";
import { MotionPolicy } from "../motion-policy";
import { UiLocaleProvider } from "../ui-locale";
import { Button } from "./button";
import { FLOATING_BAR_COLLAPSED_STORAGE_KEY, FLOATING_BAR_WIDTH_CLASS, FloatingBar } from "./floating-bar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.querySelectorAll("[data-extra]").forEach((node) => node.remove());
  window.localStorage.clear();
});

const rootOf = () => byTestId(document.body, "bar");
const collapseOf = () => byTestId(document.body, "bar-collapse");
const dockOf = () => byTestId(document.body, "bar-dock");

describe("FloatingBar:定位、色调与停靠标签", () => {
  it("缺省在顶边安全区下方居中,经 Portal 挂在 body 下(宿主容器不留布局高度),z-40 且宽不超视口 - 2rem", async () => {
    view = await mount(
      <div data-test-id="host">
        <FloatingBar testId="bar">
          <span>正在以示例账号身份查看</span>
          <Button size="sm" testId="bar-exit">退出</Button>
        </FloatingBar>
      </div>,
    );
    const host = byTestId(view.host, "host");
    // 顶边无需锚点节点,宿主流内不留任何元素(零布局高度)。
    expect(host.children).toHaveLength(0);
    const root = rootOf();
    expect(root.parentElement).toBe(document.body);
    expect(root.getAttribute("data-edge")).toBe("top");
    expect(root.getAttribute("data-tone")).toBe("neutral");
    expect(root.className).toContain("fixed");
    expect(root.className).toContain("z-40");
    expect(root.className).toContain("env(safe-area-inset-top,0px)");
    expect(root.className).toContain(FLOATING_BAR_WIDTH_CLASS);
    const content = root.querySelector<HTMLElement>("[data-part='floating-bar-content']")!;
    expect(content.className).toContain("flex-wrap");
    expect(content.className).toContain("min-w-0");
    expect(content.className).toContain("[overflow-wrap:anywhere]");
    expect(content.className).toContain("[:where(&)>*]:min-w-0");
    expect(content.className).toContain("[&>*]:max-w-full");
  });

  it("warning 色调保留在表面与停靠标签上;dockIcon 渲染进标签,dockLabel 同时作为读屏名与悬停 title(不从 children 抽字)", async () => {
    view = await mount(
      <FloatingBar
        edge="top"
        tone="warning"
        dockIcon={<Icon glyph="alertTriangle" testId="warn-icon" />}
        dockLabel="展开身份模拟条"
        testId="bar"
      >
        <span>正在以示例账号身份查看</span>
        <Button size="sm">退出模拟</Button>
      </FloatingBar>,
    );
    const surface = rootOf().querySelector<HTMLElement>("[data-part='floating-bar-surface']")!;
    expect(surface.className).toContain("bg-status-pending-soft");
    expect(surface.className).toContain("text-[rgb(var(--status-pending-ink))]");
    const dock = dockOf();
    expect(dock.getAttribute("data-tone")).toBe("warning");
    expect(dock.className).toContain("bg-status-pending-soft");
    expect(dock.className).toContain("text-[rgb(var(--status-pending-ink))]");
    expect(dock.getAttribute("aria-label")).toBe("展开身份模拟条");
    expect(dock.getAttribute("title")).toBe("展开身份模拟条");
    expect(dock.querySelector("[data-test-id='warn-icon']")).not.toBeNull();
  });

  it("未传 dockLabel 时停靠标签 aria-label 与 title 均退回 labels.expand;英文语言走英文目录", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <FloatingBar testId="bar">
          <span>Notice body text</span>
          <Button size="sm">Action</Button>
        </FloatingBar>
      </UiLocaleProvider>,
    );
    expect(collapseOf().getAttribute("aria-label")).toBe("Hide");
    expect(dockOf().getAttribute("aria-label")).toBe("Show bar");
    expect(dockOf().getAttribute("title")).toBe("Show bar");
  });
});

describe("FloatingBar:收起、还原、焦点交接与存储", () => {
  it("点收起隐藏主体并把焦点交给停靠标签;点标签还原并把焦点交回收起按钮", async () => {
    view = await mount(
      <FloatingBar testId="bar">
        <span>系统维护提示</span>
      </FloatingBar>,
    );
    expect(rootOf().getAttribute("data-collapsed")).toBe("false");
    expect(dockOf().hasAttribute("inert")).toBe(true);
    await click(collapseOf());
    expect(rootOf().getAttribute("data-collapsed")).toBe("true");
    expect(rootOf().hasAttribute("inert")).toBe(true);
    expect(rootOf().getAttribute("aria-hidden")).toBe("true");
    expect(dockOf().hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(dockOf());
    await click(dockOf());
    expect(rootOf().getAttribute("data-collapsed")).toBe("false");
    expect(rootOf().hasAttribute("inert")).toBe(false);
    expect(dockOf().hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(collapseOf());
  });

  it("传 storageKey 时跨挂载记住收起状态且按 key 隔离;不传 storageKey 不写 localStorage", async () => {
    view = await mount(<FloatingBar storageKey="view-as" testId="bar"><span>提示</span></FloatingBar>);
    await click(collapseOf());
    expect(window.localStorage.getItem(`${FLOATING_BAR_COLLAPSED_STORAGE_KEY}.view-as`)).toBe("1");
    await view.unmount();
    view = await mount(<FloatingBar storageKey="view-as" testId="bar"><span>提示</span></FloatingBar>);
    expect(rootOf().getAttribute("data-collapsed")).toBe("true");
    await view.unmount();
    view = await mount(<FloatingBar storageKey="other" testId="bar"><span>另一条</span></FloatingBar>);
    expect(rootOf().getAttribute("data-collapsed")).toBe("false");
    await view.unmount();
    window.localStorage.clear();
    view = await mount(<FloatingBar testId="bar"><span>无键条</span></FloatingBar>);
    await click(collapseOf());
    expect(rootOf().getAttribute("data-collapsed")).toBe("true");
    expect(window.localStorage.length).toBe(0);
  });

  it("受控模式不读写 localStorage;宿主不改值时焦点交接作废", async () => {
    const onCollapsedChange = vi.fn();
    window.localStorage.setItem(`${FLOATING_BAR_COLLAPSED_STORAGE_KEY}.ctrl`, "1");
    view = await mount(
      <FloatingBar storageKey="ctrl" collapsed={false} onCollapsedChange={onCollapsedChange} testId="bar">
        <span>受控条</span>
      </FloatingBar>,
    );
    expect(rootOf().getAttribute("data-collapsed")).toBe("false");
    await click(collapseOf());
    expect(onCollapsedChange).toHaveBeenLastCalledWith(true);
    expect(rootOf().getAttribute("data-collapsed")).toBe("false");
    await act(async () => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
    const outside = document.createElement("button");
    outside.setAttribute("data-extra", "outside");
    document.body.appendChild(outside);
    outside.focus();
    await view.rerender(
      <FloatingBar storageKey="ctrl" collapsed onCollapsedChange={onCollapsedChange} testId="bar">
        <span>受控条</span>
      </FloatingBar>,
    );
    expect(rootOf().getAttribute("data-collapsed")).toBe("true");
    expect(document.activeElement).toBe(outside);
    expect(window.localStorage.getItem(`${FLOATING_BAR_COLLAPSED_STORAGE_KEY}.ctrl`)).toBe("1");
  });

  it("collapsible={false} 不画收起按钮与停靠标签;MotionPolicy 档位同步到浮层根", async () => {
    view = await mount(
      <MotionPolicy level="none" wrapper={false} mirrorToDocument={false}>
        <FloatingBar collapsible={false} testId="bar">
          <span>常驻提示</span>
        </FloatingBar>
      </MotionPolicy>,
    );
    expect(document.body.querySelector("[data-test-id='bar-collapse']")).toBeNull();
    expect(document.body.querySelector("[data-test-id='bar-dock']")).toBeNull();
    expect(rootOf().hasAttribute("data-collapsed")).toBe(false);
    expect(rootOf().getAttribute("data-easy-motion")).toBe("none");
  });
});

describe("FloatingBar:底边障碍物让位", () => {
  let innerHeight: PropertyDescriptor | undefined;
  beforeEach(() => {
    innerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
  });
  afterEach(() => {
    if (innerHeight) Object.defineProperty(window, "innerHeight", innerHeight);
  });

  it("edge='bottom' 按几何让开底部障碍物", async () => {
    view = await mount(
      <main style={{ overflowY: "auto" }}>
        <div data-easy-float-avoid="true" data-test-id="obstacle" />
        <FloatingBar edge="bottom" testId="bar">
          <span>底部提示</span>
        </FloatingBar>
      </main>,
    );
    const root = rootOf();
    const obstacle = byTestId(view.host, "obstacle");
    root.getBoundingClientRect = () => ({ top: 730, bottom: 784, left: 400, right: 1000, x: 400, y: 730, width: 600, height: 54, toJSON: () => ({}) }) as DOMRect;
    obstacle.getBoundingClientRect = () => ({ top: 736, bottom: 800, left: 300, right: 1100, x: 300, y: 736, width: 800, height: 64, toJSON: () => ({}) }) as DOMRect;
    await act(async () => {
      window.dispatchEvent(new Event("resize"));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
    expect(root.style.getPropertyValue("--easy-record-nav-lift")).toBe("64px");
  });
});
