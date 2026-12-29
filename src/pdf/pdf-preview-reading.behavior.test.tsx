// @vitest-environment happy-dom
/**
 * 用户风险:连续滚动里缩放 / 适合宽度重算后跳到别处;宽窄不同的页滚到时缩放乱跳;横版页的缩略图撑出栏;
 * 缩放重画文本层时又把视图拽回上一处命中;长文档逐页取字时每批都重搜全文;换了文档计数还停在旧位置;
 * 焦点在查找栏按钮上按 Esc 关不掉;外框没定高时没人发现连续滚动退化成全部画。
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PdfPreview, type PdfPreviewProps } from "./index";
import { fakePdfjs, flush, type FakeOptions } from "./pdf-preview.test-support";

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let container: HTMLDivElement;
let root: Root;
let observers: { callback: ResizeObserverCallback; targets: Element[] }[];
const restorers: (() => void)[] = [];

/** 在原型上临时改一个只读几何属性,afterEach 还原。 */
function stubGetter(proto: object, name: string, get: (this: HTMLElement) => number) {
  const original = Object.getOwnPropertyDescriptor(proto, name);
  Object.defineProperty(proto, name, { get, configurable: true });
  restorers.push(() => (original ? Object.defineProperty(proto, name, original) : delete (proto as Record<string, unknown>)[name]));
}

const isViewport = (element: Element) => element.getAttribute("data-part") === "pdf-viewport";

/** 页槽几何:高 = style.height,槽间距 16px(同 gap-4)。 */
function slotTop(slot: HTMLElement): number {
  let top = 0;
  for (let node = slot.previousElementSibling; node; node = node.previousElementSibling) top += Number.parseFloat((node as HTMLElement).style.height) + 16;
  return top;
}

async function show(props: Partial<PdfPreviewProps> = {}, options: FakeOptions = {}) {
  const pdfjs = fakePdfjs(options);
  await act(async () => {
    root.render(<PdfPreview source={{ url: "https://example.com/p.pdf" }} loadPdfjs={() => Promise.resolve(pdfjs)} testId="pdf" locale="zh-CN" {...props} />);
  });
  await flush();
}

function q<T extends HTMLElement = HTMLElement>(testId: string): T {
  const element = container.querySelector<T>(`[data-test-id="${testId}"]`);
  if (!element) throw new Error(`missing ${testId}`);
  return element;
}

async function click(testId: string) {
  await act(async () => q(testId).click());
  await flush();
}

async function key(target: HTMLElement, value: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...init }));
  });
  await flush();
}

async function type(value: string) {
  const input = q<HTMLInputElement>("pdf-find-input");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await flush();
}

async function resizeViewport(width: number) {
  await act(async () => {
    for (const observer of observers) {
      const targets = observer.targets.filter(isViewport);
      if (targets.length > 0) observer.callback(targets.map((target) => ({ target, contentRect: { width, height: 600 } })) as unknown as ResizeObserverEntry[], {} as ResizeObserver);
    }
  });
  await flush();
}

