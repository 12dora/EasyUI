// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_STATE_MS } from "../motion";
import { UiLocaleProvider } from "../ui-locale";
import { BarChart } from "./bar-chart";
import { ColumnChart } from "./column-chart";
import { barChartHeight } from "./geometry";
import { LineChart } from "./line-chart";
import { PieChart } from "./pie-chart";
import type { ChartPoint } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const MONTHS: ChartPoint[] = [
  { label: "2024-01", value: 120 },
  { label: "2024-02", value: 80 },
  { label: "2024-03", value: null },
  { label: "2024-04", value: 150 },
];

const SHARES: ChartPoint[] = [
  { label: "华东", value: 60 },
  { label: "华南", value: 30 },
  { label: "华北", value: 10 },
];

async function pointer(element: Element, type = "pointermove", clientX = 40, clientY = 40): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY }));
  });
}

function root(testId = "chart"): HTMLElement {
  if (!view) throw new Error("no view");
  return byTestId(view.host, testId);
}

async function touch(element: Element, type: string, clientX = 40, clientY = 40): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "touch", clientX, clientY }));
  });
}

async function key(element: Element, name: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });
}

const svgOf = (el: HTMLElement) => el.querySelector("svg") as SVGSVGElement;
const tooltipText = () => root().querySelector("[data-part='chart-tooltip']")?.textContent ?? null;
const summaryText = () => root().querySelector("[data-part='chart-summary']")?.textContent ?? null;
const announceText = () => root().querySelector("[data-part='chart-announce']")?.textContent ?? null;
const stage = () => root().querySelector<HTMLElement>("[data-part='keyed-crossfade-stage']");
const frameHeight = () => root().querySelector<HTMLElement>("[data-part='chart-frame']")?.style.height ?? null;
const points = (selector = "[data-point-label]") => [...root().querySelectorAll<SVGElement>(selector)];

