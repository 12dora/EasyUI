// @vitest-environment happy-dom
/**
 * 用户风险:越低越好的指标(重大错误率)被当成越高越好、颜色成了唯一信号、最优 / 当前选用靠徽标表达、
 * 样本量与日期只有悬停能看到、空值留白。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { MetricValue } from "./metric-value";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const part = (name: string) => view?.host.querySelector<HTMLElement>(`[data-part="${name}"]`) ?? null;
const liveTooltip = () => document.querySelector('[role="tooltip"]:not([data-popover-exit])');

describe("MetricValue", () => {
  it("formats a ratio as percent with tabular digits, right-aligned by default", async () => {
    view = await mount(<MetricValue value={0.9157} testId="m" />);
    expect(part("metric-number")?.textContent).toBe("91.6%");
    const root = part("metric-value");
    expect(root?.className).toContain("tabular-nums");
    expect(root?.className).toContain("items-end");
    expect(root?.dataset.sense).toBe("higher");
    expect(root?.getAttribute("data-test-id")).toBe("m");
  });

  it("align start, decimals and number format with a unit", async () => {
    view = await mount(<MetricValue value={12.345} format="number" decimals={1} unit="秒" align="start" />);
    expect(part("metric-number")?.textContent).toBe("12.3");
    expect(part("metric-unit")?.textContent).toBe("秒");
    expect(part("metric-value")?.className).toContain("items-start");
  });

  it("renders the fallback for null / NaN and keeps zero", async () => {
    view = await mount(<MetricValue value={null} />);
    expect(part("metric-empty")?.textContent).toBe("—");
    await view.rerender(<MetricValue value="abc" fallback="未评测" />);
    expect(part("metric-empty")?.textContent).toBe("未评测");
    await view.rerender(<MetricValue value={0} />);
    expect(part("metric-number")?.textContent).toBe("0.0%");
  });

  it("sense is only announced when passed explicitly (lower → 越低越好)", async () => {
    view = await mount(<MetricValue value={0.2} />);
    expect(part("metric-sr")).toBeNull();
    await view.rerender(<MetricValue value={0.2} sense="lower" />);
    expect(part("metric-sr")?.textContent).toBe("，越低越好");
    expect(part("metric-sr")?.className).toContain("sr-only");
    expect(part("metric-value")?.dataset.sense).toBe("lower");
  });

  it("bar is a decorative xs ProgressBar; tone follows sense and thresholds", async () => {
    view = await mount(<MetricValue value={0.04} sense="lower" bar thresholds={{ good: 0.05, bad: 0.2 }} />);
    expect(part("metric-bar")?.getAttribute("aria-hidden")).toBe("true");
    // 轨道定长,不随数字宽度伸缩(同表各条一样长)
    expect(part("metric-bar")?.className).toContain("w-[var(--easy-metric-bar-width,4rem)]");
    expect(part("metric-bar")?.className.split(" ")).not.toContain("w-full");
    expect(part("segment")?.dataset.tone).toBe("success");
    expect(part("segment")?.style.width).toBe("4%");
    await view.rerender(<MetricValue value={0.3} sense="lower" bar thresholds={{ good: 0.05, bad: 0.2 }} />);
    expect(part("segment")?.dataset.tone).toBe("danger");
    await view.rerender(<MetricValue value={0.9} sense="higher" bar thresholds={{ good: 0.8 }} />);
    expect(part("segment")?.dataset.tone).toBe("success");
  });

  it("best: bold number, evergreen bar, check glyph, sr text; current: dot and sr text; neither is a badge", async () => {
    view = await mount(<MetricValue value={0.9} bar best current />);
    expect(part("metric-number")?.className).toContain("font-semibold");
    expect(part("segment")?.dataset.tone).toBe("success");
    expect(part("metric-best-glyph")?.querySelector('svg[data-icon="check"]')?.getAttribute("aria-hidden")).toBe("true");
    expect(part("metric-current-dot")).not.toBeNull();
    expect(part("metric-sr")?.textContent).toBe("，当前选用，最优");
    expect(part("metric-value")?.hasAttribute("data-best")).toBe(true);
    expect(part("metric-value")?.hasAttribute("data-current")).toBe(true);
    expect(view.host.querySelector('[data-part="badge"]')).toBeNull();
  });

  it("hover meta: sample + date + source in a focus-opened HoverCard, spoken once (describedby, not sr text)", async () => {
    view = await mount(<MetricValue value={0.9} sample={100} asOf="2026-11-05" source="eval-v1" />);
    expect(part("metric-caption")).toBeNull();
    expect(part("metric-sr")).toBeNull();
    const trigger = part("metric-main")!;
    await act(async () => trigger.focus());
    expect(liveTooltip()?.textContent).toBe("样本 100 · 2026-11-05 · eval-v1");
    expect(trigger.getAttribute("aria-describedby")).toBeTruthy();
  });

  it("without sample / date / source there is no hover trigger and no Tab stop", async () => {
    view = await mount(<MetricValue value={0.9} bar />);
    expect(part("metric-main")?.hasAttribute("tabindex")).toBe(false);
  });

  it("caption meta: printed under the number, no popover, not duplicated for screen readers", async () => {
    view = await mount(<MetricValue value={0.9} sample={1204} asOf="2026-11-05" meta="caption" />);
    expect(part("metric-caption")?.textContent).toBe("样本 1,204 · 2026-11-05");
    expect(part("metric-caption")?.className).toContain("text-caption");
    expect(part("metric-main")?.hasAttribute("tabindex")).toBe(false);
    expect(part("metric-sr")).toBeNull();
  });

  it("follows the app locale and labels override per key", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <MetricValue value={0.2} sense="lower" sample={10} best />
      </UiLocaleProvider>,
    );
    expect(part("metric-sr")?.textContent).toBe(", Best, Lower is better");
    await view.rerender(<MetricValue value={0.2} best labels={{ best: "Top" }} locale="en" />);
    expect(part("metric-sr")?.textContent).toBe(", Top");
  });
});
