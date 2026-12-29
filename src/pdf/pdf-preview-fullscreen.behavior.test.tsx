// @vitest-environment happy-dom
/**
 * 用户风险:PDF 没有全屏、全屏后适合宽度不跟着变;按钮状态与浏览器真实全屏不同步(Esc 退出后还显示「退出全屏」);
 * 浏览器不支持全屏(iPhone)却摆着一个点不动的按钮;在查找框里打 f 被当成全屏快捷键;全屏里 Esc 关查找栏的行为被破坏;
 * 宿主关了 `fullscreen` 仍然出按钮。
 */
import { act } from "react";
import { createPortal } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PdfPreview, type PdfPreviewProps } from "./index";
import { fakePdfjs, flush } from "./pdf-preview.test-support";

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let container: HTMLDivElement;
let root: Root;
let resize: ((width: number) => void) | null;
let fullscreenElement: Element | null;
let supported: boolean;
let savedRequest: PropertyDescriptor | undefined;

const requestFullscreen = vi.fn(function (this: Element) {
  fullscreenElement = this;
  document.dispatchEvent(new Event("fullscreenchange"));
  return Promise.resolve();
});
const exitFullscreen = vi.fn(() => {
  fullscreenElement = null;
  document.dispatchEvent(new Event("fullscreenchange"));
  return Promise.resolve();
});

function stubFullscreen() {
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => supported });
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
  Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exitFullscreen });
  savedRequest = Object.getOwnPropertyDescriptor(Element.prototype, "requestFullscreen");
  Object.defineProperty(Element.prototype, "requestFullscreen", { configurable: true, writable: true, value: requestFullscreen });
}

function restoreFullscreen() {
  for (const name of ["fullscreenEnabled", "fullscreenElement", "exitFullscreen"]) Reflect.deleteProperty(document, name);
  if (savedRequest) Object.defineProperty(Element.prototype, "requestFullscreen", savedRequest);
  else Reflect.deleteProperty(Element.prototype, "requestFullscreen");
}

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

async function click(testId: string) {
  await act(async () => q(testId).click());
  await flush();
}

async function key(target: HTMLElement, value: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...init });
  await act(async () => {
    target.dispatchEvent(event);
  });
  await flush();
  return event;
}