beforeEach(() => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  observers = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private readonly entry: { callback: ResizeObserverCallback; targets: Element[] };
      constructor(callback: ResizeObserverCallback) {
        this.entry = { callback, targets: [] };
        observers.push(this.entry);
      }
      observe(target: Element) {
        this.entry.targets.push(target);
      }
      disconnect() {}
    },
  );
  vi.stubGlobal("IntersectionObserver", undefined);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  while (restorers.length > 0) restorers.pop()?.();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("连续滚动:缩放停在原处、文档级适合宽度", () => {
  it("滚到第 2 页中间后放大,仍停在第 2 页中间", async () => {
    stubGetter(HTMLElement.prototype, "offsetHeight", function offsetHeight() {
      return this.hasAttribute("data-page-slot") ? Number.parseFloat(this.style.height) || 0 : 0;
    });
    stubGetter(HTMLElement.prototype, "offsetTop", function offsetTop() {
      return this.hasAttribute("data-page-slot") ? slotTop(this) : 0;
    });
    stubGetter(HTMLElement.prototype, "clientHeight", function clientHeight() {
      return isViewport(this) ? 600 : 0;
    });
    stubGetter(HTMLElement.prototype, "scrollHeight", function scrollHeight() {
      return isViewport(this) ? 1_000_000 : 0;
    });
    await show({ scrollMode: "continuous" });
    const viewport = q("pdf-viewport");
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function rect(this: Element) {
      const top = this instanceof HTMLElement && this.hasAttribute("data-page-slot") ? slotTop(this) - viewport.scrollTop : 0;
      return { top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
    });
    const slot2 = q("pdf-slot-2");
    viewport.scrollTop = slot2.offsetTop + slot2.offsetHeight / 2;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await act(async () => {
      viewport.dispatchEvent(new Event("scroll"));
      vi.advanceTimersByTime(20);
    });
    vi.useRealTimers();
    await flush();
    expect(q("pdf-counter").textContent).toBe("2 / 3");
    await click("pdf-zoom-in");
    expect(q("pdf-zoom").textContent).toBe("110%");
    expect(viewport.scrollTop).toBeCloseTo(slot2.offsetTop + slot2.offsetHeight / 2, 0);
  });

  it("适合宽度按全文最宽的一页算;单页模式仍按当前页", async () => {
    await show({ scrollMode: "continuous" }, { widths: { 2: 900 } });
    await resizeViewport(900);
    expect(q("pdf-zoom").textContent).toBe("75%");
    act(() => root.unmount());
    root = createRoot(container);
    observers = [];
    await show({}, { widths: { 2: 900 } });
    await resizeViewport(900);
    expect(q("pdf-zoom").textContent).toBe("113%");
  });

  it("缩略图按各页自己的宽度缩放(横版页不撑高)", async () => {
    await show({ thumbnails: true }, { widths: { 2: 900 }, heights: { 2: 600 } });
    const placeholder = (n: number) => q(`pdf-thumb-${n}`).firstElementChild as HTMLElement;
    expect(placeholder(1).style.minHeight).toBe(`${Math.floor(840 * (96 / 600))}px`);
    expect(placeholder(2).style.minHeight).toBe(`${Math.floor(600 * (96 / 900))}px`);
  });

  it("外框没定高(内容区比窗口高)时开发期提示一次", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    stubGetter(HTMLElement.prototype, "clientHeight", function clientHeight() {
      return isViewport(this) ? window.innerHeight + 500 : 0;
    });
    await show({ scrollMode: "continuous" });
    await click("pdf-next");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("定高");
  });
});

describe("查找:只在新的跳转时滚、按页缓存、换文档重置、Esc", () => {
  it("缩放重画文本层不再滚回命中;下一次跳转才滚", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function rect(this: Element) {
      const top = this.getAttribute("data-part") === "pdf-hit" ? 500 : 0;
      return { top, bottom: top + 10, left: 0, right: 0, width: 0, height: this.getAttribute("data-part") === "pdf-hit" ? 10 : 0, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
    });
    stubGetter(HTMLElement.prototype, "clientHeight", function clientHeight() {
      return isViewport(this) ? 200 : 0;
    });
    await show({ find: true });
    await click("pdf-find");
    await type("散热器");
    await key(q("pdf-find-input"), "Enter");
    const viewport = q("pdf-viewport");
    expect(viewport.scrollTop).toBe(405);
    await click("pdf-zoom-in");
    expect(viewport.scrollTop).toBe(405);
    await key(q("pdf-find-input"), "Enter");
    expect(viewport.scrollTop).toBe(810);
  });

  it("长文档:每页只取一次文字,换查询词不重取;计数正确", async () => {
    const calls: number[] = [];
    await show({ find: true }, { numPages: 20, onTextContent: (page) => calls.push(page) });
    await flush(60);
    await click("pdf-find");
    await type("散热器");
    await flush(150);
    expect(q("pdf-find-counter").textContent).toBe("2 处");
    const extracted = calls.length;
    expect(new Set(calls).size).toBe(20);
    await type("RADIATOR");
    expect(q("pdf-find-counter").textContent).toBe("1 处");
    expect(calls.length).toBe(extracted);
  });

  it("换 source 后计数回到未定位", async () => {
    await show({ find: true });
    await click("pdf-find");
    await type("散热器");
    await key(q("pdf-find-input"), "Enter");
    expect(q("pdf-find-counter").textContent).toBe("1/2");
    const pdfjs = fakePdfjs();
    await act(async () => {
      root.render(<PdfPreview source={{ url: "https://example.com/other.pdf" }} loadPdfjs={() => Promise.resolve(pdfjs)} find testId="pdf" locale="zh-CN" />);
    });
    await flush();
    expect(q("pdf-find-counter").textContent).toBe("2 处");
  });

  it("焦点在查找栏的按钮上按 Esc 也关闭查找栏", async () => {
    await show({ find: true });
    await click("pdf-find");
    await type("散热器");
    await act(async () => q("pdf-find-next").focus());
    expect(document.activeElement).toBe(q("pdf-find-next"));
    await key(q("pdf-find-next"), "Escape");
    expect(container.querySelector('[data-test-id="pdf-find-bar"]')).toBeNull();
  });
});
