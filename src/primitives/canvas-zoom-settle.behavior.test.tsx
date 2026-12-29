// @vitest-environment happy-dom
/** 用户风险:隐藏面板提前耗尽首次居中、展开后定位被旧尺寸截断、相反缩放阻塞后续显露、首帧 fit 丢失、隐藏期替换目标后定位丢失。 */
import { act, useLayoutEffect, useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, flush, mount } from "../testing";
import { CanvasZoomViewport, useCanvasZoom, type CanvasZoom } from "./canvas-zoom";
import { anchoredScroll } from "./canvas-zoom-math";
import { Harness, installResizeStub, q, rectOf, stubViewportBoxes, wheelEvent } from "./canvas-zoom-test-support";

afterEach(async () => {
  await cleanup();
});

describe("CanvasZoomViewport 延迟显露与显隐", () => {
  it("内容展开尚未提交新 sizer 时先记住 reveal,待尺寸提交后再滚动;已卸载目标被丢弃", async () => {
    const ro = installResizeStub();
    let contentHeight = 600;
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-content") return rectOf(0, 0, 1200, contentHeight);
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, 400, 300);
        if (el.getAttribute("data-test-id") === "canvas-node") return rectOf(100, 1000, 120, 60);
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: 400, height: 300 }),
    );

    try {
      let latest: CanvasZoom | null = null;
      const view = await mount(<Harness onReady={(zoom) => (latest = zoom)} />);
      await flush();
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      const content = q(view.host, '[data-part="canvas-zoom-content"]');
      const target = q(view.host, '[data-test-id="canvas-node"]');
      expect(viewport.scrollLeft).toBe(400);
      expect(viewport.scrollTop).toBe(0);

      // 分支展开使当前布局高度增至 1400,但 ResizeObserver 尚未提交新 sizer:此时 reveal 延后而非提前截断。
      contentHeight = 1400;
      await act(async () => latest!.reveal(target));
      expect(viewport.scrollTop).toBe(0);

      await ro.notify(content, 1200, 1400);
      expect(viewport.scrollTop).toBe(784);

      // 再次展开并记住临时节点,但在尺寸提交前移除该节点:提交后不再滚动。
      const detached = document.createElement("div");
      content.appendChild(detached);
      contentHeight = 1800;
      await act(async () => latest!.reveal(detached));
      detached.remove();
      await ro.notify(content, 1200, 1800);
      expect(viewport.scrollTop).toBe(784);
    } finally {
      ro.restore();
      restore();
    }
  });

  it("视口初始隐藏(宽度为 0)时等待显露后再居中与 reveal,且普通缩放窗口不触发重渲染", async () => {
    const ro = installResizeStub();
    let vpWidth = 0;
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-content") return rectOf(0, 0, 1200, 900);
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, vpWidth, 300);
        if (el.getAttribute("data-test-id") === "canvas-node") return rectOf(100, 420, 120, 60);
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: vpWidth, height: 300 }),
    );

    let renders = 0;
    function Counted() {
      renders += 1;
      return <div data-test-id="canvas-node">节点</div>;
    }

    function HiddenHarness({ onReady }: { onReady: (zoom: CanvasZoom) => void }) {
      const zoom = useCanvasZoom();
      onReady(zoom);
      return (
        <CanvasZoomViewport zoom={zoom} testId="zoom-vp">
          <Counted />
        </CanvasZoomViewport>
      );
    }

    try {
      let latest: CanvasZoom | null = null;
      const view = await mount(<HiddenHarness onReady={(zoom) => (latest = zoom)} />);
      await flush();
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      const target = q(view.host, '[data-test-id="canvas-node"]');
      expect(viewport.scrollLeft).toBe(0);

      // 隐藏期间的 reveal 被记住,待视口显露后先居中(400)再显露(bottom 480 → scrollTop 204)。
      await act(async () => latest!.reveal(target));
      expect(viewport.scrollTop).toBe(0);

      vpWidth = 400;
      await ro.notify(viewport, 400, 300);
      expect(viewport.scrollLeft).toBe(400);
      expect(viewport.scrollTop).toBe(204);

      // 视口从 400 拖宽到 520(仍可测)不引起额外重渲染。
      const rendersAfterShow = renders;
      vpWidth = 520;
      await ro.notify(viewport, 520, 300);
      expect(renders).toBe(rendersAfterShow);
    } finally {
      ro.restore();
      restore();
    }
  });
});

