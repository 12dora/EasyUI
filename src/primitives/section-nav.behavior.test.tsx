// @vitest-environment happy-dom
/**
 * 用户风险:长设置页的目录高亮停在上一节(点的时候上一节还压在带子里)、短的末节点了像没反应、
 * 粘性目录钻到吸顶页眉底下、手机上胶囊条当前项滚出视野。
 *
 * 判定规则由 `scroll-spy-model.test.ts` 钉着;这里钉住组件与 DOM 打交道的几件事:滚动区取工作区 `<main>`、
 * 当前项是**跨过判定线的分节里最靠下的那个**、到底取最靠下的那个、点一下立刻高亮且滚动途中不被顶掉、
 * 到站后刚点的那一项仍算数、粘性目录让开的那一条现量而来、列尾空白、文案 / testId / aria-current。
 * happy-dom 不排版,矩形与滚动几何都由用例说了算。
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { SectionNav, type SectionNavItem, type SectionNavProps } from "./section-nav";

interface Box {
  top: number;
  bottom: number;
}

const ITEMS: readonly SectionNavItem[] = [
  { id: "section-a", key: "a", label: "基本信息" },
  { id: "section-b", key: "b", label: "通知" },
  { id: "section-c", key: "c", label: "高级" },
];

/** 滚动区:顶边 0、高 600;没有吸顶页眉时落点线 = 16px。 */
const ROOT_BOX: Box = { top: 0, bottom: 600 };
const LINE = 16;

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let main: HTMLElement;
let column: HTMLElement;
let host: HTMLElement;
let root: Root;
let boxes: Record<string, Box>;
let scrolls: ScrollToOptions[];
/** 胶囊条的横向几何(相对视口的 left / width);列表按 `list` 取。 */
let strips: Record<string, { left: number; width: number }>;
const originalRect = Element.prototype.getBoundingClientRect;

function rectOf(box: Box): DOMRect {
  return { top: box.top, bottom: box.bottom, height: box.bottom - box.top, left: 0, right: 0, width: 0, x: 0, y: box.top, toJSON: () => ({}) } as DOMRect;
}

function setScroll(scrollTop: number, scrollHeight: number, clientHeight = 600): void {
  for (const [key, value] of Object.entries({ scrollTop, scrollHeight, clientHeight })) {
    Object.defineProperty(main, key, { value, configurable: true });
  }
}

beforeEach(() => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  scrolls = [];
  boxes = {};
  strips = {};
  main = document.createElement("main");
  main.style.overflowY = "auto";
  host = document.createElement("div");
  column = document.createElement("div");
  main.append(host, column);
  for (const item of ITEMS) {
    const section = document.createElement("section");
    section.id = item.id;
    column.append(section);
  }
  document.body.append(main);
  Object.defineProperty(main, "scrollTo", { value: (options: ScrollToOptions) => scrolls.push(options), configurable: true });
  setScroll(0, 2000);
  Element.prototype.getBoundingClientRect = function getRect(this: Element): DOMRect {
    if (this === main) return rectOf(ROOT_BOX);
    const strip = strips[this.getAttribute("data-section-id") ?? (this.getAttribute("data-part") === "section-nav-list" ? "list" : "")];
    if (strip) return { ...rectOf({ top: 0, bottom: 32 }), left: strip.left, right: strip.left + strip.width, width: strip.width, x: strip.left };
    const box = this.id ? boxes[this.id] : undefined;
    return rectOf(box ?? { top: 0, bottom: 0 });
  };
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  main.remove();
  Element.prototype.getBoundingClientRect = originalRect;
});

function render(props: Partial<SectionNavProps> = {}): void {
  act(() => {
    root.render(<SectionNav items={ITEMS} testId="nav" {...props} />);
  });
}

function nav(): HTMLElement {
  return host.querySelector<HTMLElement>('[data-test-id="nav"]')!;
}

function activeKey(): string | null {
  const current = host.querySelector<HTMLElement>('[aria-current="location"]');
  return current?.getAttribute("data-test-id")?.replace("nav-", "") ?? null;
}

function click(key: string): void {
  act(() => {
    host.querySelector<HTMLElement>(`[data-test-id="nav-${key}"]`)!.click();
  });
}

