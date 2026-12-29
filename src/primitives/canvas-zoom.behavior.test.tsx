// @vitest-environment happy-dom
/** 用户风险:缩放按钮两端未禁用或缺少读屏名称;Ctrl/⌘ + 滚轮触发整页缩放,普通滚轮被误拦;首次居中/按宽适配与重挂载行为不对。 */
import { act, StrictMode, useLayoutEffect, useRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, flush, mount } from "../testing";
import { CanvasZoomViewport, useCanvasZoom, type CanvasZoom } from "./canvas-zoom";
import { Harness, installResizeStub, parseTransformScale, q, rectOf, stubViewportBoxes, wheelEvent } from "./canvas-zoom-test-support";

afterEach(async () => {
  await cleanup();
});

describe("CanvasZoomBar", () => {
  it("提供工具栏与按钮的无障碍名称,两端禁用,适配按钮为一次性动作(无 aria-pressed)", async () => {
    const view = await mount(<Harness options={{ min: 0.5, max: 1.5, defaultScale: 0.5 }} />);
    const toolbar = q(view.host, '[role="toolbar"]');
    const outBtn = q<HTMLButtonElement>(view.host, '[data-test-id="zoom-bar-zoom-out"]');
    const inBtn = q<HTMLButtonElement>(view.host, '[data-test-id="zoom-bar-zoom-in"]');
    const fitBtn = q<HTMLButtonElement>(view.host, '[data-test-id="zoom-bar-fit"]');
    const percent = q(view.host, '[data-test-id="zoom-bar-zoom"]');

    expect(toolbar.getAttribute("aria-label")).toBe("画布缩放");
    expect(outBtn.getAttribute("aria-label")).toBe("缩小");
    expect(inBtn.getAttribute("aria-label")).toBe("放大");
    expect(fitBtn.textContent).toBe("适配画布");
    expect(fitBtn.hasAttribute("aria-pressed")).toBe(false);
    expect(percent.textContent).toBe("50%");
    expect(outBtn.disabled).toBe(true);
    expect(inBtn.disabled).toBe(false);

    // 连续放大到上限 150%,放大按钮禁用、缩小按钮启用。
    for (let step = 0; step < 10 && !inBtn.disabled; step += 1) {
      await act(async () => inBtn.click());
      await flush();
    }
    expect(percent.textContent).toBe("150%");
    expect(inBtn.disabled).toBe(true);
    expect(outBtn.disabled).toBe(false);
  });

  it("支持英文 locale 默认文案", async () => {
    const view = await mount(<Harness locale="en" />);
    expect(q(view.host, '[role="toolbar"]').getAttribute("aria-label")).toBe("Canvas zoom");
    expect(q(view.host, '[data-test-id="zoom-bar-zoom-out"]').getAttribute("aria-label")).toBe("Zoom out");
    expect(q(view.host, '[data-test-id="zoom-bar-zoom-in"]').getAttribute("aria-label")).toBe("Zoom in");
    expect(q(view.host, '[data-test-id="zoom-bar-fit"]').textContent).toBe("Fit canvas");
  });
});

describe("CanvasZoomViewport", () => {
  it("在滚动容器与缩放层上渲染稳定 data-part,Ctrl/⌘+滚轮阻止默认并缩放,普通滚轮不拦截", async () => {
    let latest: CanvasZoom | null = null;
    const view = await mount(<Harness onReady={(zoom) => (latest = zoom)} />);
    const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
    const scaledLayer = q(view.host, '[data-part="canvas-zoom-content"] > div');

    expect(viewport.getAttribute("data-test-id")).toBe("zoom-vp");
    expect(scaledLayer.style.transform).toBe("scale(1)");

    // 普通滚轮:不阻止默认,也不改变缩放比例。
    const plain = wheelEvent({ deltaY: -120 });
    await act(async () => {
      viewport.dispatchEvent(plain);
    });
    expect(plain.defaultPrevented).toBe(false);
    expect(latest!.scale).toBe(1);

    // Ctrl + 滚轮:阻止默认并放大。
    const ctrlWheel = wheelEvent({ deltaY: -120, ctrlKey: true });
    await act(async () => {
      viewport.dispatchEvent(ctrlWheel);
    });
    await flush();
    expect(ctrlWheel.defaultPrevented).toBe(true);
    expect(latest!.scale).toBeGreaterThan(1);
    expect(scaledLayer.style.transform).toBe(`scale(${latest!.scale})`);

    // Meta(⌘) + 滚轮:同样阻止默认并缩小。
    const before = latest!.scale;
    const metaWheel = wheelEvent({ deltaY: 120, metaKey: true });
    await act(async () => {
      viewport.dispatchEvent(metaWheel);
    });
    await flush();
    expect(metaWheel.defaultPrevented).toBe(true);
    expect(latest!.scale).toBeLessThan(before);
  });

  it("defaultScale 为 0.5 时按未缩放自然尺寸首次居中(1200 内容在 400 视口居中为 100)", async () => {
    // 模拟真实浏览器行为:带 transform: scale() 的元素及其后代 getBoundingClientRect 会乘以缩放比例。
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, 400, 300);
        if (part === "canvas-zoom-content") {
          const s = parseTransformScale(el);
          return rectOf(0, 0, 1200 * s, 900 * s);
        }
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: 400, height: 300 }),
    );
    try {
      const view = await mount(<Harness options={{ defaultScale: 0.5 }} />);
      await flush();
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      expect(viewport.scrollLeft).toBe(100);
      expect(viewport.scrollTop).toBe(0);
    } finally {
      restore();
    }
  });

  it("挂载首帧父级 layout effect 里的 reveal 排在首次居中之后生效,不被首次居中覆盖", async () => {
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-content") return rectOf(0, 0, 1200, 900);
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, 400, 300);
        if (el.getAttribute("data-test-id") === "initial-target") return rectOf(700, 500, 120, 60);
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: 400, height: 300 }),
    );

    function RevealOnMount() {
      const zoom = useCanvasZoom();
      const targetRef = useRef<HTMLDivElement | null>(null);
      useLayoutEffect(() => {
        if (targetRef.current) zoom.reveal(targetRef.current);
      }, [zoom]);
      return (
        <CanvasZoomViewport zoom={zoom} testId="zoom-vp">
          <div ref={targetRef} data-test-id="initial-target">
            初始选中节点
          </div>
        </CanvasZoomViewport>
      );
    }

    try {
      const view = await mount(<RevealOnMount />);
      await flush(2);
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      // 首次居中把 scrollLeft 设为 400、scrollTop 设为 0;随后显露把目标(right 820, bottom 560)滚入安全区(376, 276)。
      expect(viewport.scrollLeft).toBe(844);
      expect(viewport.scrollTop).toBe(284);
    } finally {
      restore();
    }
  });
});

