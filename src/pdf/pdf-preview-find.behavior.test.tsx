// @vitest-environment happy-dom
/**
 * 用户风险:新能力把旧宿主的预览改样(多出按钮、Ctrl+F 被拦);查找计数与高亮对不上、跳到命中却没翻页;
 * 关掉查找后高亮还在;检索关键词带进来却要再手动查一次;连续滚动翻页不滚、滚动不报页码;缩略图点了不翻页。
 */
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Dialog } from "../primitives/dialog";
import { PdfPreview, type PdfPreviewProps } from "./index";
import { fakePdfjs, flush } from "./pdf-preview.test-support";

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let container: HTMLDivElement;
let root: Root;

async function show(props: Partial<PdfPreviewProps> = {}) {
  const pdfjs = fakePdfjs();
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

function has(testId: string): boolean {
  return container.querySelector(`[data-test-id="${testId}"]`) !== null;
}

async function key(target: HTMLElement, value: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...init });
  await act(async () => {
    target.dispatchEvent(event);
  });
  await flush();
  return event;
}

async function type(value: string) {
  const input = q<HTMLInputElement>("pdf-find-input");
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await flush();
}

function activeHit(): HTMLElement | null {
  return container.querySelector<HTMLElement>('[data-part="pdf-hit"][data-active]');
}

