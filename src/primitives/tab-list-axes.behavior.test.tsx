// @vitest-environment happy-dom
/**
 * 用户风险:竖排页签条仍按 ←/→ 走、指示条还画在底边(宿主只好自绘 marker);`verticalAt` 在窄工作区仍竖排;
 * 页签过多时 `overflow="menu"` 把当前页签收进菜单、或菜单里选了没反应;放进页头时出现两条线、手机上不贴边;
 * `layout="fill"` 不等分、手机上不够 44px 高。减少动态时竖向指示条也不能带过渡。
 * `variant="pill"` 的底色块不跟着当前页签走;字体加载后菜单仍按回退字体的宽度收页签;
 * 英文界面「+N」读屏名仍是中文;菜单代码加载前「+N」位置空着导致页签跳动。
 */
import { act, useRef, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useWorkspaceObserver } from "../shell/workspace";
import { overflowTabIndices } from "./tab-overflow";
import { TabList, type TabDefinition, type TabListProps } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 「+N」菜单分包由本文件的闸门控制:`loadOverflowMenu()` 放行前它不会到位,
// 「加载前先是占位」的断言不依赖导入快慢(并行负载下真实导入可能在首次渲染前就完成)。
const menuGate = vi.hoisted(() => {
  let release: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { opened, release: () => release() };
});
vi.mock("./tab-overflow-menu", async () => {
  await menuGate.opened;
  return vi.importActual<typeof import("./tab-overflow-menu")>("./tab-overflow-menu");
});

const TAB_WIDTH = 80;
const TAB_HEIGHT = 36;
const DESCRIPTORS = ["offsetLeft", "offsetTop", "offsetWidth", "offsetHeight", "clientWidth"] as const;
const originals = new Map(DESCRIPTORS.map((name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)]));
const originalObserver = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

let view: MountedView | null = null;
/** `overflow="menu"` 外框的可用宽度(px)。 */
let frameWidth = 0;
/** 页签宽度(模拟网页字体加载前后宽度不同)。 */
let tabWidth = TAB_WIDTH;

function siblingsBefore(node: HTMLElement): number {
  const tabs = Array.from(node.parentElement?.querySelectorAll('[role="tab"]') ?? []);
  return tabs.indexOf(node);
}

function isTab(node: HTMLElement): boolean {
  return node.getAttribute("role") === "tab";
}

function isVertical(node: HTMLElement): boolean {
  return node.parentElement?.getAttribute("aria-orientation") === "vertical";
}

/** happy-dom 不排版:横向页签依次排成一行(宽 80),竖向页签排成一列(高 36);外框宽度取 `frameWidth`。 */
function define(name: (typeof DESCRIPTORS)[number], get: (node: HTMLElement) => number) {
  Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get(this: HTMLElement) { return get(this); } });
}

function installLayout() {
  define("offsetWidth", (node) => (isTab(node) ? tabWidth : 0));
  define("offsetHeight", (node) => (isTab(node) ? TAB_HEIGHT : 0));
  define("offsetLeft", (node) => (isTab(node) && !isVertical(node) ? siblingsBefore(node) * tabWidth : 0));
  define("offsetTop", (node) => (isTab(node) && isVertical(node) ? siblingsBefore(node) * TAB_HEIGHT : 0));
  define("clientWidth", (node) => (node.getAttribute("data-part") === "tab-list-frame" ? frameWidth : 0));
}

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: Element[] = [];
  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element) {
    this.observed.push(target);
  }
  unobserve() {}
  disconnect() {
    this.observed = [];
  }
  fire(entries: ResizeObserverEntry[] = []) {
    this.callback(entries, this as unknown as ResizeObserver);
  }
}

const TABS: readonly TabDefinition[] = ["a", "b", "c", "d", "e"].map((key) => ({ key, label: `Tab ${key}`, testId: `tab-${key}` }));

function Strip(props: Partial<TabListProps>) {
  const [active, setActive] = useState("a");
  return <TabList idBase="x" aria-label="Sections" tabs={TABS} activeKey={active} onSelect={setActive} testId="strip" {...props} />;
}