describe("CanvasZoomViewport 首次适配与重挂载", () => {
  it("initialFitWidthMin 首次按宽度适配(1200 在 1000 → 0.83;在 400 → 0.67 居中),后续尺寸变化与手动缩放均不被重置", async () => {
    const ro = installResizeStub();
    let vpWidth = 1000;
    let contentWidth = 1200;
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, vpWidth, 400);
        if (part === "canvas-zoom-content") return rectOf(0, 0, contentWidth, 900);
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: vpWidth, height: 400 }),
    );
    try {
      let latest: CanvasZoom | null = null;
      const view = await mount(<Harness options={{ initialFitWidthMin: 0.67 }} onReady={(zoom) => (latest = zoom)} />);
      await flush();
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      const content = q(view.host, '[data-part="canvas-zoom-content"]');

      // 1200 内容在 1000 视口:按宽缩到 1000/1200 ≈ 0.83(工具栏显示 83%)。
      expect(latest!.scale).toBeCloseTo(1000 / 1200, 4);
      expect(q(view.host, '[data-test-id="zoom-bar-zoom"]').textContent).toBe("83%");
      expect(viewport.scrollLeft).toBe(0);
      expect(viewport.scrollTop).toBe(0);

      // 后续内容宽度变化不重新缩放;手动缩放后内容再次变化也保持手动比例。
      contentWidth = 1600;
      await ro.notify(content, 1600, 900);
      expect(latest!.scale).toBeCloseTo(1000 / 1200, 4);

      await act(async () => latest!.zoom("in"));
      await flush();
      const manualScale = latest!.scale;
      expect(manualScale).toBeCloseTo(0.9, 4);

      contentWidth = 2000;
      await ro.notify(content, 2000, 900);
      expect(latest!.scale).toBeCloseTo(manualScale, 4);
      await view.unmount();

      // 1200 内容在 400 视口:不低于 initialFitWidthMin(0.67),并水平居中((1200 * 0.67 - 400) / 2 = 202)。
      vpWidth = 400;
      contentWidth = 1200;
      const narrow = await mount(<Harness options={{ initialFitWidthMin: 0.67 }} onReady={(zoom) => (latest = zoom)} />);
      await flush();
      const narrowVp = q(narrow.host, '[data-part="canvas-zoom-viewport"]');
      expect(latest!.scale).toBeCloseTo(0.67, 4);
      expect(narrowVp.scrollLeft).toBeCloseTo(202, 4);
      expect(narrowVp.scrollTop).toBe(0);
    } finally {
      ro.restore();
      restore();
    }
  });

  it("同一 zoom 钩子卸载并重挂载视口后重新执行首次居中;StrictMode 同一元素重放不重复重置", async () => {
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, 400, 300);
        if (part === "canvas-zoom-content") return rectOf(0, 0, 1200, 900);
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: 400, height: 300 }),
    );

    function Remountable({ show, onReady }: { show: boolean; onReady: (zoom: CanvasZoom) => void }) {
      const zoom = useCanvasZoom();
      onReady(zoom);
      return show ? (
        <CanvasZoomViewport zoom={zoom} testId="zoom-vp">
          <div>节点</div>
        </CanvasZoomViewport>
      ) : null;
    }

    try {
      let latest: CanvasZoom | null = null;
      const view = await mount(
        <StrictMode>
          <Remountable show onReady={(zoom) => (latest = zoom)} />
        </StrictMode>,
      );
      await flush();
      const firstVp = q(view.host, '[data-part="canvas-zoom-viewport"]');
      expect(firstVp.scrollLeft).toBe(400);

      // 用户滚动后仅触发父组件重渲染(同一视口元素),不被重置。
      firstVp.scrollLeft = 120;
      await view.rerender(
        <StrictMode>
          <Remountable show onReady={(zoom) => (latest = zoom)} />
        </StrictMode>,
      );
      await flush();
      expect(q(view.host, '[data-part="canvas-zoom-viewport"]').scrollLeft).toBe(120);

      // 卸载再重挂载 CanvasZoomViewport(新 DOM 元素,同一 zoom 钩子):重新居中到 400。
      await view.rerender(
        <StrictMode>
          <Remountable show={false} onReady={(zoom) => (latest = zoom)} />
        </StrictMode>,
      );
      await view.rerender(
        <StrictMode>
          <Remountable show onReady={(zoom) => (latest = zoom)} />
        </StrictMode>,
      );
      await flush();
      const secondVp = q(view.host, '[data-part="canvas-zoom-viewport"]');
      expect(secondVp).not.toBe(firstVp);
      expect(secondVp.scrollLeft).toBe(400);
      expect(latest!.scale).toBe(1);
    } finally {
      restore();
    }
  });
});