beforeEach(() => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("IntersectionObserver", undefined);
  Element.prototype.scrollIntoView = () => undefined;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("PdfPreview 缺省不变", () => {
  it("不给新属性:没有查找按钮、没有文本层,Ctrl+F 交给浏览器", async () => {
    await show();
    expect(has("pdf-find")).toBe(false);
    expect(container.querySelector(".easy-pdf-text-layer")).toBeNull();
    expect(q("pdf-page").getAttribute("role")).toBe("img");
    expect((await key(q("pdf"), "f", { ctrlKey: true })).defaultPrevented).toBe(false);
  });
});

describe("PdfPreview 文本层", () => {
  it("textLayer:文字项画进文本层,写入缩放变量;页框改为 group 供读屏读字", async () => {
    await show({ textLayer: true });
    const layer = container.querySelector<HTMLElement>(".easy-pdf-text-layer");
    expect(layer?.textContent).toBe("一种均热板");
    expect(layer?.style.getPropertyValue("--scale-factor")).not.toBe("");
    expect(q("pdf-page").getAttribute("role")).toBe("group");
    expect(q("pdf-page").getAttribute("aria-label")).toBe("第 1 页");
  });
});

describe("PdfPreview 查找", () => {
  it("Ctrl+F 打开并聚焦查找框;输入即找,Enter 跳到命中所在页并标出当前处", async () => {
    await show({ find: true });
    expect((await key(q("pdf"), "f", { ctrlKey: true })).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(q("pdf-find-input"));
    await type("散热器");
    expect(q("pdf-find-counter").textContent).toBe("2 处");
    await key(q("pdf-find-input"), "Enter");
    expect(q("pdf-find-counter").textContent).toBe("1/2");
    expect(q("pdf-counter").textContent).toBe("2 / 3");
    const pieces = [...container.querySelectorAll<HTMLElement>('[data-part="pdf-hit"][data-active]')].map((node) => node.textContent);
    expect(pieces.join("")).toBe("散热器");
    await key(q("pdf-find-input"), "Enter");
    expect(q("pdf-counter").textContent).toBe("3 / 3");
    await key(q("pdf-find-input"), "Enter", { shiftKey: true });
    expect(q("pdf-find-counter").textContent).toBe("1/2");
  });

  it("不区分大小写与全角;无匹配时按钮不可用", async () => {
    await show({ find: true });
    await act(async () => q("pdf-find").click());
    await type("radiator");
    expect(q("pdf-find-counter").textContent).toBe("1 处");
    await type("不存在");
    expect(q("pdf-find-counter").textContent).toBe("无匹配");
    expect(q<HTMLButtonElement>("pdf-find-next").disabled).toBe(true);
  });

  it("F3 在外框内找下一个;Esc 关闭查找、焦点回外框、高亮清掉", async () => {
    await show({ find: true });
    await act(async () => q("pdf-find").click());
    await type("散热器");
    await key(q("pdf"), "F3");
    expect(q("pdf-find-counter").textContent).toBe("1/2");
    expect(activeHit()).not.toBeNull();
    await key(q("pdf-find-input"), "Escape");
    expect(has("pdf-find-bar")).toBe(false);
    expect(document.activeElement).toBe(q("pdf"));
    expect(container.querySelector('[data-part="pdf-hit"]')).toBeNull();
  });

  it("initialQuery:打开即带入查询词并定位到第 1 处", async () => {
    await show({ initialQuery: "RADIATOR" });
    expect(q<HTMLInputElement>("pdf-find-input").value).toBe("RADIATOR");
    expect(q("pdf-find-counter").textContent).toBe("1/1");
    expect(q("pdf-counter").textContent).toBe("3 / 3");
    expect(activeHit()?.textContent).toBe("RADIATOR");
  });

  it("initialQuery 在严格模式下只定位一次(副作用重跑不连跳两处)", async () => {
    const pdfjs = fakePdfjs();
    await act(async () => {
      root.render(
        <StrictMode>
          <PdfPreview source={{ url: "https://example.com/p.pdf" }} loadPdfjs={() => Promise.resolve(pdfjs)} testId="pdf" locale="zh-CN" initialQuery="散热器" />
        </StrictMode>,
      );
    });
    await flush();
    expect(q("pdf-find-counter").textContent).toBe("1/2");
    expect(q("pdf-counter").textContent).toBe("2 / 3");
  });

  it("英文文案", async () => {
    await show({ find: true, locale: "en" });
    await act(async () => q("pdf-find").click());
    await type("散热器");
    expect(q("pdf-find-counter").textContent).toBe("2 matches");
    expect(q("pdf-find-input").getAttribute("aria-label")).toBe("Find in document");
  });
});

describe("PdfPreview 查找放在对话框里", () => {
  it("查找框里按 Esc 只关查找栏,对话框不关;再按 Esc 才关对话框", async () => {
    const onClose = vi.fn();
    const pdfjs = fakePdfjs();
    await act(async () => {
      root.render(
        <Dialog open onClose={onClose} title="文档全文" motion="none" testId="dlg">
          <PdfPreview source={{ url: "https://example.com/p.pdf" }} loadPdfjs={() => Promise.resolve(pdfjs)} find testId="pdf" locale="zh-CN" />
        </Dialog>,
      );
    });
    await flush();
    const inBody = (testId: string) => document.body.querySelector<HTMLElement>(`[data-test-id="${testId}"]`);
    await act(async () => inBody("pdf-find")?.click());
    await flush();
    const input = inBody("pdf-find-input");
    expect(document.activeElement).toBe(input);
    const first = await key(input as HTMLElement, "Escape");
    expect(first.defaultPrevented).toBe(true);
    expect(inBody("pdf-find-bar")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await key(document.activeElement as HTMLElement, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("PdfPreview 连续滚动与缩略图", () => {
  it("连续滚动:全部页排开;翻页把该页滚到顶;滚动报出当前页", async () => {
    const onPageChange = vi.fn();
    await show({ scrollMode: "continuous", onPageChange });
    expect(container.querySelectorAll("[data-page-slot]")).toHaveLength(3);
    expect(has("pdf-page-3")).toBe(true);
    const viewport = q("pdf-viewport");
    Object.defineProperty(q("pdf-slot-2"), "offsetTop", { value: 900, configurable: true });
    await act(async () => q("pdf-next").click());
    await flush();
    expect(viewport.scrollTop).toBe(884);
    const tops: Record<string, number> = { "1": -1800, "2": -900, "3": 0 };
    for (const slot of container.querySelectorAll<HTMLElement>("[data-page-slot]")) {
      slot.getBoundingClientRect = () => ({ top: tops[slot.dataset.pageSlot ?? ""] ?? 0 }) as DOMRect;
    }
    viewport.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    Object.defineProperty(viewport, "clientHeight", { value: 600, configurable: true });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await act(async () => {
      viewport.dispatchEvent(new Event("scroll"));
      vi.advanceTimersByTime(20);
    });
    vi.useRealTimers();
    await flush();
    expect(onPageChange).toHaveBeenLastCalledWith(3);
    expect(q("pdf-counter").textContent).toBe("3 / 3");
  });

  it("缩略图:每页一个按钮,点击翻页,当前页 aria-current", async () => {
    await show({ thumbnails: true });
    expect(q("pdf-thumbnails").getAttribute("aria-label")).toBe("页面缩略图");
    expect(q("pdf-thumb-1").getAttribute("aria-current")).toBe("page");
    await act(async () => q("pdf-thumb-3").click());
    await flush();
    expect(q("pdf-counter").textContent).toBe("3 / 3");
    expect(q("pdf-thumb-3").getAttribute("aria-current")).toBe("page");
    expect(q("pdf-thumb-3").getAttribute("aria-label")).toBe("第 3 页");
  });
});
