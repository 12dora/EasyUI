// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TICK_GAP } from "./category-ticks";
import { ComboChart } from "./combo-chart";
import { AXIS_FONT, labelWidth } from "./geometry";
import { LineChart } from "./line-chart";
import type { ChartPoint } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

/** 从 2025-01-01 起的日序列(`1月2日` 式标签),共 `count` 天。 */
function daily(count: number): ChartPoint[] {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(2025, 0, 1 + index));
    return { label: `${date.getUTCMonth() + 1}月${date.getUTCDate()}日`, value: 7 + Math.sin(index / 9) };
  });
}

const monthStart = (label: string): string | null => (label.endsWith("月1日") ? label.replace(/1日$/, "") : null);

function root(testId = "chart"): HTMLElement {
  if (!view) throw new Error("no view");
  return byTestId(view.host, testId);
}

async function key(element: Element, name: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });
}

async function pointer(element: Element, clientX: number): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX, clientY: 40 }));
  });
}

const svg = () => root().querySelector("svg") as SVGSVGElement;
const circles = (scope: ParentNode = root()) => [...scope.querySelectorAll("circle")];
const tooltipText = () => root().querySelector("[data-part='chart-tooltip']")?.textContent ?? null;
const xTicks = () => [...root().querySelectorAll<SVGTextElement>("[data-axis-tick='x']")];

/** DOM 里相邻 x 轴标签(居中)互不重叠。 */
function expectTicksApart(): void {
  const ticks = xTicks().map((tick) => ({ x: Number(tick.getAttribute("x")), width: labelWidth(tick.textContent ?? "", AXIS_FONT) }));
  for (let index = 1; index < ticks.length; index += 1) {
    const a = ticks[index - 1] as { x: number; width: number };
    const b = ticks[index] as { x: number; width: number };
    expect(b.x - a.x).toBeGreaterThanOrEqual((a.width + b.width) / 2 + TICK_GAP - 1e-6);
  }
}

describe("LineChart 密集序列", () => {
  it("不画常驻圆点,悬停 / 键盘聚焦的点才出圆点;数据点组仍在", async () => {
    const data = daily(200);
    view = await mount(<LineChart data={data} testId="chart" />);
    expect(root().querySelectorAll("[data-point-label]")).toHaveLength(200);
    expect(circles()).toHaveLength(0);
    await pointer(svg(), 300);
    expect(circles()).toHaveLength(1);
    expect(circles()[0]?.closest("[data-active]")).not.toBeNull();
    await key(svg(), "Home");
    expect(circles()).toHaveLength(1);
    expect(root().querySelector("[data-active]")?.getAttribute("data-point-label")).toBe("1月1日");
  });

  it("面积 + 未完成期:虚线照画,静止时没有圆点", async () => {
    const data = daily(200);
    view = await mount(<LineChart data={data} area incompleteFrom={data[198]?.label} testId="chart" />);
    expect(root().querySelector("[data-part='chart-area']")).not.toBeNull();
    expect(root().querySelector("[data-part='chart-line-incomplete']")).not.toBeNull();
    expect(circles()).toHaveLength(0);
  });

  it("孤点(前后缺失)仍画圆点", async () => {
    const data = daily(200).map((point, index) => (index === 99 || index === 101 ? { ...point, value: null } : point));
    view = await mount(<LineChart data={data} testId="chart" />);
    expect(circles()).toHaveLength(1);
    expect(circles()[0]?.closest("[data-point-label]")?.getAttribute("data-point-label")).toBe(data[100]?.label);
  });

  it("稀疏序列照旧每点画圆点", async () => {
    view = await mount(<LineChart data={daily(6)} testId="chart" />);
    expect(circles()).toHaveLength(6);
  });

  it("x 轴自动抽样:不截断、不重叠,首尾保留", async () => {
    const data = daily(200);
    view = await mount(<LineChart data={data} testId="chart" />);
    const texts = xTicks().map((tick) => tick.textContent ?? "");
    expect(texts.length).toBeGreaterThan(2);
    expect(texts.length).toBeLessThan(40);
    expect(texts[0]).toBe("1月1日");
    expect(texts[texts.length - 1]).toBe(data[199]?.label);
    expect(texts.some((text) => text.includes("…"))).toBe(false);
    expectTicksApart();
  });

  it("首尾标签夹在图区内,不伸出画布", async () => {
    view = await mount(<LineChart data={daily(30)} testId="chart" />);
    const ticks = xTicks().map((tick) => ({ x: Number(tick.getAttribute("x")), width: labelWidth(tick.textContent ?? "", AXIS_FONT) }));
    const first = ticks[0] as { x: number; width: number };
    const last = ticks[ticks.length - 1] as { x: number; width: number };
    expect(first.x - first.width / 2).toBeGreaterThanOrEqual(0);
    expect(last.x + last.width / 2).toBeLessThanOrEqual(640 - 12 + 1e-6);
  });

  it("categoryTick:只在月初写「N月」,提示框仍给完整标签", async () => {
    view = await mount(<LineChart data={daily(181)} categoryTick={monthStart} testId="chart" />);
    expect(xTicks().map((tick) => tick.textContent)).toEqual(["1月", "2月", "3月", "4月", "5月", "6月"]);
    await key(svg(), "ArrowRight");
    expect(tooltipText()).toContain("1月1日");
  });
});

describe("ComboChart 密集分类", () => {
  it("折线不画常驻圆点,高亮分类才出圆点;x 轴抽样不重叠", async () => {
    const data = daily(120);
    view = await mount(<ComboChart data={data} seriesLabel="回款" line={{ data, label: "汇率" }} testId="chart" />);
    const dots = () => root().querySelector("[data-part='chart-line-dots']") as Element;
    expect(circles(dots())).toHaveLength(0);
    await key(svg(), "ArrowRight");
    expect(circles(dots())).toHaveLength(1);
    expectTicksApart();
  });
});
