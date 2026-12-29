// @vitest-environment happy-dom
/**
 * 用户风险:逐项阅读的长卡片列(判定线在可视带上四分之一处、点过的项认领到用户自己滚动为止、进场先落到某一项)
 * 里,高亮慢半拍、点了又跳回上一项、末项点不亮、卡片标题钻到吸顶页眉底下。
 *
 * 纯判定规则在 `scroll-spy-model.test.ts`;这里钉住 hook 与 DOM 打交道的几件事:滚动监听挂在工作区 `<main>` 上、
 * 按帧重判;落点按**量出来的**页眉下沿直接算 `scrollTop`;瞬时落点滚完补一刀;跳转期间抑制跟随、到站补判;
 * 尺寸变化经 `useElementSize` 重判;`MotionPolicy` / 减少动态效果时直接跳;卸载后不再回调。
 */
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MotionPolicy } from "../motion-policy";
import { useScrollSpy, type ScrollSpy } from "./use-scroll-spy";

interface Box {
  top: number;
  bottom: number;
}

const HEADER = '[data-test-id="workbench-header"]';
const RATIO = 0.25;
const STICKY_TOP_PX = -48;
const MAIN_PADDING_TOP_PX = 48;
const HEADER_HEIGHT = 148;
const HEADER_STUCK: Box = { top: 0, bottom: HEADER_HEIGHT };
const HEADER_AT_REST: Box = { top: MAIN_PADDING_TOP_PX, bottom: MAIN_PADDING_TOP_PX + HEADER_HEIGHT };
const HEADER_STUCK_TALL: Box = { top: 0, bottom: HEADER_HEIGHT + 40 };
/** 落点线 = 页眉下沿 + 16px。 */
const LINE = HEADER_HEIGHT + 16;
const MAIN_HEIGHT = 600;
/** 判定线 = 148 + 452 / 4 = 261。 */
const ACTIVATION_LINE = HEADER_HEIGHT + (MAIN_HEIGHT - HEADER_HEIGHT) * RATIO;

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: Element[] = [];
  constructor(readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(node: Element) {
    this.observed.push(node);
  }
  unobserve() {}
  disconnect() {}
}

const globals = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean; ResizeObserver?: unknown };

let frames: Map<number, FrameRequestCallback>;
let frameSeq: number;
const originalRaf = window.requestAnimationFrame;
const originalCancelRaf = window.cancelAnimationFrame;

function flushFrames(): void {
  const pending = [...frames.values()];
  frames.clear();
  for (const run of pending) run(0);
}

let main: HTMLElement;
let header: HTMLElement;
let root: Root;
let spy: ScrollSpy | null;
let actives: string[];
let scrolls: ScrollToOptions[];
let afterScroll: (() => void) | null;
let boxes: Record<string, Box>;
let originalResizeObserver: unknown;
let mounted: boolean;
const originalRect = Element.prototype.getBoundingClientRect;
const originalMatchMedia = window.matchMedia;

function setScroll(scrollTop: number, scrollHeight = 2000, clientHeight = 600): void {
  for (const [key, value] of Object.entries({ scrollTop, scrollHeight, clientHeight })) {
    Object.defineProperty(main, key, { value, configurable: true });
  }
}

function Harness({ active }: { active: string }) {
  const handle = useScrollSpy({
    ids: ["a", "b"],
    active,
    onActiveChange: (id) => actives.push(id),
    activationRatio: RATIO,
    header: HEADER,
    judgeOnMount: false,
  });
  useEffect(() => {
    spy = handle;
  }, [handle]);
  return (
    <section>
      <article id="a" />
      <article id="b" />
    </section>
  );
}

function render(active: string, level?: "none"): void {
  act(() => {
    root.render(level ? <MotionPolicy level={level}><Harness active={active} /></MotionPolicy> : <Harness active={active} />);
  });
}

function scrollEvent(): void {
  act(() => {
    main.dispatchEvent(new Event("scroll"));
    flushFrames();
  });
}

function scrollEnd(): void {
  act(() => main.dispatchEvent(new Event("scrollend")));
}

/** 两个分区一起挪到「b 的顶边在落点线下方 `gap` px」(a 紧贴在 b 上面)。 */
function slideTo(gap: number): void {
  boxes.a = { top: LINE + gap - 400, bottom: LINE + gap };
  boxes.b = { top: LINE + gap, bottom: LINE + gap + 400 };
}