describe("CanvasZoomViewport 滚动条与底部留白", () => {
  it("放大引入滚动条使视口变窄时,锚点保持仍按缩放前的视口宽度还原旧居中留白", async () => {
    let vpWidth = 400;
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-content") return rectOf(0, 0, 380, 290);
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, vpWidth, 300);
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: vpWidth, height: 300 }),
    );

    try {
      let latest: CanvasZoom | null = null;
      const view = await mount(<Harness onReady={(zoom) => (latest = zoom)} />);
      await flush();
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      expect(viewport.scrollLeft).toBe(0);

      // 模拟滚轮放大到 ~110% 后出现 15px 纵向滚动条(400 → 385)。
      await act(async () => {
        viewport.dispatchEvent(wheelEvent({ deltaY: -48, ctrlKey: true, clientX: 150, clientY: 100 }));
        vpWidth = 385;
      });
      await flush();

      const expected = anchoredScroll({
        fromScale: 1,
        toScale: latest!.scale,
        anchorX: 150,
        anchorY: 100,
        scrollLeft: 0,
        scrollTop: 0,
        contentWidth: 380,
        contentHeight: 290,
        fromViewportWidth: 400,
        viewportWidth: 385,
        viewportHeight: 300,
      });
      expect(viewport.scrollLeft).toBeCloseTo(expected.left, 4);
    } finally {
      restore();
    }
  });

  it("视口底部内边距(如 pb-16)作为浮动工具栏留白,适配比例、锚点钳制与显露均扣除该高度", async () => {
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-content") return rectOf(0, 0, 300, 600);
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, 400, 364);
        if (el.getAttribute("data-test-id") === "canvas-node") return rectOf(50, 250, 120, 40);
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: 400, height: 364 }),
    );
    const origGetComputedStyle = window.getComputedStyle;
    const styleSpy = vi.spyOn(window, "getComputedStyle").mockImplementation((el: Element, pseudo?: string | null) => {
      const style = origGetComputedStyle.call(window, el, pseudo);
      if (el.getAttribute("data-part") === "canvas-zoom-viewport") {
        return new Proxy(style, {
          get(target, prop, receiver) {
            if (prop === "paddingBottom") return "64px";
            const value = Reflect.get(target, prop, receiver);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
      }
      return style;
    });

    try {
      let latest: CanvasZoom | null = null;
      const view = await mount(<Harness viewportClassName="pb-16" onReady={(zoom) => (latest = zoom)} />);
      await flush();
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      const target = q(view.host, '[data-test-id="canvas-node"]');

      // 锚点钳制允许滚到底部留白区上方(maxTop = 600 * 1.1 - 300 = 360,而不被裸 clientHeight 364 压回 296)。
      viewport.scrollTop = 300;
      await act(async () => latest!.zoom("in"));
      await flush();
      expect(viewport.scrollTop).toBeCloseTo(345, 4);

      // 可用高度 = 364 - 64 = 300;fit 应把 600 高内容缩放到 0.5(而非 364/600 ≈ 0.607)。
      await act(async () => latest!.fit());
      await flush();
      expect(latest!.scale).toBeCloseTo(0.5, 4);

      // 目标底缘 290 在裸视口 364 之内,但落入 64px 底部留白区(安全底缘 = 300 - 24 = 276),须向下滚动 14px。
      latest!.reveal(target);
      expect(viewport.scrollTop).toBe(14);
    } finally {
      styleSpy.mockRestore();
      restore();
    }
  });
});

