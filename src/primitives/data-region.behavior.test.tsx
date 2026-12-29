// @vitest-environment happy-dom
import { act, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { DataRegion, resolveDataRegionPhase, type DataRegionProps, type DataRegionState } from "./data-region";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

const LOADING: DataRegionState = { loading: true };
const READY: DataRegionState = { loading: false };
const REFRESHING: DataRegionState = { loading: false, refreshing: true };
const STALE: DataRegionState = { loading: false, refreshing: true, stale: true };
const ERROR: DataRegionState = { loading: false, error: true };

function StatefulChild() {
  const [value, setValue] = useState("");
  return <input data-test-id="child-input" value={value} onChange={(event) => setValue(event.target.value)} />;
}

type Overrides = Partial<Omit<DataRegionProps, "state" | "children">>;

function region(state: DataRegionState, overrides: Overrides = {}) {
  return (
    <DataRegion
      state={state}
      testId="region"
      emptyView={<p data-test-id="empty">暂无数据</p>}
      errorView={<p data-test-id="error">加载失败</p>}
      {...overrides}
    >
      <StatefulChild />
    </DataRegion>
  );
}

const root = () => byTestId(view!.host, "region");
const content = () => root().querySelector<HTMLElement>("[data-part='data-region-content']");
const frame = () => root().querySelector<HTMLElement>("[data-part='keep-previous-frame']");
async function endEntryAnimation() {
  await act(async () => {
    content()?.dispatchEvent(new Event("animationend", { bubbles: true }));
  });
}
const has = (testId: string) => view!.host.querySelector(`[data-test-id='${testId}']`) !== null;

describe("resolveDataRegionPhase", () => {
  it("maps state flags to phases", () => {
    expect(resolveDataRegionPhase({ state: LOADING, empty: false, hasShownContent: false })).toBe("loading");
    expect(resolveDataRegionPhase({ state: LOADING, empty: false, hasShownContent: true })).toBe("ready");
    expect(resolveDataRegionPhase({ state: READY, empty: true, hasShownContent: false })).toBe("empty");
    expect(resolveDataRegionPhase({ state: ERROR, empty: false, hasShownContent: false })).toBe("error");
    expect(resolveDataRegionPhase({ state: ERROR, empty: false, hasShownContent: true })).toBe("error");
    expect(resolveDataRegionPhase({ state: REFRESHING, empty: false, hasShownContent: true })).toBe("ready");
  });
});

describe("DataRegion: loading, entry and identity", () => {
  it("shows the default compact skeleton on first load (after the 200ms delay) and marks busy", async () => {
    view = await mount(region(LOADING));
    expect(root().getAttribute("data-part")).toBe("data-region");
    expect(root().getAttribute("data-state")).toBe("loading");
    expect(root().getAttribute("aria-busy")).toBe("true");
    // 快速返回不闪骨架:延迟内什么都不画。
    expect(root().querySelector("[data-part='data-region-skeleton']")).toBeNull();
    await settle(250);
    expect(root().querySelectorAll("[data-part='data-region-skeleton'] [data-skeleton-row]")).toHaveLength(4);
    expect(root().querySelectorAll("[data-skeleton-row] [data-part='skeleton']")).toHaveLength(12);
    expect(content()).toBeNull();
    expect(has("empty") || has("error")).toBe(false);
  });

  it("renders a custom skeleton and minHeight", async () => {
    view = await mount(region(LOADING, { skeleton: <div data-test-id="custom-skeleton" />, minHeight: 240, skeletonDelayMs: 0 }));
    expect(has("custom-skeleton")).toBe(true);
    expect(root().querySelector("[data-part='data-region-skeleton']")).toBeNull();
    expect(root().style.minHeight).toBe("240px");
  });

  it("fades content in once and never replays on refresh", async () => {
    view = await mount(region(LOADING));
    await view.rerender(region(READY));
    expect(root().getAttribute("data-state")).toBe("ready");
    expect(root().hasAttribute("aria-busy")).toBe(false);
    expect(content()?.className).toContain("easy-motion-enter");
    await endEntryAnimation();
    expect(content()?.className ?? "").not.toContain("easy-motion-enter");
    await view.rerender(region(REFRESHING));
    await view.rerender(region(READY));
    expect(content()?.className ?? "").not.toContain("easy-motion-enter");
  });

  it("resetKeys replays skeleton and entrance once without remounting the root", async () => {
    view = await mount(region(LOADING, { resetKeys: [0], skeletonDelayMs: 0 }));
    await view.rerender(region(READY, { resetKeys: [0], skeletonDelayMs: 0 }));
    const rootBefore = root();
    await endEntryAnimation();
    await view.rerender(region(LOADING, { resetKeys: [0], skeletonDelayMs: 0 }));
    expect(root().querySelector("[data-part='data-region-skeleton']")).toBeNull();
    await view.rerender(region(LOADING, { resetKeys: [1], skeletonDelayMs: 0 }));
    await settle();
    expect(root()).toBe(rootBefore);
    expect(root().getAttribute("data-state")).toBe("loading");
    expect(root().querySelector("[data-part='data-region-skeleton']")).not.toBeNull();
    expect(content()).toBeNull();
    await view.rerender(region(READY, { resetKeys: [1], skeletonDelayMs: 0 }));
    expect(root()).toBe(rootBefore);
    expect(content()?.className).toContain("easy-motion-enter");
    await endEntryAnimation();
    await view.rerender(region(REFRESHING, { resetKeys: [1], skeletonDelayMs: 0 }));
    await view.rerender(region(READY, { resetKeys: [1], skeletonDelayMs: 0 }));
    expect(content()?.className ?? "").not.toContain("easy-motion-enter");
  });

  it("keeps the same child nodes and child state across refresh, stale and ready", async () => {
    view = await mount(region(READY));
    const contentBefore = content();
    const inputBefore = byTestId(view.host, "child-input") as HTMLInputElement;
    await fill(inputBefore, "草稿");
    for (const next of [REFRESHING, STALE, READY, LOADING, READY]) {
      await view.rerender(region(next));
      expect(content()).toBe(contentBefore);
      expect(byTestId(view.host, "child-input")).toBe(inputBefore);
      expect(root().querySelector("[data-part='data-region-skeleton']")).toBeNull();
    }
    expect(inputBefore.value).toBe("草稿");
  });

  it("keeps content mounted but hidden when a refetch returns empty", async () => {
    view = await mount(region(READY));
    await endEntryAnimation();
    const contentBefore = content();
    const inputBefore = byTestId(view.host, "child-input") as HTMLInputElement;
    await fill(inputBefore, "草稿");
    await view.rerender(region(READY, { empty: true }));
    expect(root().getAttribute("data-state")).toBe("empty");
    expect(has("empty")).toBe(true);
    expect(content()).toBe(contentBefore);
    expect(content()?.hidden).toBe(true);
    await view.rerender(region(READY));
    expect(has("empty")).toBe(false);
    expect(content()).toBe(contentBefore);
    expect(content()?.hidden).toBe(false);
    expect(byTestId(view.host, "child-input")).toBe(inputBefore);
    expect(inputBefore.value).toBe("草稿");
    expect(content()?.className ?? "").not.toContain("easy-motion-enter");
  });

  it("clears the entry class by fallback timer when animationend never fires", async () => {
    view = await mount(region(READY));
    expect(content()?.className).toContain("easy-motion-enter");
    await settle(500);
    expect(content()?.className ?? "").not.toContain("easy-motion-enter");
  });

});

describe("DataRegion: refresh dimming and motion timing", () => {
  it("dims in place while refreshing or stale", async () => {
    view = await mount(region(READY));
    expect(frame()?.hasAttribute("data-stale")).toBe(false);
    await view.rerender(region(REFRESHING));
    expect(root().getAttribute("aria-busy")).toBe("true");
    expect(frame()?.getAttribute("data-stale")).toBe("true");
    await view.rerender(region(STALE));
    expect(frame()?.getAttribute("data-stale")).toBe("true");
    await view.rerender(region(READY));
    expect(frame()?.hasAttribute("data-stale")).toBe(false);
    expect(root().hasAttribute("aria-busy")).toBe(false);
  });

  it("lets the inner frame own the settle crossfade (state timing) and the dim depth", async () => {
    view = await mount(region(READY, { dim: "strong", motion: { duration: 0.25 } }));
    await endEntryAnimation();
    expect(content()?.className ?? "").not.toContain("transition");
    expect(content()?.style.getPropertyValue("--easy-motion-duration")).toBe("");
    expect(frame()?.className).toContain("transition-opacity");
    expect(frame()?.style.transitionDuration).toBe("0.25s");
    await view.rerender(region(REFRESHING, { dim: "strong", motion: { duration: 0.25 } }));
    expect(frame()?.className).toContain("opacity-50");
  });

  it("skeletonDelayMs applies to a custom skeleton too", async () => {
    view = await mount(region(LOADING, { skeleton: <div data-test-id="custom-skeleton" />, skeletonDelayMs: 60 }));
    expect(has("custom-skeleton")).toBe(false);
    await settle(100);
    expect(has("custom-skeleton")).toBe(true);
  });

  it("puts the enter motion vars on the element carrying easy-motion-enter", async () => {
    view = await mount(region(READY));
    expect(content()?.className).toContain("easy-motion-enter");
    expect(content()?.style.getPropertyValue("--easy-motion-duration")).not.toBe("");
  });

});

describe("DataRegion: error, empty and motion opt-out", () => {
  it("keeps content and shows errorView above it when an error follows content", async () => {
    view = await mount(region(READY));
    const inputBefore = byTestId(view.host, "child-input");
    await view.rerender(region(ERROR));
    expect(root().getAttribute("data-state")).toBe("error");
    expect(byTestId(view.host, "child-input")).toBe(inputBefore);
    const error = byTestId(view.host, "error");
    expect(error.compareDocumentPosition(inputBefore) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows only errorView when the first load fails", async () => {
    view = await mount(region(LOADING));
    await view.rerender(region(ERROR));
    expect(root().getAttribute("data-state")).toBe("error");
    expect(has("error")).toBe(true);
    expect(content()).toBeNull();
    expect(has("empty")).toBe(false);
  });

  it("renders nothing extra for error without an errorView", async () => {
    view = await mount(region(ERROR, { errorView: undefined }));
    expect(root().childElementCount).toBe(0);
  });

  it("shows emptyView when loaded and empty", async () => {
    view = await mount(region(READY, { empty: true }));
    expect(root().getAttribute("data-state")).toBe("empty");
    expect(has("empty")).toBe(true);
    expect(content()).toBeNull();
  });

  it("drops animation classes and transitions with motion none", async () => {
    view = await mount(region(READY, { motion: "none" }));
    expect(content()?.className ?? "").not.toContain("easy-motion-enter");
    expect(frame()?.className ?? "").not.toContain("transition-opacity");
  });

  it("drops animation classes under MotionPolicy level none", async () => {
    view = await mount(<MotionPolicy level="none">{region(READY)}</MotionPolicy>);
    expect(content()?.className ?? "").not.toContain("easy-motion-enter");
  });

  it("drops animation classes under prefers-reduced-motion", async () => {
    installReducedMotion(true);
    view = await mount(region(READY));
    await settle();
    expect(content()?.className ?? "").not.toContain("easy-motion-enter");
    expect(frame()?.className ?? "").not.toContain("transition-opacity");
  });

  it("handles long content without changing structure", async () => {
    const long = "长文本".repeat(200);
    view = await mount(
      <DataRegion state={READY} testId="region">
        <p data-test-id="long">{long}</p>
      </DataRegion>,
    );
    expect(byTestId(view.host, "long").textContent).toBe(long);
    expect(root().getAttribute("data-state")).toBe("ready");
  });
});
