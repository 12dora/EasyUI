/** 画布缩放行为测试的共用替身:尺寸观察器、视口盒子与最小宿主。 */
import { act } from "react";
import { vi } from "vitest";
import { flush } from "../testing";
import { CanvasZoomBar, CanvasZoomViewport, useCanvasZoom, type CanvasZoom, type CanvasZoomOptions } from "./canvas-zoom";

export function q<T extends HTMLElement = HTMLElement>(host: ParentNode, selector: string): T {
  const element = host.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

export function rectOf(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, right: left + width, bottom: top + height, width, height, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

export function parseTransformScale(element: HTMLElement): number {
  let current: HTMLElement | null = element;
  while (current) {
    const match = /scale\(([^)]+)\)/.exec(current.style.transform);
    if (match) return Number(match[1]) || 1;
    current = current.parentElement;
  }
  return 1;
}

export interface ResizeStub {
  notify(target: Element, width: number, height: number): Promise<void>;
  restore(): void;
}

export function installResizeStub(): ResizeStub {
  const observers = new Set<{ readonly cb: ResizeObserverCallback; readonly targets: Set<Element> }>();
  const origRO = globalThis.ResizeObserver;
  class StubRO {
    private readonly record: { readonly cb: ResizeObserverCallback; readonly targets: Set<Element> };
    constructor(cb: ResizeObserverCallback) {
      this.record = { cb, targets: new Set() };
      observers.add(this.record);
    }
    observe(target: Element) {
      this.record.targets.add(target);
    }
    unobserve(target: Element) {
      this.record.targets.delete(target);
    }
    disconnect() {
      this.record.targets.clear();
      observers.delete(this.record);
    }
  }
  globalThis.ResizeObserver = StubRO as unknown as typeof ResizeObserver;
  return {
    async notify(target: Element, width: number, height: number) {
      await act(async () => {
        const entry = {
          target,
          borderBoxSize: [{ inlineSize: width, blockSize: height }],
          contentRect: { width, height },
        } as unknown as ResizeObserverEntry;
        for (const item of observers) {
          if (item.targets.has(target)) item.cb([entry], {} as ResizeObserver);
        }
      });
      await flush();
    },
    restore() {
      globalThis.ResizeObserver = origRO;
    },
  };
}

export function stubViewportBoxes(
  readRect: (element: HTMLElement) => DOMRect,
  readClient: () => { width: number; height: number },
): () => void {
  const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return readRect(this);
  });
  const widthSpy = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("data-part") === "canvas-zoom-viewport" ? readClient().width : 0;
  });
  const heightSpy = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("data-part") === "canvas-zoom-viewport" ? readClient().height : 0;
  });
  return () => {
    rectSpy.mockRestore();
    widthSpy.mockRestore();
    heightSpy.mockRestore();
  };
}

export function Harness({
  options,
  locale,
  viewportClassName,
  onReady,
}: {
  options?: CanvasZoomOptions;
  locale?: "zh-CN" | "en";
  viewportClassName?: string;
  onReady?: (zoom: CanvasZoom) => void;
}) {
  const zoom = useCanvasZoom(options);
  onReady?.(zoom);
  return (
    <div style={{ width: 600, height: 400 }}>
      <CanvasZoomBar zoom={zoom} locale={locale} testId="zoom-bar" />
      <CanvasZoomViewport zoom={zoom} className={viewportClassName} testId="zoom-vp">
        <div data-test-id="canvas-node" style={{ width: 1200, height: 900 }}>
          节点
        </div>
      </CanvasZoomViewport>
    </div>
  );
}

export function wheelEvent(init: { deltaY: number; ctrlKey?: boolean; metaKey?: boolean; clientX?: number; clientY?: number }): WheelEvent {
  const event = new WheelEvent("wheel", { deltaY: init.deltaY, cancelable: true, bubbles: true });
  // happy-dom 的 WheelEvent 不读 MouseEventInit(ctrlKey / metaKey / clientX / clientY 恒为默认),这里按浏览器行为补上。
  Object.defineProperty(event, "ctrlKey", { value: init.ctrlKey ?? false });
  Object.defineProperty(event, "metaKey", { value: init.metaKey ?? false });
  Object.defineProperty(event, "clientX", { value: init.clientX ?? 200 });
  Object.defineProperty(event, "clientY", { value: init.clientY ?? 150 });
  return event;
}