describe("CanvasZoomViewport 单队列落定边界", () => {
  it("同批相反缩放回到原比例后仍落定队列,后续 reveal 不被永久阻塞", async () => {
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-content") return rectOf(0, 0, 1200, 900);
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, 400, 300);
        if (el.getAttribute("data-test-id") === "canvas-node") return rectOf(100, 500, 120, 60);
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: 400, height: 300 }),
    );
    try {
      let latest: CanvasZoom | null = null;
      const view = await mount(<Harness onReady={(zoom) => (latest = zoom)} />);
      await flush();
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      const target = q(view.host, '[data-test-id="canvas-node"]');
      expect(viewport.scrollLeft).toBe(400);

      // 同一 React 批里先放大再缩小回到 100%,随后显露屏外目标须立即生效。
      await act(async () => {
        latest!.zoom("in");
        latest!.zoom("out");
      });
      await flush();
      expect(latest!.scale).toBe(1);

      latest!.reveal(target);
      expect(viewport.scrollTop).toBe(284);
    } finally {
      restore();
    }
  });

  it("首帧 layout effect 或隐藏期调用 fit() 不丢失,尺寸就绪后缩放到适配比例并居中", async () => {
    const ro = installResizeStub();
    let vpWidth = 400;
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-content") return rectOf(0, 0, 1200, 900);
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, vpWidth, 300);
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: vpWidth, height: 300 }),
    );

    function FitOnMount({ onReady }: { onReady: (zoom: CanvasZoom) => void }) {
      const zoom = useCanvasZoom();
      const calledRef = useRef(false);
      onReady(zoom);
      useLayoutEffect(() => {
        if (calledRef.current) return;
        calledRef.current = true;
        zoom.fit();
      }, [zoom]);
      return (
        <CanvasZoomViewport zoom={zoom} testId="zoom-vp">
          <div>节点</div>
        </CanvasZoomViewport>
      );
    }

    try {
      let latest: CanvasZoom | null = null;
      const view = await mount(<FitOnMount onReady={(zoom) => (latest = zoom)} />);
      await flush(2);
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      expect(latest!.scale).toBeCloseTo(1 / 3, 4);
      expect(viewport.scrollLeft).toBe(0);
      expect(viewport.scrollTop).toBe(0);
      await view.unmount();

      // 隐藏面板(宽 0)中先 fit(),显露后同样生效。
      vpWidth = 0;
      const hidden = await mount(<Harness onReady={(zoom) => (latest = zoom)} />);
      await flush();
      const hiddenVp = q(hidden.host, '[data-part="canvas-zoom-viewport"]');
      await act(async () => latest!.fit());
      expect(latest!.scale).toBe(1);

      vpWidth = 400;
      await ro.notify(hiddenVp, 400, 300);
      expect(latest!.scale).toBeCloseTo(1 / 3, 4);
      expect(hiddenVp.scrollLeft).toBe(0);
    } finally {
      ro.restore();
      restore();
    }
  });
});

describe("CanvasZoomViewport 函数目标延迟显露", () => {
  it("隐藏面板中以函数形式排队的 reveal 在显露时解析最新 DOM 元素,返回 null 时不滚动", async () => {
    const ro = installResizeStub();
    let vpWidth = 0;
    const restore = stubViewportBoxes(
      (el) => {
        const part = el.getAttribute("data-part");
        if (part === "canvas-zoom-content") return rectOf(0, 0, 1200, 900);
        if (part === "canvas-zoom-viewport") return rectOf(0, 0, vpWidth, 300);
        if (el.getAttribute("data-test-id") === "moved-node") return rectOf(100, 520, 120, 60);
        return rectOf(0, 0, 0, 0);
      },
      () => ({ width: vpWidth, height: 300 }),
    );
    try {
      let latest: CanvasZoom | null = null;
      const view = await mount(<Harness options={{ initialFitWidthMin: 0.67 }} onReady={(zoom) => (latest = zoom)} />);
      await flush();
      const viewport = q(view.host, '[data-part="canvas-zoom-viewport"]');
      const content = q(view.host, '[data-part="canvas-zoom-content"]');

      // 隐藏期间挂起函数目标,随后原节点卸载并替换为新 DOM 节点;面板显露时先按 0.67 适配并居中(202),再定位新节点(bottom 580 → 304)。
      let current: Element | null = q(view.host, '[data-test-id="canvas-node"]');
      await act(async () => latest!.reveal(() => current));
      const replacement = document.createElement("div");
      replacement.setAttribute("data-test-id", "moved-node");
      content.appendChild(replacement);
      current.remove();
      current = replacement;

      vpWidth = 400;
      await ro.notify(viewport, 400, 300);
      expect(latest!.scale).toBeCloseTo(0.67, 4);
      expect(viewport.scrollLeft).toBeCloseTo(202, 4);
      expect(viewport.scrollTop).toBe(304);

      // 再次隐藏后挂起返回 null 的函数(如清空选中),恢复可见后保持原地不滚动。
      vpWidth = 0;
      await ro.notify(viewport, 0, 300);
      await act(async () => latest!.reveal(() => null));
      vpWidth = 400;
      await ro.notify(viewport, 400, 300);
      expect(viewport.scrollTop).toBe(304);
    } finally {
      ro.restore();
      restore();
    }
  });
});