describe("LineChart", () => {
  it("画出折线、点、刻度,缺失值断开且不画点", async () => {
    view = await mount(<LineChart data={MONTHS} testId="chart" valueScale="integer" />);
    const svg = svgOf(root());
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toBe("折线图");
    expect(svg.getAttribute("viewBox")).toBe("0 0 640 240");
    expect(points().map((p) => p.dataset.pointValue)).toEqual(["120", "80", "", "150"]);
    expect(root().querySelectorAll("circle")).toHaveLength(3);
    expect(root().querySelector("[data-part='chart-line-path']")?.getAttribute("d")?.match(/M/g)).toHaveLength(2);
    expect(points("[data-axis-tick='x']").map((t) => t.textContent)).toEqual(["2024", "02", "03", "04"]);
    expect(points("[data-axis-tick='y']").length).toBeGreaterThan(1);
  });

  it("connectNulls 跨过缺失值连成一段", async () => {
    view = await mount(<LineChart data={MONTHS} testId="chart" connectNulls />);
    expect(root().querySelector("[data-part='chart-line-path']")?.getAttribute("d")?.match(/M/g)).toHaveLength(1);
  });

  it("读屏摘要:项数 + 最高 / 最低", async () => {
    view = await mount(<LineChart data={MONTHS} testId="chart" aria-label="回款" />);
    expect(svgOf(root()).getAttribute("aria-label")).toBe("回款");
    const id = svgOf(root()).getAttribute("aria-describedby")?.split(" ")[0];
    expect(id && document.getElementById(id)?.textContent).toBe("共 4 项，最高 2024-04 150，最低 2024-02 80");
  });

  it("悬停吸附最近点并显示提示,离开清除", async () => {
    view = await mount(<LineChart data={MONTHS} testId="chart" unitLabel="万元" formatValue={(v) => `¥${v}`} />);
    await pointer(svgOf(root()), "pointermove", 0, 10);
    expect(tooltipText()).toContain("2024-01");
    expect(tooltipText()).toContain("¥120 万元");
    expect(root().querySelector("[data-part='chart-unit']")?.textContent).toBe("万元");
    await pointer(svgOf(root()), "pointerout");
    expect(tooltipText()).toBeNull();
  });

  it("负值真实绘制:画在 0 线以下,提示框与摘要报原值", async () => {
    const data: ChartPoint[] = [
      { label: "一月", value: 50 },
      { label: "二月", value: -50 },
    ];
    view = await mount(<LineChart data={data} testId="chart" />);
    expect(summaryText()).toBe("共 2 项，最高 一月 50，最低 二月 −50，1 项为负值");
    expect(root().querySelector("[data-part='chart-zero']")).not.toBeNull();
    await key(svgOf(root()), "End");
    expect(tooltipText()).toContain("二月");
    expect(root().querySelector("[data-part='chart-tooltip-value']")?.textContent).toBe("−50");
  });

  it("触屏:按下即显示,抬起离开不收起,点图外收起;纵向滚动留给页面", async () => {
    view = await mount(<LineChart data={MONTHS} testId="chart" />);
    const svg = svgOf(root());
    expect(svg.getAttribute("class")).toContain("touch-pan-y");
    await touch(svg, "pointerdown", 0, 10);
    expect(tooltipText()).toContain("2024-01");
    await touch(svg, "pointerup", 0, 10);
    await touch(svg, "pointerout", 0, 10);
    await touch(svg, "pointercancel", 0, 10);
    expect(tooltipText()).toContain("2024-01");
    await touch(document.body, "pointerdown");
    expect(tooltipText()).toBeNull();
  });

  it("键盘:可聚焦,←/→ 逐点(跳过缺失),提示框 + 播报,Esc 收起", async () => {
    view = await mount(<LineChart data={MONTHS} testId="chart" />);
    const svg = svgOf(root());
    expect(svg.getAttribute("tabindex")).toBe("0");
    const ids = svg.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toContain("按方向键逐项查看");
    await key(svg, "ArrowRight");
    expect(tooltipText()).toContain("2024-01");
    expect(announceText()).toBe("2024-01 120");
    await key(svg, "ArrowRight");
    await key(svg, "ArrowRight");
    expect(tooltipText()).toContain("2024-04");
    expect(points("[data-active]").map((p) => p.dataset.pointLabel)).toEqual(["2024-04"]);
    await key(svg, "ArrowRight");
    expect(tooltipText()).toContain("2024-04");
    await key(svg, "Home");
    expect(tooltipText()).toContain("2024-01");
    await key(svg, "Escape");
    expect(tooltipText()).toBeNull();
    expect(announceText()).toBe("");
  });

  it("参考线", async () => {
    view = await mount(<LineChart data={MONTHS} testId="chart" references={[{ value: 100, label: "目标" }]} />);
    expect(root().querySelector("[data-part='chart-reference']")?.textContent).toBe("目标");
  });

  it("全部缺失 → 空图,摘要「暂无数据」", async () => {
    view = await mount(<LineChart data={[{ label: "a", value: null }]} testId="chart" />);
    expect(root().querySelector("[data-part='chart-empty']")).not.toBeNull();
    expect(summaryText()).toBe("暂无数据");
  });

  it("英文语境跟随 UiLocaleProvider", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <LineChart data={[]} testId="chart" />
      </UiLocaleProvider>,
    );
    expect(svgOf(root()).getAttribute("aria-label")).toBe("Line chart");
    expect(summaryText()).toBe("No data");
  });
});

