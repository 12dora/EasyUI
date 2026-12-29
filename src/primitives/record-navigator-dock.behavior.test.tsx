// @vitest-environment happy-dom
/**
 * 用户风险:悬浮导航条压住吸底的「取消 / 保存」(尤其滚到底、底栏脱离吸附停在更高处时);收起后找不回来、换条记录又弹出来。
 * RecordNavigator 要保证:按几何让开每个横向相交的底部障碍物(停靠标签同样);可收起停靠到右边缘,状态跨记录保持,受控时不碰存储。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, flush, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { UiLocaleProvider } from "../ui-locale";
import { RECORD_NAVIGATOR_WIDTH_CLASS, RecordNavigator, type RecordNavigatorProps } from "./record-navigator";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.querySelectorAll("[data-extra]").forEach((node) => node.remove());
  window.localStorage.clear();
});

const BASE: RecordNavigatorProps = {
  counter: "47 / 412",
  position: "第 3 页第 7 个",
  label: "待办",
  caption: "某某合同",
  onPrev: () => undefined,
  onNext: () => undefined,
  onReturn: () => undefined,
  testId: "nav",
};

function mainLine(root: HTMLElement): HTMLElement {
  return root.querySelector<HTMLElement>("[data-part='record-navigator-main']")!;
}

async function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body): Promise<KeyboardEvent> {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  await act(async () => {
    target.dispatchEvent(event);
  });
  return event;
}

type Rect = { top: number; bottom: number; left: number; right: number };

/** 给节点钉一个布局盒(happy-dom 没有布局,getBoundingClientRect 恒为 0)。 */
function placeAt(element: HTMLElement, { top, bottom, left, right }: Rect) {
  const rect = { top, bottom, left, right, x: left, y: top, width: right - left, height: bottom - top, toJSON: () => ({}) };
  element.getBoundingClientRect = () => rect as DOMRect;
}

