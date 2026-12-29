// @vitest-environment happy-dom
/**
 * 用户风险:打印框在字体 / 图片落定前弹出(缺图、回落字体);严格模式下弹两次;`autoprint=0` 调试时仍自动弹;
 * 关掉打印页后浏览器标题与页边框变量残留;工具栏被印到纸上。
 */
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrintDocument, PrintToolbar } from "./index";

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let container: HTMLDivElement;
let root: Root;
let print: ReturnType<typeof vi.fn>;

function Harness({ ready, busy, autoPrint }: { ready: boolean; busy: boolean; autoPrint?: boolean }) {
  return (
    <PrintDocument title="季度报表" subtitle="共 3 页" ready={ready} testId="doc" locale="zh-CN" autoPrint={autoPrint}>
      {busy ? <span aria-busy="true" /> : <p>正文</p>}
    </PrintDocument>
  );
}

async function show(ready: boolean, busy = false, autoPrint?: boolean) {
  await act(async () => {
    root.render(<Harness ready={ready} busy={busy} autoPrint={autoPrint} />);
  });
}

async function elapse(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function q<T extends HTMLElement = HTMLElement>(testId: string): T | null {
  return container.querySelector<T>(`[data-test-id="${testId}"]`);
}

beforeEach(() => {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  Object.defineProperty(document, "fonts", { value: { ready: Promise.resolve() }, configurable: true });
  window.history.replaceState({}, "", "/reports/r1/print?o=x");
  print = vi.fn();
  window.print = print as unknown as typeof window.print;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("PrintDocument 自动打印", () => {
  it("就绪且图片落定后只打印一次", async () => {
    await show(false, true);
    await elapse(11_000);
    expect(print).not.toHaveBeenCalled();

    await show(true, true);
    await elapse(500);
    expect(print).not.toHaveBeenCalled();

    await show(true, false);
    await elapse(200);
    expect(print).toHaveBeenCalledTimes(1);

    await show(false, false);
    await show(true, false);
    await elapse(11_000);
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("图片一直不落定时,10s 兜底后照样打印", async () => {
    await show(true, true);
    await elapse(9_900);
    expect(print).not.toHaveBeenCalled();
    await elapse(200);
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("autoprint=0 不自动打印,工具栏等落定后仍可打印", async () => {
    window.history.replaceState({}, "", "/reports/r1/print?o=x&autoprint=0");
    await show(true);
    await elapse(11_000);
    expect(print).not.toHaveBeenCalled();
    const button = q<HTMLButtonElement>("doc-print");
    expect(button?.textContent).toContain("打印");
    expect(button?.querySelector('[data-icon="printer"]')).not.toBeNull();
    act(() => button?.click());
    await elapse(0);
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("autoPrint={false} 不自动打印", async () => {
    await show(true, false, false);
    await elapse(11_000);
    expect(print).not.toHaveBeenCalled();
  });

  it("未就绪时打印不可用,纸面 aria-busy", async () => {
    await show(false);
    expect(q<HTMLButtonElement>("doc-print")?.disabled).toBe(true);
    expect(q("doc-sheet")?.getAttribute("aria-busy")).toBe("true");
  });
});

describe("PrintDocument 严格模式与连点", () => {
  it("StrictMode 下副作用跑两遍,仍只自动打印一次", async () => {
    await act(async () => {
      root.render(
        <StrictMode>
          <Harness ready busy={false} />
        </StrictMode>,
      );
    });
    await elapse(11_000);
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("等待期间连点「打印」只弹一次", async () => {
    window.history.replaceState({}, "", "/reports/r1/print?autoprint=0");
    await show(true, true);
    const button = q<HTMLButtonElement>("doc-print");
    act(() => button?.click());
    act(() => button?.click());
    await elapse(500);
    expect(print).not.toHaveBeenCalled();
    await show(true, false);
    await elapse(200);
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("卸载时中止在途等待,不再打印", async () => {
    await show(true, true);
    act(() => root.unmount());
    root = createRoot(container);
    await elapse(11_000);
    expect(print).not.toHaveBeenCalled();
  });
});

describe("PrintDocument 外观与还原", () => {
  it("渲染标题,写浏览器标题与页边框变量,卸载时还原", async () => {
    document.title = "原标题";
    await show(true);
    expect(container.querySelector(".eui-print-title")?.textContent).toBe("季度报表");
    expect(container.querySelector(".eui-print-subtitle")?.textContent).toBe("共 3 页");
    expect(container.querySelector(".eui-print-subtitle")?.classList.contains("eui-print-muted")).toBe(true);
    expect(q("doc-toolbar")?.hasAttribute("data-print-hide")).toBe(true);
    expect(q("doc-toolbar")?.getAttribute("role")).toBe("toolbar");
    expect(document.title).toBe("季度报表");
    const style = document.documentElement.style;
    expect(style.getPropertyValue("--print-doc-title")).toBe('"季度报表"');
    expect(style.getPropertyValue("--print-doc-pages")).toBe('"第 " counter(page) " 页，共 " counter(pages) " 页"');
    act(() => root.unmount());
    root = createRoot(container);
    expect(document.title).toBe("原标题");
    expect(style.getPropertyValue("--print-doc-title")).toBe("");
    expect(style.getPropertyValue("--print-doc-pages")).toBe("");
  });

  it("关闭:先关窗口,关不掉再后退", async () => {
    await show(true);
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);
    vi.spyOn(window.history, "length", "get").mockReturnValue(2);
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    act(() => q<HTMLButtonElement>("doc-close")?.click());
    expect(close).toHaveBeenCalledTimes(1);
    expect(back).toHaveBeenCalledTimes(1);
  });
});

describe("PrintDocument 纸张方向与形态", () => {
  it("缺省竖版文档:根带 data-variant / data-orientation,有文档头", async () => {
    await show(true);
    expect(q("doc")?.dataset.variant).toBe("document");
    expect(q("doc")?.dataset.orientation).toBe("portrait");
    expect(q("doc-sheet")?.querySelector(".eui-print-head")).not.toBeNull();
  });

  it("横版整张纸面:无文档头,纸面以标题为读屏名,就绪后照常自动打印", async () => {
    await act(async () => {
      root.render(
        <PrintDocument title="结业证书" variant="sheet" orientation="landscape" ready testId="sheet">
          <div className="cert">内容</div>
        </PrintDocument>,
      );
    });
    expect(q("sheet")?.dataset.variant).toBe("sheet");
    expect(q("sheet")?.dataset.orientation).toBe("landscape");
    expect(q("sheet-sheet")?.querySelector(".eui-print-head")).toBeNull();
    expect(q("sheet-sheet")?.getAttribute("aria-label")).toBe("结业证书");
    expect(q("sheet-sheet")?.textContent).toBe("内容");
    await elapse(200);
    expect(print).toHaveBeenCalledTimes(1);
  });

});

describe("PrintToolbar", () => {
  it("给 back 时渲染返回链接、不渲染关闭;英文文案", async () => {
    await act(async () => {
      root.render(<PrintToolbar title="Certificate" ready testId="cert" locale="en" back={{ href: "/certificates", label: "Back to certificates" }} />);
    });
    const link = q<HTMLAnchorElement>("cert-back");
    expect(link?.tagName).toBe("A");
    expect(link?.getAttribute("href")).toBe("/certificates");
    expect(link?.getAttribute("aria-label")).toBe("Back to certificates");
    expect(link?.textContent).toContain("Back");
    expect(q("cert-close")).toBeNull();
    expect(q("cert-toolbar")?.getAttribute("aria-label")).toBe("Print toolbar");
  });

  it("close={false} 只留打印;onPrint 覆盖缺省打印", async () => {
    const onPrint = vi.fn();
    await act(async () => {
      root.render(<PrintToolbar title="T" ready testId="bar" close={false} onPrint={onPrint} />);
    });
    expect(q("bar-close")).toBeNull();
    act(() => q<HTMLButtonElement>("bar-print")?.click());
    expect(onPrint).toHaveBeenCalledTimes(1);
    expect(print).not.toHaveBeenCalled();
  });

  it("onClose 替换缺省关闭(WebView 关页接口)", async () => {
    const onClose = vi.fn();
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);
    await act(async () => {
      root.render(<PrintToolbar title="T" ready testId="bar" onClose={onClose} />);
    });
    act(() => q<HTMLButtonElement>("bar-close")?.click());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it("独立使用时缺省打印也等整页图片落定", async () => {
    await act(async () => {
      root.render(
        <>
          <PrintToolbar title="T" ready testId="bar" />
          <span aria-busy="true" data-test-id="pending-image" />
        </>,
      );
    });
    act(() => q<HTMLButtonElement>("bar-print")?.click());
    await elapse(500);
    expect(print).not.toHaveBeenCalled();
    await act(async () => {
      root.render(<PrintToolbar title="T" ready testId="bar" />);
    });
    await elapse(200);
    expect(print).toHaveBeenCalledTimes(1);
  });
});

describe("PrintDocument 屏幕提示与窄屏适配", () => {
  function sizeOf(element: Element): { width: number; height: number } {
    if (element.classList.contains("eui-print-canvas")) return { width: 358, height: 900 };
    if (element.classList.contains("eui-print-sheet")) return { width: 1123, height: 794 };
    return { width: 0, height: 0 };
  }

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return sizeOf(this).width;
    });
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
      return sizeOf(this).height;
    });
  });

  it("notice 渲染在工具栏与纸面之间,打印时隐藏", async () => {
    await act(async () => {
      root.render(
        <PrintDocument title="证书" ready autoPrint={false} testId="doc" locale="zh-CN" notice={<span>已撤销</span>}>
          <p>正文</p>
        </PrintDocument>,
      );
    });
    const notice = q("doc-notice");
    expect(notice?.textContent).toBe("已撤销");
    expect(notice?.hasAttribute("data-print-hide")).toBe(true);
    const parts = Array.from(q("doc")!.children);
    expect(parts.indexOf(notice!)).toBe(1);
    expect(parts[2]?.contains(q("doc-sheet"))).toBe(true);
  });

  it("没有 notice 时不渲染提示容器", async () => {
    await show(true, false, false);
    expect(q("doc-notice")).toBeNull();
  });

  it("整张纸面放不下时等比缩小并按缩放后尺寸占位", async () => {
    await act(async () => {
      root.render(
        <PrintDocument title="证书" variant="sheet" orientation="landscape" ready autoPrint={false} testId="doc" locale="zh-CN">
          <p>正文</p>
        </PrintDocument>,
      );
    });
    const fit = q("doc-fit")!;
    expect(fit.dataset.fit).toBe("scaled");
    const scale = Number(fit.style.getPropertyValue("--print-fit-scale"));
    expect(scale).toBeCloseTo(358 / 1123, 2);
    expect(fit.style.getPropertyValue("--print-fit-width")).toBe(`${Math.round(1123 * scale)}px`);
    expect(fit.style.getPropertyValue("--print-fit-height")).toBe(`${Math.round(794 * scale)}px`);
  });

  it("文档形态不缩放(窄屏随宽度重排)", async () => {
    await show(true, false, false);
    expect(q("doc-fit")?.hasAttribute("data-fit")).toBe(false);
  });
});