describe("ColumnChart", () => {
  it("每个分类一根柱 + 整列热区,悬停显示提示并调暗其余", async () => {
    view = await mount(<ColumnChart data={MONTHS} testId="chart" />);
    const hits = points("[data-part='chart-hit']");
    expect(hits.map((h) => h.dataset.pointLabel)).toEqual(["2024-01", "2024-02", "2024-03", "2024-04"]);
    await pointer(hits[1] as Element);
    expect(tooltipText()).toContain("80");
    const groups = hits.map((h) => h.parentElement?.getAttribute("opacity"));
    expect(groups).toEqual(["0.4", "1", "0.4", "0.4"]);
  });

  it("series 按类别取色,无 series 用主色", async () => {
    const data: ChartPoint[] = [
      { label: "a", value: 1, series: "进口" },
      { label: "b", value: 2, series: "出口" },
      { label: "c", value: 3, series: "进口" },
    ];
    view = await mount(<ColumnChart data={data} testId="chart" colors={["red", "blue"]} />);
    const fills = points("[data-part='chart-hit']").map((h) => h.nextElementSibling?.getAttribute("fill"));
    expect(fills).toEqual(["red", "blue", "red"]);
    await view.rerender(<ColumnChart data={MONTHS} testId="chart" color="green" />);
    await settle(MOTION_STATE_MS.in + 40);
    expect(points("[data-part='chart-hit']").map((h) => h.nextElementSibling?.getAttribute("fill"))).toEqual(["green", "green", "green", "green"]);
  });

  it("换指标:淡入淡出并清掉提示", async () => {
    view = await mount(<ColumnChart data={MONTHS} metricKey="amount" testId="chart" />);
    await pointer(points("[data-part='chart-hit']")[0] as Element);
    expect(tooltipText()).not.toBeNull();
    await view.rerender(<ColumnChart data={MONTHS} metricKey="count" testId="chart" />);
    expect(stage()?.dataset.crossfading).toBe("true");
    expect(tooltipText()).toBeNull();
    await settle(MOTION_STATE_MS.in + 40);
    expect(stage()?.dataset.crossfading).toBeUndefined();
  });

  it("触屏点按:显示且离开不收起;鼠标离开收起", async () => {
    view = await mount(<ColumnChart data={MONTHS} testId="chart" />);
    const hits = points("[data-part='chart-hit']");
    await touch(hits[1] as Element, "pointerdown");
    await touch(hits[1] as Element, "pointerup");
    await touch(hits[1] as Element, "pointerout");
    expect(tooltipText()).toContain("2024-02");
    await touch(hits[3] as Element, "pointerdown");
    expect(tooltipText()).toContain("2024-04");
    await touch(document.body, "pointerdown");
    expect(tooltipText()).toBeNull();
    await pointer(hits[0] as Element);
    expect(tooltipText()).toContain("2024-01");
    await pointer(hits[0] as Element, "pointerout");
    expect(tooltipText()).toBeNull();
  });

  it("x 轴标签放不下时抽样而不截断,首尾保留", async () => {
    const data = Array.from({ length: 20 }, (_, i) => ({ label: `华东地区${i}`, value: i + 1 }));
    view = await mount(<ColumnChart data={data} testId="chart" />);
    const ticks = points("[data-axis-tick='x']").map((t) => t.textContent ?? "");
    expect(ticks.length).toBeLessThan(20);
    expect(ticks[0]).toBe("华东地区0");
    expect(ticks[ticks.length - 1]).toBe("华东地区19");
    expect(ticks.some((text) => text.endsWith("…"))).toBe(false);
  });

  it("空数据 → 空图", async () => {
    view = await mount(<ColumnChart data={[]} testId="chart" />);
    expect(root().querySelector("[data-part='chart-empty']")).not.toBeNull();
    expect(root().querySelectorAll("rect")).toHaveLength(0);
  });
});