/** 让位按帧合并:触发一次重算(窗口尺寸变化)并等过这一帧。 */
async function remeasure() {
  await act(async () => {
    window.dispatchEvent(new Event("resize"));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
}

function liftOf(element: HTMLElement): string {
  return element.style.getPropertyValue("--easy-record-nav-lift");
}

describe("底部障碍物让位(几何)", () => {
  const VIEWPORT = 800;
  // 导航条不抬时:底边离视口底 16px(1rem),高 80,横向 400–1040。
  const BAR: Rect = { top: 704, bottom: 784, left: 400, right: 1040 };
  let innerHeight: PropertyDescriptor | undefined;

  beforeEach(() => {
    innerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerHeight", { configurable: true, value: VIEWPORT });
  });
  afterEach(() => {
    if (innerHeight) Object.defineProperty(window, "innerHeight", innerHeight);
  });

  async function mountWithObstacles(count: number) {
    view = await mount(
      <main style={{ overflowY: "auto" }} data-test-id="scroller">
        {Array.from({ length: count }, (_, index) => (
          <div key={index} data-easy-float-avoid="true" data-test-id={`obstacle-${index}`} />
        ))}
        <RecordNavigator {...BASE} />
      </main>,
    );
    const root = byTestId(document.body, "nav");
    placeAt(root, BAR);
    return { root, obstacle: (index: number) => byTestId(view!.host, `obstacle-${index}`) };
  }

  it("没有布局(jsdom / happy-dom)时不抬", async () => {
    const { root } = await mountWithObstacles(1);
    expect(liftOf(root)).toBe("");
    expect(root.className).toContain("var(--easy-float-nav,0px)");
    expect(root.className).toContain("var(--easy-safe-bottom-viewport,0px)");
  });

  it("吸附在视口底的底栏:抬到它顶边之上(抬升 = 视口底 − 顶边)", async () => {
    const { root, obstacle } = await mountWithObstacles(1);
    placeAt(obstacle(0), { top: 736, bottom: 800, left: 300, right: 1100 });
    await remeasure();
    expect(liftOf(root)).toBe("64px");
  });

  it("滚到底底栏脱离吸附、停在版权页脚之上更高处:按它真实顶边抬,不按高度抬", async () => {
    const { root, obstacle } = await mountWithObstacles(2);
    // 表单底栏停在 640–704(下面是卡片内边距、主区底内边距),版权页脚贴视口底 760–800。
    placeAt(obstacle(0), { top: 640, bottom: 704, left: 300, right: 1100 });
    placeAt(obstacle(1), { top: 760, bottom: 800, left: 0, right: 1440 });
    await remeasure();
    expect(liftOf(root)).toBe("160px");
  });

  it("障碍物在导航条上方够远(不在它的高度带里)时不抬;滚到会相交时才抬", async () => {
    const { root, obstacle } = await mountWithObstacles(1);
    placeAt(obstacle(0), { top: 300, bottom: 364, left: 300, right: 1100 });
    await remeasure();
    expect(liftOf(root)).toBe("");
    placeAt(obstacle(0), { top: 700, bottom: 764, left: 300, right: 1100 });
    await remeasure();
    expect(liftOf(root)).toBe("100px");
  });

  it("障碍物卸载后还原;横向不相交的障碍物不让", async () => {
    const { root, obstacle } = await mountWithObstacles(1);
    placeAt(obstacle(0), { top: 736, bottom: 800, left: 300, right: 1100 });
    await remeasure();
    expect(liftOf(root)).toBe("64px");
    await act(async () => {
      obstacle(0).remove();
    });
    await remeasure();
    expect(liftOf(root)).toBe("");

    const side = document.createElement("div");
    side.setAttribute("data-easy-float-avoid", "true");
    byTestId(view!.host, "scroller").appendChild(side);
    placeAt(side, { top: 736, bottom: 800, left: 0, right: 380 });
    await remeasure();
    expect(liftOf(root)).toBe("");
  });

  it("data-easy-float-avoid=\"false\" 不算障碍物", async () => {
    const { root, obstacle } = await mountWithObstacles(1);
    obstacle(0).setAttribute("data-easy-float-avoid", "false");
    placeAt(obstacle(0), { top: 736, bottom: 800, left: 300, right: 1100 });
    await remeasure();
    expect(liftOf(root)).toBe("");
  });

  it("收起后停靠标签按同一套几何让位", async () => {
    const { obstacle } = await mountWithObstacles(1);
    await click(byTestId(document.body, "nav-collapse"));
    // 量的是不做变换的标签外壳(按钮在里面滑入,动画途中外壳的盒不变)。
    const shell = byTestId(document.body, "nav-dock").parentElement!;
    expect(shell.getAttribute("data-part")).toBe("record-navigator-dock-shell");
    placeAt(shell, { top: 744, bottom: 784, left: 1412, right: 1440 });
    placeAt(obstacle(0), { top: 736, bottom: 800, left: 300, right: 1440 });
    await remeasure();
    expect(liftOf(shell)).toBe("64px");
    expect(shell.className).toContain("var(--easy-record-nav-lift,0px)");
  });
});

describe("让位:嵌套滚动、有界容器与封顶", () => {
  let innerHeight: PropertyDescriptor | undefined;
  beforeEach(() => {
    innerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
  });
  afterEach(() => {
    if (innerHeight) Object.defineProperty(window, "innerHeight", innerHeight);
  });

  async function mountInPane() {
    view = await mount(
      <main style={{ overflowY: "auto" }} data-test-id="scroller">
        <div style={{ overflowY: "auto" }} data-test-id="pane">
          <div data-easy-float-avoid="true" data-test-id="obstacle" />
        </div>
        <RecordNavigator {...BASE} />
      </main>,
    );
    const root = byTestId(document.body, "nav");
    placeAt(root, { top: 704, bottom: 784, left: 400, right: 1040 });
    return { root, obstacle: byTestId(view.host, "obstacle"), pane: byTestId(view.host, "pane"), scroller: byTestId(view.host, "scroller") };
  }

  it("内层滚动容器滚动(scroll 不冒泡)也会重算", async () => {
    const { root, obstacle, pane } = await mountInPane();
    placeAt(obstacle, { top: 736, bottom: 800, left: 300, right: 1100 });
    await act(async () => {
      pane.dispatchEvent(new Event("scroll", { bubbles: false }));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
    expect(liftOf(root)).toBe("64px");
  });

  it("有界滚动容器:被容器裁掉(在它可视范围之外)的障碍物不算", async () => {
    const { root, obstacle, scroller } = await mountInPane();
    placeAt(scroller, { top: 0, bottom: 500, left: 0, right: 1440 });
    placeAt(obstacle, { top: 710, bottom: 774, left: 300, right: 1100 });
    await remeasure();
    expect(liftOf(root)).toBe("");
  });

  it("很高的障碍物:抬升封顶,导航条顶边不出视口", async () => {
    const { root, obstacle } = await mountInPane();
    placeAt(obstacle, { top: -200, bottom: 800, left: 300, right: 1100 });
    await remeasure();
    // 封顶 = 视口 800 − 导航条高 80 − 间距 16。
    expect(liftOf(root)).toBe("704px");
  });
});

function dockOf(): HTMLElement {
  return byTestId(document.body, "nav-dock");
}

describe("收起 / 停靠到右边缘", () => {
  it("收起按钮在两组之间(DOM:主组 → 收起 → 副组,两行时 Tab 顺序 = 视觉顺序);一行时视觉上排到最后", async () => {
    view = await mount(<RecordNavigator {...BASE} size="compact" position="第 12 页 · 第 20 条" />);
    const root = byTestId(document.body, "nav");
    const collapse = byTestId(document.body, "nav-collapse");
    expect(mainLine(root).nextElementSibling).toBe(collapse);
    expect(collapse.nextElementSibling?.getAttribute("data-part")).toBe("record-navigator-detail");
    expect(mainLine(root).contains(collapse)).toBe(false);
    expect(mainLine(root).className).toContain("whitespace-nowrap");
    expect(mainLine(root).className).not.toContain("flex-wrap");
    const classes = collapse.className.split(" ");
    expect(classes).toContain("order-last");
    expect(classes).toContain("group-data-[fit=stacked]/recnav:order-none");
    expect(classes).toContain("group-data-[layout=stacked]/recnav:order-none");
    expect(root.className.split(" ")).toContain("group/recnav");
    expect(root.className.split(" ")).toContain("not-data-[fit]:overflow-hidden");
  });

  it("悬浮版缺省可收起:收起按钮在第 1 行最右,不改导航条宽度、不动上一条 / 下一条", async () => {
    view = await mount(<RecordNavigator {...BASE} />);
    const root = byTestId(document.body, "nav");
    const main = mainLine(root);
    const collapse = byTestId(root, "nav-collapse");
    expect(main.nextElementSibling).toBe(collapse);
    expect(main.firstElementChild?.getAttribute("data-part")).toBe("record-navigator-buttons");
    expect(collapse.getAttribute("aria-label")).toBe("收起");
    expect(collapse.getAttribute("title")).toBe("收起");
    expect(root.className).toContain(RECORD_NAVIGATOR_WIDTH_CLASS);
    expect(root.getAttribute("data-collapsed")).toBe("false");
    // 停靠标签常驻但隐藏(不可交互、读屏忽略)。
    expect(dockOf().hasAttribute("inert")).toBe(true);
    expect(dockOf().getAttribute("aria-hidden")).toBe("true");
  });

  it("点收起:导航条滑向右边缘隐藏,标签出现并获得焦点;点标签:还原,焦点回到收起按钮", async () => {
    view = await mount(<RecordNavigator {...BASE} />);
    const root = byTestId(document.body, "nav");
    const prev = byTestId(root, "nav-prev");
    await click(byTestId(root, "nav-collapse"));
    expect(root.getAttribute("data-collapsed")).toBe("true");
    expect(root.hasAttribute("inert")).toBe(true);
    expect(root.getAttribute("aria-hidden")).toBe("true");
    // 根节点是定位外壳(不变换、收起时不接指针);表面在里面滑走,隐藏的一面过渡 visibility(动画末尾才隐藏)。
    expect(root.className).toContain("pointer-events-none");
    expect(root.className).not.toContain("transform");
    const surface = root.querySelector<HTMLElement>("[data-part='record-navigator-surface']")!;
    expect(surface.className).toContain("invisible");
    expect(surface.className).toContain("transition-[transform,opacity,visibility]");
    expect(dockOf().hasAttribute("inert")).toBe(false);
    // 出现的一面不过渡 visibility:立即可见,焦点交接才能落上去。
    expect(dockOf().className).toContain("transition-[transform,opacity]");
    expect(dockOf().className).not.toContain("invisible");
    expect(dockOf().getAttribute("aria-label")).toBe("展开上一条 / 下一条");
    expect(dockOf().getAttribute("title")).toBe("展开上一条 / 下一条");
    expect(dockOf().parentElement!.className).toMatch(/\bright-0\b/);
    // 焦点环交给 theme.css 的全局 :focus-visible,不再叠一层 ring。
    expect(dockOf().className).not.toContain("ring");
    expect(document.activeElement).toBe(dockOf());
    await click(dockOf());
    expect(root.getAttribute("data-collapsed")).toBe("false");
    expect(root.hasAttribute("inert")).toBe(false);
    expect(dockOf().hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(byTestId(root, "nav-collapse"));
    expect(byTestId(root, "nav-prev")).toBe(prev);
  });

  it("收起状态记在 localStorage:换记录(重新挂载)仍收起;storageKey 分开记", async () => {
    view = await mount(<RecordNavigator {...BASE} />);
    await click(byTestId(document.body, "nav-collapse"));
    expect(window.localStorage.getItem("easyui.recordNav.collapsed")).toBe("1");
    await view.unmount();
    view = await mount(<RecordNavigator {...BASE} counter="48 / 412" />);
    expect(byTestId(document.body, "nav").getAttribute("data-collapsed")).toBe("true");
    await view.unmount();
    view = await mount(<RecordNavigator {...BASE} storageKey="contracts" />);
    expect(byTestId(document.body, "nav").getAttribute("data-collapsed")).toBe("false");
    await click(byTestId(document.body, "nav-collapse"));
    expect(window.localStorage.getItem("easyui.recordNav.collapsed.contracts")).toBe("1");
    await click(dockOf());
    expect(window.localStorage.getItem("easyui.recordNav.collapsed.contracts")).toBeNull();
    expect(window.localStorage.getItem("easyui.recordNav.collapsed")).toBe("1");
  });

  it("存储不可用时照常收起 / 展开(只在本次挂载内记住)", async () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    try {
      view = await mount(<RecordNavigator {...BASE} />);
      await click(byTestId(document.body, "nav-collapse"));
      expect(byTestId(document.body, "nav").getAttribute("data-collapsed")).toBe("true");
    } finally {
      getItem.mockRestore();
      setItem.mockRestore();
    }
  });
});

describe("收起 / 停靠:受控与边界", () => {
  it("受控:collapsed + onCollapsedChange,不读写 localStorage", async () => {
    const onCollapsedChange = vi.fn();
    window.localStorage.setItem("easyui.recordNav.collapsed", "1");
    view = await mount(<RecordNavigator {...BASE} collapsed={false} onCollapsedChange={onCollapsedChange} />);
    const root = byTestId(document.body, "nav");
    expect(root.getAttribute("data-collapsed")).toBe("false");
    await click(byTestId(root, "nav-collapse"));
    expect(onCollapsedChange).toHaveBeenLastCalledWith(true);
    expect(root.getAttribute("data-collapsed")).toBe("false");
    await view.rerender(<RecordNavigator {...BASE} collapsed onCollapsedChange={onCollapsedChange} />);
    expect(root.getAttribute("data-collapsed")).toBe("true");
    await click(dockOf());
    expect(onCollapsedChange).toHaveBeenLastCalledWith(false);
    expect(window.localStorage.getItem("easyui.recordNav.collapsed")).toBe("1");
  });

  it("inline 忽略收起(即使存储里是收起);collapsible={false} 不画收起按钮与标签", async () => {
    window.localStorage.setItem("easyui.recordNav.collapsed", "1");
    view = await mount(<RecordNavigator {...BASE} placement="inline" />);
    const inline = byTestId(view.host, "nav");
    expect(inline.querySelector("[data-test-id='nav-collapse']")).toBeNull();
    expect(document.body.querySelector("[data-test-id='nav-dock']")).toBeNull();
    expect(inline.hasAttribute("data-collapsed")).toBe(false);
    expect(inline.hasAttribute("inert")).toBe(false);
    await view.rerender(<RecordNavigator {...BASE} collapsible={false} />);
    const fixed = byTestId(document.body, "nav");
    expect(fixed.querySelector("[data-test-id='nav-collapse']")).toBeNull();
    expect(document.body.querySelector("[data-test-id='nav-dock']")).toBeNull();
    expect(fixed.hasAttribute("inert")).toBe(false);
  });

  it("收起时 ← / → 照常翻记录", async () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    view = await mount(<RecordNavigator {...BASE} onPrev={onPrev} onNext={onNext} />);
    await click(byTestId(document.body, "nav-collapse"));
    await press("ArrowRight");
    await press("ArrowLeft");
    expect([onPrev.mock.calls.length, onNext.mock.calls.length]).toEqual([1, 1]);
  });

  it("没有 label 时收起按钮自己靠右;英文文案", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <RecordNavigator {...BASE} label={undefined} />
      </UiLocaleProvider>,
    );
    const collapse = byTestId(document.body, "nav-collapse");
    expect(collapse.className.split(" ")).toContain("ml-auto");
    expect(collapse.className.split(" ")).not.toContain("sm:ml-0");
    expect(collapse.getAttribute("aria-label")).toBe("Hide");
    expect(dockOf().getAttribute("aria-label")).toBe("Show navigator");
  });

  it("有 label 时:label 在副组里(返回之前),收起按钮在副组之前(DOM)", async () => {
    view = await mount(<RecordNavigator {...BASE} />);
    const collapse = byTestId(document.body, "nav-collapse");
    const label = byTestId(document.body, "nav-label");
    expect(collapse.className.split(" ")).toContain("ml-auto");
    expect(label.parentElement?.getAttribute("data-part")).toBe("record-navigator-detail");
    expect(label.parentElement?.previousElementSibling).toBe(collapse);
  });
});

describe("收起 / 停靠:状态、焦点与动效档位", () => {
  it("先 inline 后切到悬浮:读回已记住的收起状态", async () => {
    window.localStorage.setItem("easyui.recordNav.collapsed", "1");
    view = await mount(<RecordNavigator {...BASE} placement="inline" />);
    expect(byTestId(view.host, "nav").hasAttribute("data-collapsed")).toBe(false);
    await view.rerender(<RecordNavigator {...BASE} />);
    expect(byTestId(document.body, "nav").getAttribute("data-collapsed")).toBe("true");
  });

  it("受控宿主没跟着改值:这次焦点请求作废,之后外部改值不抢焦点", async () => {
    view = await mount(<RecordNavigator {...BASE} collapsed={false} />);
    await click(byTestId(document.body, "nav-collapse"));
    await act(async () => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
    const outside = document.createElement("button");
    outside.setAttribute("data-extra", "outside");
    document.body.appendChild(outside);
    outside.focus();
    await view.rerender(<RecordNavigator {...BASE} collapsed />);
    expect(document.activeElement).toBe(outside);
  });

  it("浮层根节点带所在 MotionPolicy 的 data-easy-motion(挂在 body 下,继承不到包裹节点)", async () => {
    view = await mount(
      <MotionPolicy level="none" wrapper={false} mirrorToDocument={false}>
        <RecordNavigator {...BASE} />
      </MotionPolicy>,
    );
    expect(byTestId(document.body, "nav").getAttribute("data-easy-motion")).toBe("none");
    expect(dockOf().parentElement!.getAttribute("data-easy-motion")).toBe("none");
    await view.rerender(<RecordNavigator {...BASE} />);
    expect(byTestId(document.body, "nav").hasAttribute("data-easy-motion")).toBe(false);
  });
});
