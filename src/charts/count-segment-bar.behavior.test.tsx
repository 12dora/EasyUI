// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";

import { CHART_TOKENS } from "../chart-theme";
import { MotionPolicy } from "../motion-policy";
import { CountSegmentBar, type CountSegment } from "./count-segment-bar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SEGMENTS: CountSegment[] = [
  { key: "queued", value: 3, color: "rgb(var(--bond))", label: "排队" },
  { key: "running", value: 0, color: "rgb(var(--amber))", label: "运行中" },
  { key: "done", value: 1200, color: "rgb(var(--evergreen))", label: "完成" },
];

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
  vi.restoreAllMocks();
});

const segs = (v: MountedView) => [...v.host.querySelectorAll<HTMLElement>('[data-part="segment"]')];

describe("CountSegmentBar", () => {
  it("omits zero counts and sizes segments by flex-grow in array order", async () => {
    view = await mount(<CountSegmentBar segments={SEGMENTS} motion="none" testId="cs" />);
    expect(segs(view).map((s) => s.dataset.key)).toEqual(["queued", "done"]);
    expect(segs(view).map((s) => s.style.flexGrow)).toEqual(["3", "1200"]);
    expect(segs(view)[1]?.getAttribute("title")).toBe("完成 · 1,200");
    const track = view.host.querySelector('[data-test-id="cs-track"]');
    expect(track?.className).toContain("gap-0.5");
    expect(track?.className).toContain("h-2");
    expect(view.host.querySelector('[data-test-id="cs"]')?.getAttribute("data-part")).toBe("count-segment-bar");
  });

  it("shows legend values for visible segments", async () => {
    view = await mount(<CountSegmentBar segments={SEGMENTS} motion="none" />);
    const counts = [...view.host.querySelectorAll('[data-part="legend-value"]')].map((n) => n.textContent);
    expect(counts).toEqual(["3", "1,200"]);
    expect(view.host.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("排队 3, 完成 1,200");
  });

  it("hides or replaces the legend, drops the gap and takes the shared size scale", async () => {
    view = await mount(<CountSegmentBar segments={SEGMENTS} legend={false} gap={false} size="md" motion="none" />);
    expect(view.host.querySelector('[data-part="legend"]')).toBeNull();
    const track = view.host.querySelector('[data-part="track"]');
    expect(track?.className).not.toContain("gap-0.5");
    expect(track?.className).toContain("h-3");
    await view.unmount();
    view = await mount(<CountSegmentBar segments={SEGMENTS} legend={(all) => all.length} motion="none" />);
    expect(view.host.querySelector('[data-part="legend"]')?.textContent).toBe("3");
  });

  it("renders a neutral track and the catalog empty copy when every count is zero", async () => {
    const zeros = SEGMENTS.map((s) => ({ ...s, value: 0 }));
    view = await mount(<CountSegmentBar segments={zeros} locale="en" labels={{ empty: "Idle" }} testId="cs" />);
    expect(segs(view)).toHaveLength(0);
    expect(view.host.querySelector('[data-test-id="cs"]')?.getAttribute("data-empty")).toBe("true");
    expect(view.host.querySelector('[data-test-id="cs-track"]')?.className).toContain("bg-ink/[0.06]");
    expect(view.host.querySelector('[data-part="empty"]')?.textContent).toBe("Idle");
    expect(view.host.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("Idle");
  });

  it("defaults colours to CHART_TOKENS.series by array position", async () => {
    view = await mount(<CountSegmentBar segments={[{ key: "a", value: 0 }, { key: "b", value: 2 }]} motion="none" />);
    expect(segs(view)[0]?.style.backgroundColor).toBe(CHART_TOKENS.series[1]);
    expect(segs(view)[0]?.getAttribute("title")).toBe("b · 2");
  });

  it("server-renders the final proportions (no growth from zero)", () => {
    installReducedMotion(false);
    const html = renderToString(<CountSegmentBar segments={SEGMENTS} motion="subtle" />);
    expect(html).toContain("flex-grow:3");
    expect(html).toContain("flex-grow:1200");
    expect(html).not.toContain("flex-grow:0");
  });

  it("paints final proportions on the first client frame and transitions only later changes", async () => {
    installReducedMotion(false);
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    view = await mount(<CountSegmentBar segments={SEGMENTS} motion="subtle" />);
    expect(segs(view).map((s) => s.style.flexGrow)).toEqual(["3", "1200"]);
    expect(segs(view)[0]?.style.transition).toContain("flex-grow");
    raf.mockRestore();
    await view.rerender(<CountSegmentBar segments={SEGMENTS.map((s) => ({ ...s, value: s.value + 1 }))} motion="subtle" />);
    expect(segs(view).map((s) => s.style.flexGrow)).toEqual(["4", "1", "1201"]);
  });

  it("drops the transition under motion none and MotionPolicy none", async () => {
    view = await mount(<CountSegmentBar segments={SEGMENTS} motion="none" />);
    expect(segs(view)[0]?.style.transition).toBe("");
    await view.unmount();
    view = await mount(
      <MotionPolicy level="none">
        <CountSegmentBar segments={SEGMENTS} />
      </MotionPolicy>,
    );
    expect(segs(view)[0]?.style.transition).toBe("");
  });

  it("keeps a custom legend node or function when every count is zero", async () => {
    const zeros = SEGMENTS.map((s) => ({ ...s, value: 0 }));
    const legend = vi.fn((all: readonly CountSegment[]) => all.map((s) => `${s.key}:${s.value}`).join("|"));
    view = await mount(<CountSegmentBar segments={zeros} legend={legend} motion="none" />);
    expect(view.host.querySelector('[data-part="legend"]')?.textContent).toBe("queued:0|running:0|done:0");
    expect(view.host.querySelector('[data-part="empty"]')).toBeNull();
    await view.unmount();
    view = await mount(<CountSegmentBar segments={zeros} legend={<a href="#jobs">任务</a>} motion="none" />);
    expect(view.host.querySelector('[data-part="legend"] a')?.textContent).toBe("任务");
    expect(view.host.querySelector('[data-part="empty"]')).toBeNull();
    await view.unmount();
    view = await mount(<CountSegmentBar segments={zeros} legend={false} motion="none" />);
    expect(view.host.querySelector('[data-part="legend"]')).toBeNull();
  });
});
