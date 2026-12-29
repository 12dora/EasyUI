// @vitest-environment happy-dom
/**
 * 用户风险:翻页 / 缩放后旧渲染任务不取消(画面错页、CPU 空转);适合宽度不跟容器;打开失败无重试;
 * 宿主字节被 pdfjs 分离后重试失败;受控页码被组件私自改写;键盘翻页在输入框里误触发。
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fitWidthPercent, PdfPreview, stepZoom, swipeDirection, type PdfjsLike, type PdfjsPage, type PdfjsRenderTask, type PdfPreviewProps } from "./index";

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let container: HTMLDivElement;
let root: Root;
let resize: ((width: number) => void) | null;

interface FakeTask extends PdfjsRenderTask {
  page: number;
  scale: number;
  cancelled: boolean;
  finish: () => void;
}

interface Fake {
  pdfjs: PdfjsLike & { GlobalWorkerOptions: { workerSrc: string } };
  getDocument: ReturnType<typeof vi.fn>;
  destroyed: number;
  renders: FakeTask[];
}

function fakePage(page: number, renders: FakeTask[], renderError?: unknown, width = 600): PdfjsPage {
  return {
    getViewport: ({ scale }) => ({ width: width * scale, height: width * 1.4 * scale }),
    render: ({ viewport }) => {
      let finish = () => undefined as void;
      const promise = new Promise<void>((resolve, reject) => {
        finish = resolve;
        if (renderError !== undefined) reject(renderError);
      });
      const task: FakeTask = { page, scale: viewport.width / width, cancelled: false, promise, finish, cancel: () => (task.cancelled = true) };
      renders.push(task);
      return task;
    },
  };
}

function createFake({ numPages = 3, fail = 0, renderError }: { numPages?: number; fail?: number; renderError?: unknown } = {}): Fake {
  const fake = { destroyed: 0, renders: [] as FakeTask[] } as Fake;
  let failures = fail;
  fake.getDocument = vi.fn(() => ({
    promise:
      failures-- > 0
        ? Promise.reject(new Error("401"))
        : Promise.resolve({ numPages, getPage: (n: number) => Promise.resolve(fakePage(n, fake.renders, renderError)) }),
    destroy: () => {
      fake.destroyed += 1;
    },
  }));
  fake.pdfjs = { getDocument: fake.getDocument, GlobalWorkerOptions: { workerSrc: "" } } as Fake["pdfjs"];
  return fake;
}

async function show(fake: Fake, props: Partial<PdfPreviewProps> = {}) {
  await act(async () => {
    root.render(<PdfPreview source={{ url: "https://example.com/a.pdf" }} loadPdfjs={() => Promise.resolve(fake.pdfjs)} testId="pdf" locale="zh-CN" {...props} />);
  });
  await flush();
}

async function flush() {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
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

async function swipe(dx: number, dy = 0, fingers = 1) {
  const viewport = q("pdf-viewport");
  const touches = Array.from({ length: fingers }, () => ({ clientX: 200, clientY: 300 }));
  await act(async () => {
    viewport.dispatchEvent(Object.assign(new Event("touchstart", { bubbles: true }), { touches, changedTouches: touches }));
    const end = [{ clientX: 200 + dx, clientY: 300 + dy }];
    viewport.dispatchEvent(Object.assign(new Event("touchend", { bubbles: true }), { touches: [], changedTouches: end }));
  });
  await flush();
}

async function key(value: string, target: HTMLElement = q("pdf")) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));
  });
  await flush();
}

function lastRender(fake: Fake): FakeTask {
  const task = fake.renders[fake.renders.length - 1];
  if (!task) throw new Error("no render");
  return task;
}

beforeEach(() => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  resize = null;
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
  vi.unstubAllGlobals();
});

describe("PdfPreview 打开与渲染", () => {
  it("加载中显示骨架,就绪后渲染第 1 页并写入 workerSrc", async () => {
    const fake = createFake();
    let release: (pdfjs: PdfjsLike) => void = () => undefined;
    const pending = new Promise<PdfjsLike>((resolve) => {
      release = resolve;
    });
    await show(fake, { loadPdfjs: () => pending, workerSrc: "/pdf.worker.mjs" });
    expect(q("pdf-loading").getAttribute("role")).toBe("status");
    expect(q("pdf").getAttribute("aria-busy")).toBe("true");
    expect(q<HTMLButtonElement>("pdf-next").disabled).toBe(true);

    await act(async () => release(fake.pdfjs));
    await flush();
    expect(fake.pdfjs.GlobalWorkerOptions.workerSrc).toBe("/pdf.worker.mjs");
    expect(fake.getDocument).toHaveBeenCalledWith({ url: "https://example.com/a.pdf" });
    expect(q("pdf-counter").textContent).toBe("1 / 3");
    expect(q("pdf-page").getAttribute("aria-label")).toBe("第 1 页");
    await act(async () => lastRender(fake).finish());
    expect(q("pdf-page").querySelector("canvas")).not.toBeNull();
  });

  it("resources 交给 getDocument(扫描件图像解码与中日韩字体所需的资源地址)", async () => {
    const fake = createFake();
    const resources = { wasmUrl: "/pdfjs/wasm/", cMapUrl: "/pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: "/pdfjs/standard_fonts/" };
    await show(fake, { resources });
    expect(fake.getDocument).toHaveBeenCalledWith({ ...resources, url: "https://example.com/a.pdf" });
  });

  it("宿主内联加载器每次渲染都是新函数,不重新打开文档", async () => {
    const fake = createFake();
    await show(fake);
    await show(fake);
    expect(fake.getDocument).toHaveBeenCalledTimes(1);
  });

  it("data 来源每次打开都复制字节(pdfjs 分离 buffer 后仍可重试)", async () => {
    const fake = createFake({ fail: 1 });
    const data = new Uint8Array([1, 2, 3]);
    await show(fake, { source: { data } });
    await click("pdf-retry");
    const [first, second] = fake.getDocument.mock.calls.map((call) => (call[0] as { data: Uint8Array }).data);
    expect(first).not.toBe(data);
    expect(second).not.toBe(first);
    expect(Array.from(second ?? [])).toEqual([1, 2, 3]);
  });
});

describe("PdfPreview 翻页", () => {
  it("按钮与 PageUp/PageDown 翻页,首末页按钮不可用", async () => {
    const fake = createFake({ numPages: 2 });
    const onPageChange = vi.fn();
    await show(fake, { onPageChange });
    expect(q<HTMLButtonElement>("pdf-prev").disabled).toBe(true);
    await click("pdf-next");
    expect(q("pdf-counter").textContent).toBe("2 / 2");
    expect(q<HTMLButtonElement>("pdf-next").disabled).toBe(true);
    await key("PageDown");
    expect(onPageChange).toHaveBeenCalledTimes(1);
    await key("PageUp");
    expect(q("pdf-counter").textContent).toBe("1 / 2");
    expect(onPageChange).toHaveBeenLastCalledWith(1);
  });

  it("受控页码:只通知不改写,越界页码钳制到总页数", async () => {
    const fake = createFake({ numPages: 3 });
    const onPageChange = vi.fn();
    await show(fake, { page: 9, onPageChange });
    expect(q("pdf-counter").textContent).toBe("3 / 3");
    await click("pdf-prev");
    expect(onPageChange).toHaveBeenCalledWith(2);
    expect(q("pdf-counter").textContent).toBe("3 / 3");
  });

  it("换页与卸载时取消进行中的渲染任务并销毁文档", async () => {
    const fake = createFake();
    await show(fake);
    const first = lastRender(fake);
    await click("pdf-next");
    expect(first.cancelled).toBe(true);
    expect(lastRender(fake).page).toBe(2);
    const second = lastRender(fake);
    act(() => root.unmount());
    expect(second.cancelled).toBe(true);
    expect(fake.destroyed).toBe(1);
    root = createRoot(container);
  });

  it("输入框内的按键与带 Ctrl 的组合不翻页", async () => {
    const fake = createFake();
    await show(fake, { renderActions: () => <input data-test-id="host-input" /> });
    await key("PageDown", q("host-input"));
    await act(async () => {
      q("pdf").dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown", ctrlKey: true, bubbles: true }));
    });
    expect(q("pdf-counter").textContent).toBe("1 / 3");
  });
});

describe("PdfPreview 缩放", () => {
  it("缺省适合宽度,跟随容器宽度重算", async () => {
    const fake = createFake();
    await show(fake);
    await act(async () => resize?.(400));
    await flush();
    expect(q("pdf-zoom").textContent).toBe(`${Math.round(fitWidthPercent(400, 600))}%`);
    expect(q("pdf-fit").getAttribute("aria-pressed")).toBe("true");
    await act(async () => resize?.(1600));
    await flush();
    expect(q("pdf-zoom").textContent).toBe("200%");
  });

  it("放大 / 缩小走档位,+/- 键同效,适合宽度可回到自适应", async () => {
    const fake = createFake();
    await show(fake);
    await act(async () => resize?.(800));
    await flush();
    expect(q("pdf-zoom").textContent).toBe("100%");
    await click("pdf-zoom-in");
    expect(q("pdf-zoom").textContent).toBe(`${stepZoom(100, "in")}%`);
    expect(q("pdf-fit").getAttribute("aria-pressed")).toBe("false");
    const before = lastRender(fake);
    await key("-");
    await key("-");
    expect(q("pdf-zoom").textContent).toBe(`${stepZoom(100, "out")}%`);
    expect(before.cancelled).toBe(true);
    await click("pdf-fit");
    expect(q("pdf-zoom").textContent).toBe("100%");
  });

  it("到上限后放大不可用", async () => {
    const fake = createFake();
    await show(fake);
    for (let i = 0; i < 14; i += 1) await key("+");
    expect(q("pdf-zoom").textContent).toBe("300%");
    expect(q<HTMLButtonElement>("pdf-zoom-in").disabled).toBe(true);
  });
});

describe("PdfPreview 失败与插槽", () => {
  it("打开失败显示错误与重试,重试成功后恢复;通知宿主", async () => {
    const fake = createFake({ fail: 1 });
    const onError = vi.fn();
    await show(fake, { onError });
    expect(q("pdf-error").getAttribute("role")).toBe("alert");
    expect(q("pdf-error").textContent).toContain("无法打开 PDF");
    expect(onError).toHaveBeenCalledTimes(1);
    expect(q<HTMLButtonElement>("pdf-next").disabled).toBe(true);
    await click("pdf-retry");
    expect(fake.getDocument).toHaveBeenCalledTimes(2);
    expect(q("pdf-counter").textContent).toBe("1 / 3");
  });

  it("渲染失败进错误态", async () => {
    const fake = createFake({ renderError: new Error("broken page") });
    await show(fake);
    expect(q("pdf-error").textContent).toContain("无法打开 PDF");
  });

  it("渲染被取消(RenderingCancelledException)不算失败", async () => {
    const fake = createFake({ renderError: Object.assign(new Error("x"), { name: "RenderingCancelledException" }) });
    await show(fake);
    expect(container.querySelector('[data-test-id="pdf-error"]')).toBeNull();
    expect(q("pdf-counter").textContent).toBe("1 / 3");
  });

  it("renderActions 拿到当前页与总页数;英文文案", async () => {
    const fake = createFake();
    await show(fake, {
      locale: "en",
      renderActions: ({ page, numPages }) => <a href="https://example.com/a.pdf">{`${page}/${numPages}`}</a>,
    });
    expect(q("pdf-actions").textContent).toBe("1/3");
    expect(q("pdf-toolbar").getAttribute("aria-label")).toBe("PDF toolbar");
    expect(q("pdf-fit").textContent).toBe("Fit width");
  });
});

describe("PdfPreview 可访问名称与占满高度", () => {
  it("可聚焦外框是带名称的 region;aria-label 覆盖缺省名称", async () => {
    const fake = createFake();
    await show(fake);
    expect(q("pdf").getAttribute("role")).toBe("region");
    expect(q("pdf").getAttribute("aria-label")).toBe("PDF 预览");
    expect(q("pdf").tabIndex).toBe(0);
    await show(fake, { "aria-label": "合同正文", locale: "en" });
    expect(q("pdf").getAttribute("aria-label")).toBe("合同正文");
    await show(fake, { locale: "en" });
    expect(q("pdf").getAttribute("aria-label")).toBe("PDF preview");
  });

  it("fill:外框 flex-1 占满剩余高度(非 flex 定高父容器下 h-full),内容区取消最小高度", async () => {
    const fake = createFake();
    await show(fake);
    expect(q("pdf").classList.contains("flex-1")).toBe(false);
    expect(q("pdf").classList.contains("h-full")).toBe(false);
    expect(q("pdf-viewport").classList.contains("min-h-80")).toBe(true);
    await show(fake, { fill: true, className: "rounded-none" });
    expect(q("pdf").classList.contains("flex-1")).toBe(true);
    expect(q("pdf").classList.contains("h-full")).toBe(true);
    expect(q("pdf").classList.contains("min-h-0")).toBe(true);
    expect(q("pdf").classList.contains("rounded-none")).toBe(true);
    expect(q("pdf").hasAttribute("data-fill")).toBe(true);
    expect(q("pdf-viewport").classList.contains("min-h-0")).toBe(true);
    expect(q("pdf-viewport").classList.contains("min-h-80")).toBe(false);
  });
});

describe("PdfPreview 触屏横滑翻页", () => {
  it("左滑下一页、右滑上一页;竖向为主、位移不够、双指都不翻", async () => {
    const fake = createFake();
    const onPageChange = vi.fn();
    await show(fake, { onPageChange });
    await swipe(-80);
    expect(q("pdf-counter").textContent).toBe("2 / 3");
    await swipe(80);
    expect(q("pdf-counter").textContent).toBe("1 / 3");
    await swipe(-30);
    await swipe(-80, 90);
    await swipe(-80, 0, 2);
    expect(q("pdf-counter").textContent).toBe("1 / 3");
    expect(onPageChange.mock.calls).toEqual([[2], [1]]);
  });

  it("放大后内容区可横向滚动时,横滑是平移不翻页", async () => {
    const fake = createFake();
    await show(fake);
    vi.spyOn(q("pdf-viewport"), "scrollWidth", "get").mockReturnValue(1200);
    vi.spyOn(q("pdf-viewport"), "clientWidth", "get").mockReturnValue(400);
    await swipe(-80);
    expect(q("pdf-counter").textContent).toBe("1 / 3");
  });

  it("swipeDirection:水平位移 ≥ 48 且明显大于竖直位移", () => {
    expect(swipeDirection(-48, 0)).toBe("next");
    expect(swipeDirection(60, 30)).toBe("prev");
    expect(swipeDirection(47, 0)).toBeNull();
    expect(swipeDirection(60, 40)).toBeNull();
  });
});

describe("PdfPreview onReachedEnd", () => {
  it("翻到最后一页调一次,来回翻不重复", async () => {
    const fake = createFake({ numPages: 2 });
    const onReachedEnd = vi.fn();
    await show(fake, { onReachedEnd });
    expect(onReachedEnd).not.toHaveBeenCalled();
    await click("pdf-next");
    expect(onReachedEnd).toHaveBeenCalledTimes(1);
    await click("pdf-prev");
    await click("pdf-next");
    expect(onReachedEnd).toHaveBeenCalledTimes(1);
  });

  it("单页文档打开即调", async () => {
    const onReachedEnd = vi.fn();
    await show(createFake({ numPages: 1 }), { onReachedEnd });
    expect(onReachedEnd).toHaveBeenCalledTimes(1);
  });
});

describe("PdfPreview onReady", () => {
  const drawn = async (fake: Fake) => {
    await act(async () => lastRender(fake).finish());
    await flush();
  };

  it("第一页画出来才调,每份打开的文档一次,翻页不重复", async () => {
    const fake = createFake();
    const onReady = vi.fn();
    await show(fake, { onReady });
    expect(onReady).not.toHaveBeenCalled();
    await drawn(fake);
    expect(onReady).toHaveBeenCalledTimes(1);
    await click("pdf-next");
    await drawn(fake);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("打开失败不调;重试后画出页面才调", async () => {
    const fake = createFake({ fail: 1 });
    const onReady = vi.fn();
    await show(fake, { onReady });
    expect(onReady).not.toHaveBeenCalled();
    await click("pdf-retry");
    expect(onReady).not.toHaveBeenCalled();
    await drawn(fake);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("渲染失败:只通知 onError,不算就绪", async () => {
    const onReady = vi.fn();
    const onError = vi.fn();
    await show(createFake({ renderError: new Error("broken page") }), { onReady, onError });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onReady).not.toHaveBeenCalled();
  });
});
