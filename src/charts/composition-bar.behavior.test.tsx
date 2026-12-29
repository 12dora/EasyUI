// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";

import { CHART_TOKENS } from "../chart-theme";
import { MotionPolicy } from "../motion-policy";
import { CompositionBar, type CompositionSegment } from "./composition-bar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SEGMENTS: CompositionSegment[] = [
  { key: "a", value: 30, color: "rgb(var(--amber))", label: "A" },
  { key: "b", value: 0, color: "rgb(var(--bond))", label: "B" },
  { key: "c", value: -10, color: "rgb(var(--signal))", label: "C" },
];

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
  vi.restoreAllMocks();
});

const widths = (v: MountedView) => [...v.host.querySelectorAll<HTMLElement>('[data-part="segment"]')].map((s) => s.style.width);

describe("CompositionBar motion", () => {
  it("server-renders the final widths (no growth from zero)", () => {
    installReducedMotion(false);
    const html = renderToString(<CompositionBar segments={SEGMENTS} motion="subtle" />);
    expect(html).toContain("width:75%");
    expect(html).toContain("width:25%");
    expect(html).not.toContain("width:0%");
  });

  it("paints final widths on the first client frame and transitions later refreshes under a MotionPolicy level", async () => {
    installReducedMotion(false);
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    view = await mount(
      <MotionPolicy level="subtle">
        <CompositionBar segments={SEGMENTS} />
      </MotionPolicy>,
    );
    expect(widths(view)).toEqual(["75%", "25%"]);
    const seg = view.host.querySelector<HTMLElement>('[data-part="segment"]');
    expect(seg?.style.transition).toContain("width");
    expect(seg?.getAttribute("style")).toContain("--easy-motion-duration");
    raf.mockRestore();
    await view.rerender(
      <MotionPolicy level="subtle">
        <CompositionBar segments={[SEGMENTS[0]!, { ...SEGMENTS[2]!, value: -30 }]} />
      </MotionPolicy>,
    );
    expect(widths(view)).toEqual(["50%", "50%"]);
  });
});

describe("CompositionBar", () => {
  it("omits zero segments from the track and hands the full list to the legend slot", async () => {
    const legend = vi.fn((all: readonly CompositionSegment[]) => all.map((s) => s.key).join("|"));
    view = await mount(<CompositionBar segments={SEGMENTS} legend={legend} motion="none" testId="cb" />);
    const keys = [...view.host.querySelectorAll<HTMLElement>('[data-part="segment"]')].map((s) => s.dataset.key);
    expect(keys).toEqual(["a", "c"]);
    expect(legend).toHaveBeenCalledWith(SEGMENTS);
    expect(view.host.querySelector('[data-part="legend"]')?.textContent).toBe("a|b|c");
    const root = view.host.querySelector('[data-test-id="cb"]');
    expect(root?.getAttribute("data-part")).toBe("composition-bar");
    expect(view.host.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("A 75%, C 25%");
  });

  it("renders at target width immediately under reduced motion", async () => {
    installReducedMotion(true);
    view = await mount(<CompositionBar segments={SEGMENTS} />);
    expect(widths(view)).toEqual(["75%", "25%"]);
    expect(view.host.querySelector<HTMLElement>('[data-part="segment"]')?.style.transition).toBe("");
  });

  it("renders at target width immediately under MotionPolicy none", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <CompositionBar segments={SEGMENTS} size="xs" />
      </MotionPolicy>,
    );
    expect(widths(view)).toEqual(["75%", "25%"]);
    expect(view.host.querySelector('[data-part="track"]')?.className).toContain("h-1.5");
  });

  it("names the empty track via the label catalog when every value is zero", async () => {
    view = await mount(<CompositionBar segments={[{ key: "x", value: 0, color: "red" }]} motion="none" locale="en" />);
    expect(widths(view)).toEqual([]);
    expect(view.host.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("No data");
  });

  it("keeps a custom legend when every value is zero", async () => {
    view = await mount(<CompositionBar segments={[{ key: "x", value: 0 }]} legend={(all) => all.map((s) => `${s.key}:${s.value}`).join("|")} motion="none" />);
    expect(view.host.querySelector('[data-part="legend"]')?.textContent).toBe("x:0");
  });

  it("marks the all-zero state and keeps the neutral track at the chosen size", async () => {
    view = await mount(<CompositionBar segments={[{ key: "x", value: 0 }]} size="sm" motion="none" testId="cb" />);
    expect(view.host.querySelector('[data-test-id="cb"]')?.getAttribute("data-empty")).toBe("true");
    const track = view.host.querySelector('[data-test-id="cb-track"]');
    expect(track?.className).toContain("bg-ink/[0.06]");
    expect(track?.className).toContain("h-2");
  });

  it("defaults segment colours to CHART_TOKENS.series and renders the default legend on demand", async () => {
    view = await mount(
      <CompositionBar segments={[{ key: "a", value: 1200 }, { key: "b", value: 1, label: "B" }]} legend motion="none" locale="en" testId="cb" />,
    );
    const seg = view.host.querySelectorAll<HTMLElement>('[data-part="segment"]');
    expect(seg[0]?.style.backgroundColor).toBe(CHART_TOKENS.series[0]);
    expect(seg[1]?.style.backgroundColor).toBe(CHART_TOKENS.series[1]);
    expect(view.host.querySelector('[data-test-id="cb-legend"]')).not.toBeNull();
    const values = [...view.host.querySelectorAll('[data-part="legend-value"]')].map((n) => n.textContent);
    expect(values).toEqual(["1,200", "1"]);
  });
});