/** 模拟 AppShell 的 `<main>`:向工作区 store 发布宽度。 */
function Workspace({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useWorkspaceObserver(ref);
  return (
    <div ref={ref} data-test-id="workspace">
      {children}
    </div>
  );
}

async function publishWorkspaceWidth(width: number) {
  const workspace = byTestId(view!.host, "workspace");
  const observer = FakeResizeObserver.instances.find((instance) => instance.observed.includes(workspace));
  await act(async () => observer?.fire([{ target: workspace, contentRect: { width, height: 0 }, contentBoxSize: [{ inlineSize: width, blockSize: 0 }] } as unknown as ResizeObserverEntry]));
}

/** 等「+N」菜单的按需代码到位(React.lazy)。 */
async function loadOverflowMenu() {
  menuGate.release();
  await act(async () => {
    await import("./tab-overflow-menu");
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** 外框内容宽度变化:经 useElementSize 的观察者通知。 */
async function resizeFrame(frame: HTMLElement, width: number) {
  frameWidth = width;
  const observer = FakeResizeObserver.instances.find((instance) => instance.observed.includes(frame));
  await act(async () => observer?.fire([{ target: frame, contentRect: { width, height: 0 } } as unknown as ResizeObserverEntry]));
}

function list(): HTMLElement {
  return byTestId(view!.host, "strip");
}

function indicator(): HTMLElement {
  return byTestId(view!.host, "strip-indicator");
}

async function press(key: string) {
  await act(async () => {
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

function selected(): string | undefined {
  return Array.from(view!.host.querySelectorAll('[role="tab"][aria-selected="true"]')).map((node) => node.getAttribute("data-test-id"))[0];
}

beforeEach(() => {
  installLayout();
  installReducedMotion(false);
  frameWidth = 0;
  tabWidth = TAB_WIDTH;
  FakeResizeObserver.instances = [];
  Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, writable: true, value: FakeResizeObserver });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
  if (originalObserver) Object.defineProperty(globalThis, "ResizeObserver", originalObserver);
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
});

describe("TabList · orientation", () => {
  it("vertical:↑/↓ 切换、←/→ 不处理,aria-orientation 与竖排类就位", async () => {
    view = await mount(<Strip orientation="vertical" />);
    expect(list().getAttribute("aria-orientation")).toBe("vertical");
    expect(list().getAttribute("data-orientation")).toBe("vertical");
    for (const token of ["flex", "flex-col", "border-s", "border-hairline"]) expect(list().className.split(/\s+/)).toContain(token);
    expect(list().className).not.toContain("overflow-x-auto");
    expect(list().className).not.toContain("border-b");
    expect(byTestId(view.host, "tab-a").className).toContain("w-full text-start");

    byTestId(view.host, "tab-a").focus();
    await press("ArrowDown");
    expect(selected()).toBe("tab-b");
    await press("ArrowRight");
    expect(selected()).toBe("tab-b");
    await press("ArrowUp");
    await press("ArrowUp");
    expect(selected()).toBe("tab-e");
  });

  it("vertical:指示条在起始边 3px,translateY + scaleY", async () => {
    view = await mount(<Strip orientation="vertical" />);
    expect(indicator().getAttribute("data-axis")).toBe("y");
    for (const token of ["start-0", "top-0", "w-0.75", "origin-top", "bg-action"]) expect(indicator().className.split(/\s+/)).toContain(token);
    expect(indicator().style.transform).toBe(`translateY(0px) scaleY(${TAB_HEIGHT})`);
    await click(byTestId(view.host, "tab-c"));
    expect(indicator().style.transform).toBe(`translateY(${TAB_HEIGHT * 2}px) scaleY(${TAB_HEIGHT})`);
  });

  it("plain 竖排也画指示条,页签不加皮肤类", async () => {
    view = await mount(<Strip orientation="vertical" variant="plain" />);
    expect(list().className).toBe("relative flex flex-col");
    expect(byTestId(view.host, "tab-a").className).toBe("easy-hit w-full text-start");
    expect(indicator().style.transform).toBe(`translateY(0px) scaleY(${TAB_HEIGHT})`);
  });

  it("减少动态:竖向指示条不挂过渡", async () => {
    installReducedMotion(true);
    view = await mount(<Strip orientation="vertical" />);
    await click(byTestId(view.host, "tab-b"));
    expect(indicator().className).not.toContain("transition-");
  });

  it("verticalAt:不在工作区或工作区不够宽时横排,达到断点才竖排", async () => {
    view = await mount(
      <Workspace>
        <Strip orientation="vertical" verticalAt="ws-lg" />
      </Workspace>,
    );
    expect(list().getAttribute("data-orientation")).toBe("horizontal");
    await publishWorkspaceWidth(600);
    expect(list().getAttribute("data-orientation")).toBe("horizontal");
    byTestId(view.host, "tab-a").focus();
    await press("ArrowRight");
    expect(selected()).toBe("tab-b");
    await publishWorkspaceWidth(1024);
    expect(list().getAttribute("aria-orientation")).toBe("vertical");
    expect(indicator().getAttribute("data-axis")).toBe("y");
  });
});

describe("TabList · overflow", () => {
  it("overflowTabIndices:放得下 / 宽度未知时不收;当前页签总是留下", () => {
    expect(overflowTabIndices([80, 80, 80], 240, 56, 0)).toEqual([]);
    expect(overflowTabIndices([80, 80, 80], 0, 56, 0)).toEqual([]);
    expect(overflowTabIndices([80, 80, 80, 80, 80], 250, 56, 0)).toEqual([2, 3, 4]);
    expect(overflowTabIndices([80, 80, 80, 80, 80], 250, 56, 3)).toEqual([1, 2, 4]);
  });

  it("menu:放不下的页签进「+N」菜单,选中后回到条上;条变宽后菜单消失", async () => {
    frameWidth = 250;
    view = await mount(<Strip overflow="menu" />);
    const frame = view.host.querySelector<HTMLElement>("[data-part='tab-list-frame']")!;
    expect(frame.className).toContain("border-b");
    expect(list().className).toContain("overflow-hidden");
    expect(list().className).not.toContain("overflow-x-auto");
    expect(view.host.querySelectorAll('[role="tab"]')).toHaveLength(2);
    // 本文件第一次用到「+N」:菜单代码还没到,先是同尺寸的 aria-disabled 占位按钮,读屏名已是「更多页签（3）」。
    const placeholder = view.host.querySelector("[data-part='tab-overflow-placeholder']");
    expect(placeholder?.tagName).toBe("BUTTON");
    expect(placeholder?.getAttribute("aria-disabled")).toBe("true");
    expect(placeholder?.hasAttribute("aria-hidden")).toBe(false);
    expect(placeholder?.querySelector(".sr-only")?.textContent).toBe("更多页签（3）");
    expect(placeholder?.querySelector("[aria-hidden='true'].tabular-nums")?.textContent).toBe("+3");
    await loadOverflowMenu();
    const more = byTestId(view.host, "strip-more");
    expect(more.textContent).toContain("更多页签（3）");
    expect(more.textContent).toContain("+3");

    await click(more);
    await click(byTestId(document.body, "strip-more-item-d"));
    expect(selected()).toBe("tab-d");
    expect(Array.from(view.host.querySelectorAll('[role="tab"]')).map((node) => node.getAttribute("data-test-id"))).toEqual(["tab-a", "tab-d"]);
    expect(indicator().style.transform).toBe(`translateX(${TAB_WIDTH}px) scaleX(${TAB_WIDTH})`);

    await resizeFrame(frame, 600);
    expect(view.host.querySelectorAll('[role="tab"]')).toHaveLength(5);
    expect(view.host.querySelector("[data-test-id='strip-more']")).toBeNull();
  });

  it("menu:收进菜单的页签移入 / 聚焦回调 onTabIntent 一次;触摸不重复,禁用项与「+N」按钮不触发", async () => {
    frameWidth = 250;
    const onTabIntent = vi.fn();
    const tabs = TABS.map((tab) => (tab.key === "e" ? { ...tab, disabled: true } : tab));
    view = await mount(<Strip overflow="menu" tabs={tabs} onTabIntent={onTabIntent} />);
    await loadOverflowMenu();
    const more = byTestId(view.host, "strip-more");
    await act(async () => {
      more.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse", relatedTarget: null }));
    });
    expect(onTabIntent).not.toHaveBeenCalled();
    await click(more);
    // 打开菜单时焦点落到第一项(c):聚焦即一次接触。
    expect(onTabIntent.mock.calls).toEqual([["c"]]);
    onTabIntent.mockClear();
    const item = byTestId(document.body, "strip-more-item-d");
    await act(async () => {
      item.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "touch", relatedTarget: null }));
      item.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "touch", relatedTarget: null }));
      item.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(onTabIntent).toHaveBeenCalledTimes(1);
    expect(onTabIntent).toHaveBeenCalledWith("d");
    await act(async () => {
      byTestId(document.body, "strip-more-item-e").dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse", relatedTarget: null }));
    });
    expect(onTabIntent).toHaveBeenCalledTimes(1);
  });

  it("menu:链接页签的菜单项(RouterLink)触发 onTabIntent;方向键在菜单里移动焦点,每项一次", async () => {
    frameWidth = 250;
    const onTabIntent = vi.fn();
    const tabs = TABS.map((tab) => (tab.key === "d" ? { ...tab, href: "/d" } : tab));
    view = await mount(<Strip overflow="menu" tabs={tabs} onTabIntent={onTabIntent} />);
    await loadOverflowMenu();
    await click(byTestId(view.host, "strip-more"));
    expect(byTestId(document.body, "strip-more-item-d").tagName).toBe("A");
    expect(onTabIntent.mock.calls).toEqual([["c"]]);
    await press("ArrowDown");
    expect(document.activeElement).toBe(byTestId(document.body, "strip-more-item-d"));
    await press("ArrowDown");
    expect(onTabIntent.mock.calls).toEqual([["c"], ["d"], ["e"]]);
  });

  it("menu:locale / labels 决定「+N」文案", async () => {
    frameWidth = 250;
    view = await mount(<Strip overflow="menu" locale="en" labels={{ moreTabsShort: (count) => `${count} more` }} />);
    const slot = view.host.querySelector<HTMLElement>("[data-part='tab-overflow']")!;
    await loadOverflowMenu();
    const more = byTestId(view.host, "strip-more");
    expect(more.textContent).toContain("More tabs (3)");
    expect(more.textContent).toContain("3 more");
    expect(slot.querySelector("[data-part='tab-overflow-placeholder']")).toBeNull();
  });

  it("scroll(underline 缺省)横向滚动、滚动条隐藏;plain 不加", async () => {
    view = await mount(<Strip />);
    expect(list().className).toContain("overflow-x-auto");
    expect(list().className.split(/\s+/)).toContain("scrollbar-hide");
    await view.rerender(<Strip variant="plain" />);
    expect(list().className).not.toContain("overflow-x-auto");
  });
});

describe("TabList · bleed / anchor / layout", () => {
  it("bleed=shell 贴外壳边;anchor=header-line 去自身底线并压到父级线上", async () => {
    view = await mount(<Strip bleed="shell" anchor="header-line" />);
    const tokens = list().className.split(/\s+/);
    expect(tokens).toContain("max-md:-mx-[var(--app-shell-main-px,0px)]");
    expect(tokens).toContain("max-md:px-[var(--app-shell-main-px,0px)]");
    expect(tokens).toContain("-mb-px");
    expect(tokens).not.toContain("border-b");
    expect(indicator().className).toContain("bottom-0");
  });

  it("layout=fill:等分整行、居中、手机至少 44px,指示条照常", async () => {
    view = await mount(<Strip layout="fill" />);
    expect(list().getAttribute("data-layout")).toBe("fill");
    expect(list().className).toContain("w-full");
    const tab = byTestId(view.host, "tab-a").className.split(/\s+/);
    for (const token of ["flex-1", "min-w-0", "justify-center", "max-md:min-h-11"]) expect(tab).toContain(token);
    expect(tab).not.toContain("shrink-0");
    expect(view.host.querySelectorAll("[data-tab-indicator]")).toHaveLength(1);
    expect(indicator().style.transform).toBe(`translateX(0px) scaleX(${TAB_WIDTH})`);
  });
});

function tabIds(): (string | null)[] {
  return Array.from(view!.host.querySelectorAll('[role="tab"]')).map((node) => node.getAttribute("data-test-id"));
}

describe("TabList · overflow measurement", () => {
  it("非 menu 不测量:从 menu 切回 scroll,页签全部回到条上、没有外框与「+N」", async () => {
    frameWidth = 250;
    view = await mount(<Strip overflow="menu" />);
    expect(tabIds()).toHaveLength(2);
    await view.rerender(<Strip overflow="scroll" />);
    expect(tabIds()).toHaveLength(5);
    expect(view.host.querySelector("[data-part='tab-list-frame']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='strip-more']")).toBeNull();
  });

  it("plain + menu:无皮肤的页签也不压缩、不折行", async () => {
    frameWidth = 600;
    view = await mount(<Strip overflow="menu" variant="plain" />);
    expect(byTestId(view.host, "tab-a").className).toBe("easy-hit [@media(pointer:coarse)]:min-h-11 shrink-0 whitespace-nowrap");
  });

  it("网页字体就绪后清空宽度缓存重量:变窄后页签全部回到条上", async () => {
    let ready: () => void = () => {};
    const fonts = { ready: new Promise<void>((resolve) => (ready = resolve)) };
    Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
    try {
      frameWidth = 250;
      view = await mount(<Strip overflow="menu" />);
      expect(tabIds()).toEqual(["tab-a", "tab-b"]);
      tabWidth = 50;
      await act(async () => ready());
      expect(tabIds()).toHaveLength(5);
    } finally {
      delete (document as unknown as Record<string, unknown>).fonts;
    }
  });
});

describe("TabList · pill", () => {
  it("当前页签的底色块就是指示条:圆角 + action 浅底,随选中滑动并带交叉轴尺寸", async () => {
    view = await mount(<Strip variant="pill" />);
    expect(list().getAttribute("data-variant")).toBe("pill");
    const tokens = list().className.split(/\s+/);
    expect(tokens).toContain("gap-1");
    expect(tokens).not.toContain("border-b");
    expect(indicator().getAttribute("data-tab-indicator")).toBe("pill");
    for (const token of ["rounded-[var(--radius-control)]", "bg-action-soft"]) expect(indicator().className.split(/\s+/)).toContain(token);
    expect(indicator().className).not.toContain("h-0.5");
    await click(byTestId(view.host, "tab-b"));
    expect(indicator().style.transform).toBe(`translate(${TAB_WIDTH}px, 0px)`);
    expect(indicator().style.width).toBe(`${TAB_WIDTH}px`);
    expect(indicator().style.height).toBe(`${TAB_HEIGHT}px`);
    expect(byTestId(view.host, "tab-b").className).toContain("text-action-ink");
    expect(byTestId(view.host, "tab-b").className).toContain("relative z-[1]");
    expect(byTestId(view.host, "tab-a").className).toContain("text-ink-soft");
  });

  it("竖向 pill:底色块沿列滑动;减少动态时不挂过渡", async () => {
    installReducedMotion(true);
    view = await mount(<Strip variant="pill" orientation="vertical" />);
    await click(byTestId(view.host, "tab-c"));
    expect(indicator().style.transform).toBe(`translate(0px, ${TAB_HEIGHT * 2}px)`);
    expect(indicator().style.width).toBe(`${TAB_WIDTH}px`);
    expect(indicator().className).not.toContain("transition-");
  });

  it("plain 仍是线形指示条", async () => {
    view = await mount(<Strip variant="plain" />);
    expect(indicator().getAttribute("data-tab-indicator")).toBe("line");
    expect(indicator().className).toContain("h-0.5");
  });
});

describe("TabList · overflow=menu + trailing", () => {
  const trailing = <button type="button" data-test-id="strip-trailing">原币</button>;

  it("底线在单行不换行的外框上,trailing 不折行、自己不画底线", async () => {
    frameWidth = 600;
    view = await mount(<Strip overflow="menu" trailing={trailing} />);
    const frame = view.host.querySelector<HTMLElement>("[data-part='tab-list-frame']")!;
    const tokens = frame.className.split(/\s+/);
    expect(tokens).toEqual(expect.arrayContaining(["flex", "border-b", "border-hairline", "items-center"]));
    expect(tokens).not.toContain("flex-wrap");
    const slot = view.host.querySelector<HTMLElement>("[data-part='tab-list-trailing']")!;
    expect(slot.className.split(/\s+/)).toContain("flex-nowrap");
    expect(slot.className.split(/\s+/)).not.toContain("border-b");
  });

  it("页签可用宽度要扣掉 trailing 的宽度:外框同宽时多收进「+N」", async () => {
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      const width = this.getAttribute("data-part") === "tab-list-trailing" ? 100 : 0;
      return { width, height: 0, top: 0, left: 0, right: width, bottom: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    };
    try {
      frameWidth = 400;
      view = await mount(<Strip overflow="menu" />);
      const withoutTrailing = view.host.querySelectorAll('[role="tab"]').length;
      await view.unmount();
      view = await mount(<Strip overflow="menu" trailing={trailing} />);
      expect(view.host.querySelectorAll('[role="tab"]').length).toBeLessThan(withoutTrailing);
      // 400 - 100(trailing) - 12(列间距) = 288:预留「+N」56 后装得下 2 个 80 宽的页签。
      expect(view.host.querySelectorAll('[role="tab"]')).toHaveLength(2);
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original;
    }
  });
});