/** 浏览器自己退出全屏(Esc、系统手势):不经过库的按钮。 */
async function browserExits() {
  await act(async () => {
    fullscreenElement = null;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
  await flush();
}

beforeEach(() => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  resize = null;
  fullscreenElement = null;
  supported = true;
  requestFullscreen.mockClear();
  exitFullscreen.mockClear();
  stubFullscreen();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        resize = (width) => callback([{ contentRect: { width, height: 600 } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      observe() {}
      disconnect() {}
    },
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  restoreFullscreen();
  vi.unstubAllGlobals();
});

describe("PdfPreview 全屏按钮", () => {
  it("点「全屏」对外框请求全屏,按钮变「退出全屏」;再点退出,焦点回外框", async () => {
    await show();
    const button = q("pdf-fullscreen");
    expect(button.getAttribute("aria-label")).toBe("全屏");
    expect(button.getAttribute("title")).toBe("全屏");
    expect(q("pdf").hasAttribute("data-fullscreen")).toBe(false);
    await click("pdf-fullscreen");
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(requestFullscreen.mock.contexts[0]).toBe(q("pdf"));
    expect(q("pdf").getAttribute("data-fullscreen")).toBe("true");
    expect(q("pdf-fullscreen").getAttribute("aria-label")).toBe("退出全屏");
    expect(q("pdf-fullscreen").querySelector("svg")?.getAttribute("data-icon")).toBe("minimize");
    await click("pdf-fullscreen");
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    expect(q("pdf").hasAttribute("data-fullscreen")).toBe(false);
    expect(q("pdf-fullscreen").getAttribute("aria-label")).toBe("全屏");
    expect(document.activeElement).toBe(q("pdf"));
  });

  it("浏览器自己退出全屏(Esc)时状态同步、焦点回外框", async () => {
    await show();
    await click("pdf-fullscreen");
    expect(q("pdf-fullscreen").getAttribute("aria-label")).toBe("退出全屏");
    await browserExits();
    expect(exitFullscreen).not.toHaveBeenCalled();
    expect(q("pdf").hasAttribute("data-fullscreen")).toBe(false);
    expect(q("pdf-fullscreen").getAttribute("aria-label")).toBe("全屏");
    expect(document.activeElement).toBe(q("pdf"));
  });

  it("别的元素在全屏时,本外框不当成自己在全屏", async () => {
    await show();
    await act(async () => {
      fullscreenElement = document.body;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(q("pdf").hasAttribute("data-fullscreen")).toBe(false);
    expect(q("pdf-fullscreen").getAttribute("aria-label")).toBe("全屏");
  });

  it("英文文案", async () => {
    await show({ locale: "en" });
    expect(q("pdf-fullscreen").getAttribute("aria-label")).toBe("Full screen");
    await click("pdf-fullscreen");
    expect(q("pdf-fullscreen").getAttribute("aria-label")).toBe("Exit full screen");
  });

  it("浏览器不支持元素全屏时不显示按钮,按 f 也不响应", async () => {
    supported = false;
    await show();
    expect(has("pdf-fullscreen")).toBe(false);
    await key(q("pdf"), "f");
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it("fullscreen={false}:不显示按钮,f 不响应", async () => {
    await show({ fullscreen: false });
    expect(has("pdf-fullscreen")).toBe(false);
    await key(q("pdf"), "f");
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  it("按钮与宿主动作并排,宿主动作容器不变", async () => {
    await show({ renderActions: ({ page, numPages }) => `${page}/${numPages}` });
    expect(q("pdf-actions").textContent).toBe("1/3");
    expect(q("pdf-actions").contains(q("pdf-fullscreen"))).toBe(false);
    expect(q("pdf-toolbar").contains(q("pdf-fullscreen"))).toBe(true);
  });

  it("请求被浏览器拒绝时不抛错、状态不变", async () => {
    requestFullscreen.mockImplementationOnce(() => Promise.reject(new TypeError("denied")));
    await show();
    await click("pdf-fullscreen");
    expect(q("pdf").hasAttribute("data-fullscreen")).toBe(false);
    expect(q("pdf-fullscreen").getAttribute("aria-label")).toBe("全屏");
  });

  it("外框卸载时仍在全屏则退出", async () => {
    await show();
    await click("pdf-fullscreen");
    await act(async () => root.render(<div />));
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
  });
});

describe("PdfPreview 全屏键盘", () => {
  it("焦点在外框内按 f 切换全屏,Ctrl/⌘+F 与 Alt+F 不算", async () => {
    await show({ find: true });
    const event = await key(q("pdf"), "f");
    expect(event.defaultPrevented).toBe(true);
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    await key(q("pdf-zoom-in"), "F");
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
    await key(q("pdf"), "f", { altKey: true });
    await key(q("pdf"), "f", { metaKey: true });
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(has("pdf-find-input")).toBe(true);
  });

  it("查找框里打 f 是输入,不切换全屏", async () => {
    await show({ find: true });
    await click("pdf-find");
    const event = await key(q("pdf-find-input"), "f");
    expect(event.defaultPrevented).toBe(false);
    expect(requestFullscreen).not.toHaveBeenCalled();
  });

  // 真实浏览器(Chromium / Firefox)在全屏里把 Esc 用来退出全屏,页面通常收不到这次按键;这里只钉「收得到 Esc 的环境」
  // (如嵌在 iframe / 被其它层转发)里库不会自己调 exitFullscreen、仍由查找栏的 Esc 层先处理。
  it("收到 Esc 的环境:全屏中查找栏开着时 Esc 只关查找栏,库不调用退出全屏", async () => {
    await show({ find: true });
    await click("pdf-fullscreen");
    await click("pdf-find");
    expect(document.activeElement).toBe(q("pdf-find-input"));
    const event = await key(q("pdf-find-input"), "Escape");
    expect(event.defaultPrevented).toBe(true);
    expect(has("pdf-find-bar")).toBe(false);
    expect(exitFullscreen).not.toHaveBeenCalled();
    expect(q("pdf").getAttribute("data-fullscreen")).toBe("true");
  });
});

describe("PdfPreview 键盘只处理外框自己的按键", () => {
  it("门户里(宿主动作的对话框 / 菜单)的按键沿 React 树冒泡上来,不触发全屏、翻页、缩放", async () => {
    await show({ renderActions: () => createPortal(<button type="button" data-test-id="portal-key">菜单</button>, document.body) });
    const target = document.body.querySelector<HTMLElement>('[data-test-id="portal-key"]');
    if (!target) throw new Error("missing portal-key");
    await key(target, "f");
    await key(target, "PageDown");
    await key(target, "+");
    expect(requestFullscreen).not.toHaveBeenCalled();
    expect(q("pdf-counter").textContent).toBe("1 / 3");
    expect(q("pdf-zoom").textContent).toBe("100%");
  });

  it("里层已处理(defaultPrevented)的按键不再触发全屏与翻页", async () => {
    await show({
      renderActions: () => (
        <button type="button" data-test-id="eats-key" onKeyDown={(event) => event.preventDefault()}>
          动作
        </button>
      ),
    });
    await key(q("eats-key"), "f");
    await key(q("eats-key"), "PageDown");
    expect(requestFullscreen).not.toHaveBeenCalled();
    expect(q("pdf-counter").textContent).toBe("1 / 3");
  });

  it("按住 f(repeat)只切换一次", async () => {
    await show();
    await key(q("pdf"), "f");
    await key(q("pdf"), "f", { repeat: true });
    await key(q("pdf"), "f", { repeat: true });
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(exitFullscreen).not.toHaveBeenCalled();
  });
});

describe("PdfPreview 全屏版式", () => {
  it("全屏后内容区变宽,适合宽度随之重算", async () => {
    await show();
    await act(async () => resize?.(800));
    expect(q("pdf-zoom").textContent).toBe("100%");
    await click("pdf-fullscreen");
    await act(async () => resize?.(1200));
    expect(q("pdf-zoom").textContent).toBe("150%");
    expect(q("pdf-fit").getAttribute("aria-pressed")).toBe("true");
  });

  it("全屏外框用主题表面底色、去圆角与边框(浏览器的黑色 backdrop 不露出来)", async () => {
    await show();
    await click("pdf-fullscreen");
    const classes = q("pdf").className;
    expect(classes).toContain("data-[fullscreen=true]:bg-paper");
    expect(classes).toContain("data-[fullscreen=true]:rounded-none");
    expect(classes).toContain("data-[fullscreen=true]:border-0");
    expect(q("pdf-viewport").className).toContain("flex-1");
  });
});