beforeEach(() => {
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  originalResizeObserver = globals.ResizeObserver;
  globals.ResizeObserver = FakeResizeObserver;
  FakeResizeObserver.instances = [];
  frames = new Map();
  frameSeq = 0;
  window.requestAnimationFrame = (run: FrameRequestCallback) => {
    frameSeq += 1;
    frames.set(frameSeq, run);
    return frameSeq;
  };
  window.cancelAnimationFrame = (id: number) => {
    frames.delete(id);
  };
  actives = [];
  scrolls = [];
  afterScroll = null;
  spy = null;
  // a 已经盖过判定线,b 还在它下面:常规规则下当前项是 a。
  boxes = { a: { top: -100, bottom: 400 }, b: { top: 400, bottom: 800 }, head: HEADER_STUCK };
  Element.prototype.getBoundingClientRect = function rect(this: Element) {
    if (this.tagName === "MAIN") return { top: 0, bottom: MAIN_HEIGHT, height: MAIN_HEIGHT, left: 0, right: 900, width: 900, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    const key = this.getAttribute("data-test-id") === "workbench-header" ? "head" : this.id;
    const box = boxes[key] ?? { top: 0, bottom: 0 };
    return { ...box, height: box.bottom - box.top, left: 0, right: 900, width: 900, x: 0, y: box.top, toJSON: () => box } as DOMRect;
  };
  (window as unknown as { onscrollend: unknown }).onscrollend = null;
  main = document.createElement("main");
  main.style.paddingTop = `${MAIN_PADDING_TOP_PX}px`;
  main.style.overflowY = "auto";
  document.body.append(main);
  Object.defineProperty(main, "scrollTo", {
    configurable: true,
    value: (options: ScrollToOptions) => {
      scrolls.push(options);
      afterScroll?.();
    },
  });
  header = document.createElement("header");
  header.dataset.testId = "workbench-header";
  header.style.position = "sticky";
  header.style.top = `${STICKY_TOP_PX}px`;
  // 页眉与分区同在一个滚动区里(吸顶只在自己的滚动容器里生效)。
  const app = document.createElement("div");
  main.append(header, app);
  setScroll(0);
  root = createRoot(app);
  mounted = true;
});

afterEach(() => {
  if (mounted) act(() => root.unmount());
  main.remove();
  globals.ResizeObserver = originalResizeObserver;
  window.requestAnimationFrame = originalRaf;
  window.cancelAnimationFrame = originalCancelRaf;
  Element.prototype.getBoundingClientRect = originalRect;
  window.matchMedia = originalMatchMedia;
});

describe("挂接", () => {
  it("滚动监听挂在工作区 `<main>` 上,按帧重判;挂载时只量不判(进场落点留给到站那一帧)", () => {
    render("b");
    expect(actives).toEqual([]);
    act(() => main.dispatchEvent(new Event("scroll")));
    expect(actives).toEqual([]);
    act(() => flushFrames());
    expect(actives).toEqual(["a"]);
  });

  it("滚动区、页眉与每个分区的尺寸都经 useElementSize 观察;尺寸一变就重判", () => {
    render("b");
    const observer = FakeResizeObserver.instances.at(-1);
    expect(observer?.observed).toHaveLength(4);
    act(() => {
      observer?.callback([{ target: main, contentRect: { width: 900, height: 700 } } as unknown as ResizeObserverEntry], observer as unknown as ResizeObserver);
    });
    act(() => flushFrames());
    expect(actives).toEqual(["a"]);
  });

  it("下一项的顶边一过可视带上四分之一处就换:不等它滚到顶,也不在中线就抢", () => {
    render("a");
    boxes.a = { top: ACTIVATION_LINE + 10 - 400, bottom: ACTIVATION_LINE + 10 };
    boxes.b = { top: ACTIVATION_LINE + 10, bottom: ACTIVATION_LINE + 410 };
    scrollEvent();
    expect(actives).toEqual([]);
    boxes.a = { top: ACTIVATION_LINE - 10 - 400, bottom: ACTIVATION_LINE - 10 };
    boxes.b = { top: ACTIVATION_LINE - 10, bottom: ACTIVATION_LINE + 390 };
    scrollEvent();
    expect(actives).toEqual(["b"]);
  });

  it("没有 ResizeObserver 也不炸,跳转照常", () => {
    globals.ResizeObserver = undefined;
    render("a");
    act(() => spy?.jumpTo("b"));
    expect(actives).toEqual(["b"]);
  });
});

describe("量出来的页眉下沿", () => {
  it("内边距盒口径给 `scroll-margin-top`,sticky 口径(差一个上内边距)给粘性目录;吸住前后是同一对数", () => {
    boxes.head = HEADER_AT_REST;
    render("a");
    const atRest = spy?.metrics;
    boxes.head = HEADER_STUCK;
    scrollEvent();
    expect(spy?.metrics).toEqual(atRest);
    expect(atRest).toMatchObject({ headerOffset: HEADER_HEIGHT, stickyTop: HEADER_HEIGHT - MAIN_PADDING_TOP_PX });
  });

  it("列尾空白:末个分区的顶边也要够得着落点线", () => {
    boxes.b = { top: 400, bottom: 520 };
    render("a");
    expect(spy?.metrics.tailSpace).toBe(MAIN_HEIGHT - LINE - 120);
  });
});

describe("跳转落点", () => {
  it("立刻标成当前项,并滚到「顶边压在落点线上」的位置", () => {
    render("a");
    scrolls.length = 0;
    act(() => spy?.jumpTo("b"));
    expect(actives).toEqual(["b"]);
    expect(scrolls.at(-1)).toEqual({ top: 400 - LINE, behavior: "smooth" });
  });

  it("瞬时落点滚完再补一刀:页眉这一下才吸住 / 换行变高", () => {
    boxes.head = HEADER_AT_REST;
    render("a");
    scrolls.length = 0;
    afterScroll = () => {
      boxes.head = HEADER_STUCK_TALL;
    };
    act(() => spy?.scrollTo("b", "auto"));
    expect(scrolls).toEqual([
      { top: 400 - LINE, behavior: "auto" },
      { top: 400 - (HEADER_HEIGHT + 40 + 16), behavior: "auto" },
    ]);
  });

  it("跳转在路上时不跟随;到站后补判一次(滚到底时当前项是末个分区)", () => {
    render("a");
    act(() => spy?.jumpTo("b"));
    actives.length = 0;
    scrollEvent();
    expect(actives).toEqual([]);
    setScroll(1400);
    scrollEnd();
    expect(actives).toEqual(["b"]);
  });

  it("到站时只差几像素:补落一刀把它落回线上,当前项不退回上一项", () => {
    slideTo(6);
    render("a");
    act(() => spy?.jumpTo("b"));
    render("b");
    actives.length = 0;
    scrolls.length = 0;
    afterScroll = () => slideTo(0);
    scrollEnd();
    expect(scrolls).toEqual([{ top: 6, behavior: "auto" }]);
    expect(actives).toEqual([]);
    afterScroll = null;
    setScroll(3);
    scrollEvent();
    expect(actives).toEqual([]);
  });
});

describe("跳转认领", () => {
  it("到站之后用户往回滚:认领松手,高亮换回上一项", () => {
    render("a");
    act(() => spy?.jumpTo("b"));
    render("b");
    scrollEnd();
    actives.length = 0;
    slideTo(ACTIVATION_LINE - LINE + 6);
    setScroll(200);
    scrollEvent();
    expect(actives).toEqual(["a"]);
  });

  it("刚点的短分区:下一项落位后已越过判定线,认领保持到用户自己滚动", () => {
    boxes.a = { top: LINE, bottom: LINE + 60 };
    boxes.b = { top: LINE + 60, bottom: LINE + 460 };
    render("b");
    act(() => spy?.jumpTo("a"));
    render("a");
    scrollEnd();
    actives.length = 0;
    scrollEvent();
    act(() => {
      window.dispatchEvent(new Event("resize"));
      flushFrames();
    });
    expect(actives).toEqual([]);
    setScroll(10);
    scrollEvent();
    expect(actives).toEqual(["b"]);
  });

  it("滚到底的落点够不到判定线:认领只压过「滚到底」到用户滚动为止", () => {
    boxes.a = { top: LINE + 120, bottom: LINE + 300 };
    boxes.b = { top: LINE + 300, bottom: LINE + 700 };
    render("b");
    act(() => spy?.jumpTo("a"));
    actives.length = 0;
    setScroll(1400);
    scrollEnd();
    expect(actives).toEqual(["a"]);
    render("a");
    actives.length = 0;
    scrollEvent();
    expect(actives).toEqual([]);
    setScroll(1395, 1995);
    scrollEvent();
    expect(actives).toEqual(["b"]);
  });
});

describe("跳转动效与卸载", () => {
  it("系统减少动态效果时直接跳", () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes("reduce"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    render("a");
    scrolls.length = 0;
    act(() => spy?.jumpTo("b"));
    expect(scrolls.at(-1)).toEqual({ top: 400 - LINE, behavior: "auto" });
  });

  it("`MotionPolicy level=\"none\"` 时直接跳", () => {
    render("a", "none");
    scrolls.length = 0;
    act(() => spy?.jumpTo("b"));
    expect(scrolls.at(-1)).toEqual({ top: 400 - LINE, behavior: "auto" });
  });

  it("`scrollTo(id, \"instant\")` 与 auto 一样直接跳,并补落一刀", () => {
    boxes.head = HEADER_AT_REST;
    render("a");
    scrolls.length = 0;
    afterScroll = () => {
      boxes.head = HEADER_STUCK_TALL;
    };
    act(() => spy?.scrollTo("b", "instant"));
    expect(scrolls).toEqual([
      { top: 400 - LINE, behavior: "auto" },
      { top: 400 - (HEADER_HEIGHT + 40 + 16), behavior: "auto" },
    ]);
  });

  it("目标不在文档里:不高亮也不滚", () => {
    render("a");
    scrolls.length = 0;
    act(() => spy?.jumpTo("missing"));
    expect(actives).toEqual([]);
    expect(scrolls).toEqual([]);
  });

  it("卸载之后不再回调", () => {
    render("a");
    act(() => spy?.jumpTo("b"));
    actives.length = 0;
    mounted = false;
    act(() => root.unmount());
    scrollEnd();
    expect(actives).toEqual([]);
  });
});