async function settle(ms = 20): Promise<void> {
  await act(async () => {
    main.dispatchEvent(new Event("scroll"));
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe("外观与文案", () => {
  it("宽版是粘性目录:标题「本页目录」、导航读屏名同名、每项是指向分节的锚点", () => {
    render({ layout: "rail" });
    expect(nav().tagName).toBe("NAV");
    expect(nav().getAttribute("data-layout")).toBe("rail");
    expect(nav().getAttribute("aria-label")).toBe("本页目录");
    expect(nav().className).toContain("sticky");
    expect(host.querySelector('[data-part="section-nav-title"]')?.textContent).toBe("本页目录");
    expect(host.querySelector('[data-test-id="nav-b"]')?.getAttribute("href")).toBe("#section-b");
  });

  it("英文文案、labels 覆盖与 aria-label 优先", () => {
    render({ locale: "en" });
    expect(nav().getAttribute("aria-label")).toBe("On this page");
    render({ labels: { title: "目录" } });
    expect(nav().getAttribute("aria-label")).toBe("目录");
    expect(host.querySelector('[data-part="section-nav-title"]')?.textContent).toBe("目录");
    // 标题与读屏名同一来源:传了 aria-label,看得见的标题也跟着它。
    render({ labels: { title: "目录" }, "aria-label": "设置分节" });
    expect(nav().getAttribute("aria-label")).toBe("设置分节");
    expect(host.querySelector('[data-part="section-nav-title"]')?.textContent).toBe("设置分节");
  });

  it("胶囊条:不吸顶、不带标题,条内横向滚动", () => {
    render({ layout: "pills" });
    expect(nav().getAttribute("data-layout")).toBe("pills");
    expect(nav().className).not.toContain("sticky");
    expect(host.querySelector('[data-part="section-nav-title"]')).toBeNull();
    expect(host.querySelector('[data-part="section-nav-list"]')?.className).toContain("overflow-x-auto");
  });

  it("没判过时当前项回落到第一项", () => {
    render();
    expect(activeKey()).toBe("a");
  });
});

describe("位置规则", () => {
  it("取跨过判定线的分节里最靠下的那个", async () => {
    boxes = { "section-a": { top: -300, bottom: 20 }, "section-b": { top: 20, bottom: 300 }, "section-c": { top: 300, bottom: 560 } };
    render();
    await settle();
    expect(activeKey()).toBe("b");
  });

  it("一个都没跨过时取最靠上的那个", async () => {
    boxes = { "section-a": { top: 100, bottom: 400 }, "section-b": { top: 400, bottom: 700 }, "section-c": { top: 700, bottom: 900 } };
    render();
    await settle();
    expect(activeKey()).toBe("a");
  });

  it("滚动区到底时取最靠下的那个(短的末节够不到判定线)", async () => {
    boxes = { "section-a": { top: -600, bottom: -300 }, "section-b": { top: -300, bottom: 400 }, "section-c": { top: 400, bottom: 520 } };
    setScroll(1400, 2000);
    render();
    await settle();
    expect(activeKey()).toBe("c");
  });

  it("首帧就判一次,而不是一律回落到第一项", () => {
    boxes = { "section-a": { top: -900, bottom: -600 }, "section-b": { top: -600, bottom: 200 }, "section-c": { top: 200, bottom: 460 } };
    setScroll(900, 2000);
    render();
    expect(activeKey()).toBe("b");
  });

  it("当前项变化时回调 onActiveChange", async () => {
    const seen: string[] = [];
    boxes = { "section-a": { top: -300, bottom: 20 }, "section-b": { top: 20, bottom: 300 }, "section-c": { top: 300, bottom: 560 } };
    render({ onActiveChange: (id) => seen.push(id) });
    await settle();
    expect(seen).toEqual(["section-b"]);
  });
});

describe("点击", () => {
  beforeEach(() => {
    boxes = { "section-a": { top: -300, bottom: 20 }, "section-b": { top: 20, bottom: 300 }, "section-c": { top: 300, bottom: 560 } };
  });

  it("点下去就是当前项,不等滚动落位;落点自己算 scrollTop", async () => {
    render();
    await settle();
    click("c");
    expect(activeKey()).toBe("c");
    expect(scrolls.at(-1)).toEqual({ top: 300 - LINE, behavior: "smooth" });
  });

  it("滚动途中不被掠过的分节顶掉", async () => {
    render();
    await settle();
    click("c");
    await settle(10);
    expect(activeKey()).toBe("c");
  });

  it("到站后够不到判定线的落点仍算刚点的那一项", async () => {
    render();
    await settle();
    click("c");
    boxes = { "section-a": { top: -600, bottom: -300 }, "section-b": { top: -300, bottom: 260 }, "section-c": { top: 260, bottom: 380 } };
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(activeKey()).toBe("c");
  });

  it("带修饰键的点击交给浏览器(新标签页打开锚点),不滚动", async () => {
    render();
    await settle();
    act(() => {
      host.querySelector<HTMLElement>('[data-test-id="nav-c"]')!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
    });
    expect(scrolls).toEqual([]);
  });
});

describe("粘性目录让开吸顶页眉", () => {
  /** 吸住的 `PageHeader sticky`(`-top-px`):滚动区上内边距 24,页眉下沿 88。 */
  function stickHeader(): void {
    main.style.paddingTop = "24px";
    const header = document.createElement("div");
    header.id = "page-header";
    header.setAttribute("data-part", "page-header");
    header.setAttribute("data-sticky", "");
    header.style.position = "sticky";
    header.style.top = "-1px";
    main.prepend(header);
    boxes = { "page-header": { top: 23, bottom: 88 }, "section-a": { top: 100, bottom: 400 }, "section-b": { top: 400, bottom: 700 }, "section-c": { top: 700, bottom: 900 } };
  }

  it("量不到吸顶页眉时不写变量,由 var() 的兜底值接着用", async () => {
    render();
    await settle();
    expect(nav().style.getPropertyValue("--easy-section-nav-top")).toBe("");
  });

  it("页眉吸住时写 sticky 口径的下沿 + 16px(目录顶边与分节落点对齐)", async () => {
    stickHeader();
    render();
    await settle();
    expect(nav().style.getPropertyValue("--easy-section-nav-top")).toBe(`${88 - 24 + 16}px`);
  });

  it("在 SplitPane 侧栏里时写在分栏根上 —— 侧栏的 sideStickyTop 读它", async () => {
    stickHeader();
    const split = document.createElement("div");
    split.setAttribute("data-part", "split-pane");
    const side = document.createElement("div");
    side.setAttribute("data-part", "split-pane-side");
    host.replaceWith(split);
    split.append(side);
    side.append(host);
    render();
    await settle();
    expect(split.style.getPropertyValue("--easy-section-nav-top")).toBe(`${88 - 24 + 16}px`);
    expect(nav().style.getPropertyValue("--easy-section-nav-top")).toBe("");
  });

  it("点击的落点让开页眉(落点线 = 页眉下沿 + 16px)", async () => {
    stickHeader();
    render();
    await settle();
    click("c");
    expect(scrolls.at(-1)).toEqual({ top: 700 - (88 + 16), behavior: "smooth" });
  });
});

describe("列尾空白", () => {
  it("写在分节所在列上,SectionNav.Tail 读它", async () => {
    boxes = { "section-a": { top: 100, bottom: 400 }, "section-b": { top: 400, bottom: 700 }, "section-c": { top: 700, bottom: 820 } };
    render();
    await settle();
    expect(column.style.getPropertyValue("--easy-section-tail")).toBe(`${600 - LINE - 120}px`);
    const tailHost = document.createElement("div");
    column.append(tailHost);
    const tailRoot = createRoot(tailHost);
    act(() => tailRoot.render(<SectionNav.Tail testId="tail" />));
    const tail = tailHost.querySelector('[data-test-id="tail"]');
    expect(tail?.getAttribute("aria-hidden")).toBe("true");
    expect(tail?.className).toContain("h-[var(--easy-section-tail,0px)]");
    act(() => tailRoot.unmount());
  });
});

describe("胶囊条把当前项滚进条内视野", () => {
  function list(): HTMLElement {
    return host.querySelector<HTMLElement>('[data-part="section-nav-list"]')!;
  }

  beforeEach(() => {
    // 条宽 200,三颗胶囊各 120 宽并排:c 在右边看不见。
    strips = { list: { left: 0, width: 200 }, "section-a": { left: 0, width: 120 }, "section-b": { left: 128, width: 120 }, "section-c": { left: 256, width: 120 } };
    boxes = { "section-a": { top: 100, bottom: 400 }, "section-b": { top: 400, bottom: 700 }, "section-c": { top: 700, bottom: 900 } };
  });

  it("当前项在右边看不见时往右滚到它露全,不碰纵向滚动", async () => {
    render({ layout: "pills" });
    Object.defineProperty(list(), "clientWidth", { value: 200, configurable: true });
    expect(list().scrollLeft).toBe(0);
    boxes = { "section-a": { top: -600, bottom: -300 }, "section-b": { top: -300, bottom: 0 }, "section-c": { top: 0, bottom: 300 } };
    await settle();
    expect(activeKey()).toBe("c");
    expect(list().scrollLeft).toBe(256 + 120 - 200 + 8);
    expect(scrolls).toEqual([]);
  });

  it("当前项在左边看不见时往左滚回来", async () => {
    boxes = { "section-a": { top: -600, bottom: -300 }, "section-b": { top: -300, bottom: 0 }, "section-c": { top: 0, bottom: 300 } };
    render({ layout: "pills" });
    Object.defineProperty(list(), "clientWidth", { value: 200, configurable: true });
    await settle();
    expect(activeKey()).toBe("c");
    // 条已滚到 300:a 的视觉位置在条左边外面(−300)。
    list().scrollLeft = 300;
    strips["section-a"] = { left: -300, width: 120 };
    boxes = { "section-a": { top: 100, bottom: 400 }, "section-b": { top: 400, bottom: 700 }, "section-c": { top: 700, bottom: 900 } };
    await settle();
    expect(activeKey()).toBe("a");
    expect(list().scrollLeft).toBe(0);
    expect(scrolls).toEqual([]);
  });
});

describe("分节晚到 / 重挂", () => {
  it("分节晚于目录挂载:出现后第一次滚动就接上工作区滚动区,点击能滚", async () => {
    const sections = [...column.children];
    for (const section of sections) section.remove();
    render();
    for (const section of sections) column.append(section);
    boxes = { "section-a": { top: -300, bottom: 20 }, "section-b": { top: 20, bottom: 300 }, "section-c": { top: 300, bottom: 560 } };
    await settle();
    expect(activeKey()).toBe("b");
    // 接上之后滚动区就是 <main>:再滚一下照常判。
    boxes = { "section-a": { top: -600, bottom: -300 }, "section-b": { top: -300, bottom: 10 }, "section-c": { top: 10, bottom: 300 } };
    await settle();
    expect(activeKey()).toBe("c");
    click("a");
    expect(scrolls.at(-1)?.behavior).toBe("smooth");
  });

  it("目标还不在文档里时点击不高亮也不滚", async () => {
    column.querySelector("#section-c")!.remove();
    render();
    await settle();
    click("c");
    expect(activeKey()).toBe("a");
    expect(scrolls).toEqual([]);
  });

  it("同 id 的分节被整块重挂:读新节点,不冻在旧的 0 矩形上", async () => {
    boxes = { "section-a": { top: 100, bottom: 400 }, "section-b": { top: 400, bottom: 700 }, "section-c": { top: 700, bottom: 900 } };
    render();
    await settle();
    expect(activeKey()).toBe("a");
    const fresh = document.createElement("section");
    fresh.id = "section-b";
    column.querySelector("#section-b")!.replaceWith(fresh);
    boxes = { "section-a": { top: -300, bottom: 20 }, "section-b": { top: 20, bottom: 300 }, "section-c": { top: 300, bottom: 560 } };
    await settle();
    await settle();
    expect(activeKey()).toBe("b");
  });
});

describe("写在别人节点上的变量", () => {
  it("在 SplitPane 侧栏里时目录不再叠一层 sticky(侧栏自己吸顶)", () => {
    const split = document.createElement("div");
    split.setAttribute("data-part", "split-pane");
    const side = document.createElement("div");
    side.setAttribute("data-part", "split-pane-side");
    host.replaceWith(split);
    split.append(side);
    side.append(host);
    render({ layout: "rail" });
    expect(nav().className).not.toContain("sticky");
  });

  it("卸载后摘掉列尾空白与 sticky top", async () => {
    main.style.paddingTop = "24px";
    const header = document.createElement("div");
    header.id = "page-header";
    header.setAttribute("data-part", "page-header");
    header.setAttribute("data-sticky", "");
    header.style.position = "sticky";
    header.style.top = "-1px";
    main.prepend(header);
    const split = document.createElement("div");
    split.setAttribute("data-part", "split-pane");
    const side = document.createElement("div");
    side.setAttribute("data-part", "split-pane-side");
    host.replaceWith(split);
    split.append(side);
    side.append(host);
    boxes = { "page-header": { top: 23, bottom: 88 }, "section-a": { top: 100, bottom: 400 }, "section-b": { top: 400, bottom: 700 }, "section-c": { top: 700, bottom: 820 } };
    render();
    await settle();
    expect(split.style.getPropertyValue("--easy-section-nav-top")).not.toBe("");
    expect(column.style.getPropertyValue("--easy-section-tail")).not.toBe("");
    act(() => root.render(<></>));
    expect(split.style.getPropertyValue("--easy-section-nav-top")).toBe("");
    expect(column.style.getPropertyValue("--easy-section-tail")).toBe("");
  });
});
