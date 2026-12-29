// @vitest-environment happy-dom
/**
 * User risk: a sticky side column taller than the shell main area cannot be scrolled to its end;
 * useMainBand must keep the band variable in sync with the scroll root.
 */
import { act, useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { nearestScrollContainer } from "./scroll-container";
import { useMainBand, type MainBand } from "./use-main-band";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.unstubAllGlobals();
});

function Probe({ band }: { band?: MainBand }) {
  const ref = useRef<HTMLDivElement>(null);
  useMainBand(ref, "--band", band ? { band } : undefined);
  return <div ref={ref} data-test-id="probe" />;
}

/** 捕获 ResizeObserver 回调,按内容盒高度模拟一次尺寸变化。 */
function stubResizeObserver() {
  const state: { callback: ResizeObserverCallback | null; observed: Element[] } = { callback: null, observed: [] };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(cb: ResizeObserverCallback) {
        state.callback = cb;
      }
      observe(target: Element) {
        state.observed.push(target);
      }
      disconnect() {}
      unobserve() {}
    },
  );
  const resize = async (target: Element, height: number) => {
    const entry = { target, contentRect: { width: 100, height } } as unknown as ResizeObserverEntry;
    await act(async () => state.callback?.([entry], {} as ResizeObserver));
  };
  return { state, resize };
}

function probeOf(host: HTMLElement): HTMLElement {
  return host.querySelector("[data-test-id='probe']") as HTMLElement;
}

describe("useMainBand", () => {
  it("缺省 band=content:只算滚动根内容盒(sticky top 0 的起算边),随尺寸变化重写", async () => {
    const { state, resize } = stubResizeObserver();
    view = await mount(
      <main style={{ paddingTop: "24px", paddingBottom: "16px", overflowY: "auto" }}>
        <Probe />
      </main>,
    );
    const main = view.host.querySelector("main") as HTMLElement;
    expect(state.observed).toContain(main);
    await resize(main, 760);
    expect(probeOf(view.host).style.getPropertyValue("--band")).toBe("760px");
    await resize(main, 700);
    expect(probeOf(view.host).style.getPropertyValue("--band")).toBe("700px");
  });

  it("band=padding:内容盒 + 上下内边距(整个滚动口)", async () => {
    const { resize } = stubResizeObserver();
    view = await mount(
      <main style={{ paddingTop: "24px", paddingBottom: "16px", overflowY: "auto" }}>
        <Probe band="padding" />
      </main>,
    );
    await resize(view.host.querySelector("main") as HTMLElement, 760);
    expect(probeOf(view.host).style.getPropertyValue("--band")).toBe("800px");
  });

  it("uses the viewport when <main> does not scroll (document is the scroller)", async () => {
    view = await mount(
      <section style={{ height: "3000px" }}>
        <div style={{ overflowY: "visible" }}>
          <Probe />
        </div>
      </section>,
    );
    const probe = probeOf(view.host);
    expect(probe.style.getPropertyValue("--band")).toBe(`${window.innerHeight}px`);
    expect(nearestScrollContainer(probe)).toBeNull();
  });

  it("falls back to the viewport without a scroll root", async () => {
    view = await mount(<Probe />);
    const probe = probeOf(view.host);
    expect(probe.style.getPropertyValue("--band")).toBe(`${window.innerHeight}px`);
  });
});