describe("BarChart", () => {
  it("高度随行数增长,每行有标签与热区", async () => {
    view = await mount(<BarChart data={SHARES} testId="chart" />);
    expect(frameHeight()).toBe(`${barChartHeight(3)}px`);
    expect(svgOf(root()).getAttribute("aria-label")).toBe("条形图");
    expect(points("[data-axis-tick='y']").map((t) => t.textContent)).toEqual(["华东", "华南", "华北"]);
    await view.rerender(<BarChart data={[...SHARES, ...SHARES, ...SHARES, ...SHARES]} testId="chart" />);
    await settle(MOTION_STATE_MS.in + 40);
    expect(frameHeight()).toBe(`${barChartHeight(12)}px`);
  });

  it("悬停行显示提示", async () => {
    view = await mount(<BarChart data={SHARES} testId="chart" formatValue={(v) => `${v} 单`} />);
    await pointer(points("[data-part='chart-hit']")[2] as Element);
    expect(tooltipText()).toContain("华北");
    expect(tooltipText()).toContain("10 单");
    expect(summaryText()).toBe("共 3 项，最高 华东 60 单，最低 华北 10 单");
  });

  it("行多到放不下:容器高度不变,图区内部纵向滚动,不溢出", async () => {
    const data = Array.from({ length: 30 }, (_, i) => ({ label: `客户${i}`, value: 30 - i }));
    view = await mount(<BarChart data={data} testId="chart" />);
    expect(frameHeight()).toBe("360px");
    const scroll = root().querySelector<HTMLElement>("[data-part='chart-scroll']");
    expect(scroll?.className).toContain("overflow-y-auto");
    expect(Number(svgOf(root()).getAttribute("height"))).toBe(30 * 18 + 16);
    await key(svgOf(root()), "End");
    expect(tooltipText()).toContain("客户29");
  });

  it("行放得下时不滚动", async () => {
    view = await mount(<BarChart data={SHARES} testId="chart" />);
    expect(root().querySelector("[data-part='chart-scroll']")).toBeNull();
    expect(svgOf(root()).getAttribute("height")).toBe(String(barChartHeight(3)));
  });

  it("空数据 → 空图", async () => {
    view = await mount(<BarChart data={[]} testId="chart" />);
    expect(root().querySelector("[data-part='chart-empty']")).not.toBeNull();
  });
});

describe("PieChart", () => {
  it("每个正值一块扇区 + 图例,悬停图例高亮对应扇区并显示占比", async () => {
    view = await mount(<PieChart data={[...SHARES, { label: "其他", value: 0 }]} testId="chart" />);
    expect(points("[data-part='chart-slices'] path")).toHaveLength(3);
    const legend = points("[data-part='chart-legend-item']");
    expect(legend.map((l) => l.dataset.pointLabel)).toEqual(["华东", "华南", "华北", "其他"]);
    await pointer(legend[1] as Element);
    const slices = points("[data-part='chart-slices'] path");
    expect(slices.map((s) => s.getAttribute("opacity"))).toEqual(["0.4", "1", "0.4"]);
    expect(slices[1]?.dataset.active).toBe("true");
    expect(tooltipText()).toContain("华南");
    expect(tooltipText()).toContain("30.0%");
  });

  it("图例放不下时末行「+N 项」,方向键仍能查看被省略的类别", async () => {
    const data = ["甲", "乙", "丙", "丁", "戊", "己"].map((label, i) => ({ label, value: i === 5 ? 0 : 10 }));
    view = await mount(<PieChart data={data} height={120} testId="chart" />);
    expect(points("[data-part='chart-legend-item']").map((l) => l.dataset.pointLabel)).toEqual(["甲", "乙", "丙"]);
    expect(root().querySelector("[data-part='chart-legend-more']")?.textContent).toBe("+3 项");
    await key(svgOf(root()), "End");
    expect(tooltipText()).toContain("己");
    expect(tooltipText()).toContain("0.0%");
  });

  it("触屏点按扇区显示占比", async () => {
    view = await mount(<PieChart data={SHARES} testId="chart" />);
    const slice = points("[data-part='chart-slices'] path")[0] as Element;
    await touch(slice, "pointerdown");
    await touch(slice, "pointerout");
    expect(tooltipText()).toContain("60.0%");
  });

  it("单一类别画成满环", async () => {
    view = await mount(<PieChart data={[{ label: "唯一", value: 5 }]} testId="chart" />);
    const d = points("[data-part='chart-slices'] path")[0]?.getAttribute("d") ?? "";
    expect(d.match(/A/g)).toHaveLength(4);
  });

  it("合计为 0 → 空图", async () => {
    view = await mount(<PieChart data={[{ label: "a", value: 0 }]} testId="chart" />);
    expect(root().querySelector("[data-part='chart-empty']")).not.toBeNull();
    expect(svgOf(root()).getAttribute("aria-label")).toBe("饼图");
  });
});
