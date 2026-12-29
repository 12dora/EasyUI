// @vitest-environment happy-dom
/**
 * useStickyStuck(公开子路径 `@easy-enterprise/ui/primitives/use-sticky-stuck`)。
 *
 * 用户风险:宿主自己的吸顶条(筛选栏、表单分节标题)要「贴住才出阴影」,以前只能抄一份判定逻辑;
 * 公开后宿主直接用,判定错了(静止时就带阴影 / 贴住不出阴影 / 关掉后阴影残留)全站一起错。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FakeObserver, installObserver, restoreObserver } from "./sticky-test-utils";
import { DESKTOP_MEDIA_QUERY } from "./use-media-query";
import { useStickyStuck } from "./use-sticky-stuck";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

function Bar({ enabled }: { enabled: boolean }) {
  const { ref, stuck, settled } = useStickyStuck<HTMLDivElement>(enabled);
  return (
    <div ref={ref} data-test-id="bar" data-stuck={String(stuck)} data-settled={String(settled)}>
      筛选
    </div>
  );
}

function bar(): HTMLElement {
  return view?.host.querySelector("[data-test-id='bar']") as HTMLElement;
}

type MediaListener = () => void;

/** 可触发 change 的 matchMedia 替身。 */
function installMatchMedia(): { fire: () => void; queries: string[] } {
  const listeners: MediaListener[] = [];
  const queries: string[] = [];
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => {
      queries.push(query);
      return {
        matches: false,
        media: query,
        addEventListener: (_type: string, listener: MediaListener) => listeners.push(listener),
        removeEventListener: (_type: string, listener: MediaListener) => listeners.splice(listeners.indexOf(listener), 1),
      };
    },
  });
  return { fire: () => listeners.slice().forEach((listener) => listener()), queries };
}

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

afterEach(async () => {
  await view?.unmount();
  view = null;
  restoreObserver();
  FakeObserver.instances = [];
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});

describe("useStickyStuck", () => {
  it("没有 IntersectionObserver 的环境一直是未贴住", async () => {
    installObserver(undefined);
    view = await mount(<Bar enabled />);
    expect(bar().getAttribute("data-stuck")).toBe("false");
  });

  it("观察元素自己(threshold 1);比例 < 1 贴住,回到 1 松开;卸载断开", async () => {
    installObserver(FakeObserver);
    view = await mount(<Bar enabled />);
    const observer = FakeObserver.instances[0];
    expect(observer?.targets).toEqual([bar()]);
    expect(observer?.options?.threshold).toEqual([1]);

    await act(async () => observer?.fire(0.95));
    expect(bar().getAttribute("data-stuck")).toBe("true");
    await act(async () => observer?.fire(1));
    expect(bar().getAttribute("data-stuck")).toBe("false");

    await view.unmount();
    view = null;
    expect(observer?.disconnected).toBe(true);
  });

  it("settled:第一次观测提交并过一帧之后才为 true(挂载时已贴住也先不带过渡);没启用时恒为 false", async () => {
    installObserver(FakeObserver);
    const frames: FrameRequestCallback[] = [];
    const originalRaf = window.requestAnimationFrame;
    window.requestAnimationFrame = (callback: FrameRequestCallback) => frames.push(callback);
    try {
      view = await mount(<Bar enabled />);
      expect(bar().getAttribute("data-settled")).toBe("false");
      await act(async () => FakeObserver.instances[0]?.fire(0.5));
      // 已经贴住,但过渡还没打开:阴影直接出现,不淡入。
      expect(bar().getAttribute("data-stuck")).toBe("true");
      expect(bar().getAttribute("data-settled")).toBe("false");
      await act(async () => frames.splice(0).forEach((callback) => callback(0)));
      expect(bar().getAttribute("data-settled")).toBe("true");

      await view.rerender(<Bar enabled={false} />);
      expect(bar().getAttribute("data-settled")).toBe("false");

      // 关掉再打开是一次新的首次观测:不带旧的 settled(否则挂载即贴住时阴影会淡入)。
      await view.rerender(<Bar enabled />);
      expect(bar().getAttribute("data-settled")).toBe("false");
      await act(async () => FakeObserver.instances[FakeObserver.instances.length - 1]?.fire(0.5));
      expect(bar().getAttribute("data-stuck")).toBe("true");
      expect(bar().getAttribute("data-settled")).toBe("false");
      await act(async () => frames.splice(0).forEach((callback) => callback(0)));
      expect(bar().getAttribute("data-settled")).toBe("true");
    } finally {
      window.requestAnimationFrame = originalRaf;
    }
  });

  it("enabled=false 时不观察;贴住后关掉立即回到未贴住并断开观察", async () => {
    installObserver(FakeObserver);
    view = await mount(<Bar enabled={false} />);
    expect(FakeObserver.instances).toHaveLength(0);

    await view.rerender(<Bar enabled />);
    const observer = FakeObserver.instances[0];
    await act(async () => observer?.fire(0.5));
    expect(bar().getAttribute("data-stuck")).toBe("true");

    await view.rerender(<Bar enabled={false} />);
    expect(bar().getAttribute("data-stuck")).toBe("false");
    expect(observer?.disconnected).toBe(true);
  });

  it("跨 md 断点(滚动区内边距换数)时重新观察一次", async () => {
    installObserver(FakeObserver);
    const media = installMatchMedia();
    view = await mount(<Bar enabled />);
    expect(media.queries).toContain(DESKTOP_MEDIA_QUERY);
    const first = FakeObserver.instances[0];

    await act(async () => media.fire());
    expect(first?.disconnected).toBe(true);
    expect(FakeObserver.instances).toHaveLength(2);
    expect(FakeObserver.instances[1]?.targets).toEqual([bar()]);
  });

  it("滚动根与全库同一判定:只写了 overflow-x-hidden 的祖先不算,观察 root 落到外壳 <main>", async () => {
    installObserver(FakeObserver);
    view = await mount(
      <main style={{ overflowY: "auto" }}>
        <div style={{ overflowX: "hidden", overflowY: "auto" }}>
          <Bar enabled />
        </div>
      </main>,
    );
    expect(FakeObserver.instances[0]?.options?.root).toBe(view.host.querySelector("main"));
  });
});
