// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CHART_TOKENS } from "../chart-theme";
import { BarChart } from "./bar-chart";
import { ColumnChart } from "./column-chart";
import { ComboChart } from "./combo-chart";
import { LineChart } from "./line-chart";
import type { ChartPoint } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const MONTHS: ChartPoint[] = [
  { label: "2025-03", value: 120 },
  { label: "2025-04", value: 80 },
  { label: "2025-05", value: 150 },
  { label: "2025-06", value: 40 },
];

const STACKED: ChartPoint[] = [
  { label: "1月", value: 30, series: "线上" },
  { label: "1月", value: 20, series: "线下" },
  { label: "2月", value: 40, series: "线上" },
  { label: "2月", value: -10, series: "线下" },
];

function root(testId = "chart"): HTMLElement {
  if (!view) throw new Error("no view");
  return byTestId(view.host, testId);
}

async function key(element: Element, name: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });
}

async function hover(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 40, clientY: 40 }));
  });
}

const svg = () => root().querySelector("svg") as SVGSVGElement;
const part = (name: string) => root().querySelector(`[data-part='${name}']`);
const tooltipText = () => part("chart-tooltip")?.textContent ?? null;
const summaryText = () => part("chart-summary")?.textContent ?? null;
const hits = () => [...root().querySelectorAll<SVGElement>("[data-part='chart-hit']")];

describe("LineChart area / incompleteFrom", () => {
  it("area 在线下方画面积,不改交互", async () => {
    view = await mount(<LineChart data={MONTHS} area testId="chart" aria-label="回款" />);
    expect(part("chart-area")?.querySelector("path")?.getAttribute("d")).toMatch(/Z$/);
    expect(svg().getAttribute("aria-label")).toBe("回款");
    await key(svg(), "ArrowRight");
    expect(tooltipText()).toContain("2025-03");
  });

  it("未完成期:最后一段虚线、图例与提示框标注、摘要说明", async () => {
    view = await mount(<LineChart data={MONTHS} incompleteFrom="2025-06" testId="chart" />);
    expect(part("chart-line-incomplete")?.getAttribute("stroke-dasharray")).toBeTruthy();
    expect(part("chart-line-path")?.getAttribute("d")?.match(/L/g)).toHaveLength(2);
    expect(root().querySelector("[data-test-id='chart-legend']")?.textContent).toContain("未完成期");
    expect(summaryText()).toContain("2025-06 起为未完成期");
    await key(svg(), "End");
    expect(tooltipText()).toContain("未完成期");
    await key(svg(), "Home");
    expect(tooltipText()).not.toContain("未完成期");
  });

  it("英文文案跟随 locale", async () => {
    view = await mount(<LineChart data={MONTHS} incompleteFrom="2025-06" locale="en" testId="chart" />);
    expect(root().querySelector("[data-test-id='chart-legend']")?.textContent).toContain("Incomplete period");
  });
});

describe("ColumnChart 正负 / 堆叠 / 色阶", () => {
  it("负值柱画在 0 线以下,摘要报负值", async () => {
    const data: ChartPoint[] = [
      { label: "a", value: 50 },
      { label: "b", value: -30 },
    ];
    view = await mount(<ColumnChart data={data} testId="chart" />);
    const zero = Number(part("chart-zero")?.getAttribute("y1"));
    const bars = hits().map((hit) => hit.nextElementSibling as SVGElement);
    expect(Number(bars[0]?.getAttribute("y")) + Number(bars[0]?.getAttribute("height"))).toBeCloseTo(zero);
    expect(Number(bars[1]?.getAttribute("y"))).toBeCloseTo(zero);
    expect(summaryText()).toBe("共 2 项，最高 a 50，最低 b −30，1 项为负值");
  });

  it("stacked:同分类叠成一根柱,图例列序列,提示框带合计", async () => {
    view = await mount(<ColumnChart data={STACKED} stacked colors={["red", "blue"]} testId="chart" />);
    expect(hits().map((hit) => `${hit.dataset.pointLabel}/${hit.dataset.pointSeries}`)).toEqual(["1月/线上", "1月/线下", "2月/线上", "2月/线下"]);
    expect(hits().map((hit) => hit.nextElementSibling?.getAttribute("fill"))).toEqual(["red", "blue", "red", "blue"]);
    expect([...root().querySelectorAll("[data-part='chart-series-legend-item']")].map((item) => item.getAttribute("data-legend-label"))).toEqual(["线上", "线下"]);
    await hover(hits()[3] as Element);
    expect(tooltipText()).toContain("线下");
    expect(tooltipText()).toContain("合计 30");
    expect(summaryText()).toBe("共 2 项，最高 1月 50，最低 2月 30");
  });

  it("键盘按分类优先逐段浏览", async () => {
    view = await mount(<ColumnChart data={STACKED} stacked testId="chart" />);
    await key(svg(), "ArrowRight");
    await key(svg(), "ArrowRight");
    expect(tooltipText()).toContain("1月");
    expect(tooltipText()).toContain("线下");
  });

  it("ramp=sequential 按值取顺序色阶,diverging 正负分色", async () => {
    view = await mount(<ColumnChart data={MONTHS} ramp="sequential" testId="chart" />);
    const fills = hits().map((hit) => hit.nextElementSibling?.getAttribute("fill"));
    expect(fills[2]).toBe(CHART_TOKENS.sequential[CHART_TOKENS.sequential.length - 1]);
    expect(fills[3]).toBe(CHART_TOKENS.sequential[0]);
    await view.unmount();
    view = await mount(
      <ColumnChart
        data={[
          { label: "a", value: -9 },
          { label: "b", value: 0 },
          { label: "c", value: 9 },
        ]}
        ramp="diverging"
        testId="chart"
      />,
    );
    expect(hits().map((hit) => hit.nextElementSibling?.getAttribute("fill"))).toEqual([
      CHART_TOKENS.diverging.negative[2],
      CHART_TOKENS.diverging.mid,
      CHART_TOKENS.diverging.positive[2],
    ]);
  });

  it("ramp=ordinal 按分类先后取顺序色阶,与值大小无关", async () => {
    const steps = CHART_TOKENS.sequential;
    view = await mount(
      <BarChart
        data={[
          { label: "0-30", value: 90 },
          { label: "31-60", value: 10 },
          { label: "61-90", value: 50 },
          { label: "90+", value: 5 },
        ]}
        ramp="ordinal"
        testId="chart"
      />,
    );
    expect(hits().map((hit) => hit.nextElementSibling?.getAttribute("fill"))).toEqual([steps[0], steps[2], steps[4], steps[6]]);
  });

  it("未完成期的柱浅填充 + 虚线描边", async () => {
    view = await mount(<ColumnChart data={MONTHS} incompleteFrom="2025-06" testId="chart" />);
    const last = hits()[3]?.nextElementSibling;
    expect(last?.getAttribute("stroke-dasharray")).toBeTruthy();
    expect(hits()[0]?.nextElementSibling?.getAttribute("stroke-dasharray")).toBeNull();
  });
});

describe("BarChart 正负 / 堆叠", () => {
  it("负值条从 0 线向左", async () => {
    const data: ChartPoint[] = [
      { label: "华东", value: 40 },
      { label: "华南", value: -20 },
    ];
    view = await mount(<BarChart data={data} testId="chart" />);
    const zero = Number(part("chart-zero")?.getAttribute("x1"));
    const bars = hits().map((hit) => hit.nextElementSibling as SVGElement);
    expect(Number(bars[0]?.getAttribute("x"))).toBeCloseTo(zero);
    expect(Number(bars[1]?.getAttribute("x")) + Number(bars[1]?.getAttribute("width"))).toBeCloseTo(zero);
    expect(summaryText()).toContain("1 项为负值");
  });

  it("stacked:同分类一行,分类数决定行数,提示框带合计", async () => {
    view = await mount(<BarChart data={STACKED} stacked testId="chart" />);
    expect([...root().querySelectorAll("[data-axis-tick='y']")].map((tick) => tick.textContent)).toEqual(["1月", "2月"]);
    await key(svg(), "End");
    expect(tooltipText()).toContain("合计 30");
  });
});

describe("ComboChart", () => {
  const LINE: ChartPoint[] = [
    { label: "2025-03", value: 0.12 },
    { label: "2025-04", value: 0.08 },
    { label: "2025-06", value: 0.2 },
  ];

  it("柱 + 右侧副轴折线,各自的单位标注,提示框带两个序列", async () => {
    view = await mount(
      <ComboChart data={MONTHS} seriesLabel="回款" unitLabel="万元" line={{ data: LINE, label: "增长率", unitLabel: "%" }} testId="chart" />,
    );
    expect(svg().getAttribute("aria-label")).toBe("柱线组合图");
    expect(byTestId(root(), "chart-unit-start").textContent).toBe("万元");
    expect(byTestId(root(), "chart-unit").textContent).toBe("%");
    const left = root().querySelectorAll("[data-axis-tick='y']");
    const right = root().querySelectorAll("[data-axis-tick='y2']");
    expect(right.length).toBe(left.length);
    expect(part("chart-line-path")?.getAttribute("d")?.match(/M/g)).toHaveLength(2);
    await key(svg(), "ArrowRight");
    expect(tooltipText()).toContain("回款");
    expect(tooltipText()).toContain("增长率 0.12 %");
    expect(summaryText()).toContain("增长率最高 2025-06 0.2");
  });

  it("空数据 → 空图", async () => {
    view = await mount(<ComboChart data={[]} seriesLabel="回款" line={{ data: [], label: "增长率" }} testId="chart" />);
    expect(part("chart-empty")).not.toBeNull();
  });

  it("柱 data 定义分类:柱为空时即使折线有值也是空图,对不上分类的折线点不画", async () => {
    view = await mount(<ComboChart data={[]} seriesLabel="回款" line={{ data: LINE, label: "增长率" }} testId="chart" />);
    expect(part("chart-empty")).not.toBeNull();
    expect(summaryText()).toBe("暂无数据");
    await view.unmount();
    view = await mount(<ComboChart data={MONTHS.slice(0, 2)} seriesLabel="回款" line={{ data: LINE, label: "增长率" }} testId="chart" />);
    expect(part("chart-line-dots")?.querySelectorAll("circle")).toHaveLength(2);
    expect(summaryText()).not.toContain("2025-06");
  });
});

describe("motion", () => {
  it("motion=none:换指标直接替换,不交叉淡入淡出", async () => {
    view = await mount(<ColumnChart data={MONTHS} metricKey="a" motion="none" testId="chart" />);
    await view.rerender(<ColumnChart data={MONTHS} metricKey="b" motion="none" testId="chart" />);
    expect(part("keyed-crossfade-stage")?.getAttribute("data-crossfading")).toBeNull();
  });
});

describe("未完成期图例", () => {
  it("折线 / 柱 / 组合图的虚线色块统一用轴色", async () => {
    const charts = [
      <LineChart key="line" data={MONTHS} incompleteFrom="2025-06" testId="chart" />,
      <ColumnChart key="column" data={MONTHS} incompleteFrom="2025-06" testId="chart" />,
      <ComboChart key="combo" data={MONTHS} seriesLabel="回款" line={{ data: MONTHS, label: "增长率" }} incompleteFrom="2025-06" testId="chart" />,
    ];
    for (const chart of charts) {
      view = await mount(chart);
      const swatch = root().querySelector("[data-legend-label='未完成期'] line");
      expect(swatch?.getAttribute("stroke-dasharray")).toBeTruthy();
      expect(swatch?.getAttribute("stroke")).toBe(CHART_TOKENS.axis);
      await view.unmount();
      view = null;
    }
  });
});

describe("两档色板:面积用 series,线 / 点用 seriesStrong", () => {
  const LINE: ChartPoint[] = [
    { label: "2025-03", value: 0.12 },
    { label: "2025-04", value: 0.08 },
  ];
  const strokeOf = (name: string) => part(name)?.getAttribute("stroke");
  const dotFills = () => [...root().querySelectorAll("circle")].map((c) => c.getAttribute("fill"));

  it("面积折线:描边与数据点 = 线条档,面积填充 = 面积档", async () => {
    view = await mount(<LineChart data={MONTHS} area testId="chart" />);
    expect(strokeOf("chart-line-path")).toBe(CHART_TOKENS.seriesStrong[0]);
    expect(dotFills()).toEqual(MONTHS.map(() => CHART_TOKENS.seriesStrong[0]));
    const area = root().querySelector("[data-part='chart-area'] path");
    expect(area?.getAttribute("fill")).toBe(CHART_TOKENS.series[0]);
  });

  it("组合图:柱 = 面积档第 1 色,折线 / 圆点 / 折线图例 = 线条档第 2 色", async () => {
    view = await mount(<ComboChart data={MONTHS} seriesLabel="回款" line={{ data: LINE, label: "增长率" }} testId="chart" />);
    const fills = [...root().querySelectorAll("rect")].map((r) => r.getAttribute("fill"));
    expect(fills.filter((f) => f === CHART_TOKENS.series[0]).length).toBeGreaterThanOrEqual(MONTHS.length);
    expect(strokeOf("chart-line-path")).toBe(CHART_TOKENS.seriesStrong[1]);
    const legendLine = root().querySelector("[data-part='chart-series-legend'] line");
    expect(legendLine?.getAttribute("stroke")).toBe(CHART_TOKENS.seriesStrong[1]);
    const legendSquare = root().querySelector("[data-part='chart-series-legend'] rect");
    expect(legendSquare?.getAttribute("fill")).toBe(CHART_TOKENS.series[0]);
  });

  it("宿主传 colors / color:两档共用宿主色", async () => {
    view = await mount(<LineChart data={MONTHS} area colors={["red", "blue"]} testId="chart" />);
    expect(strokeOf("chart-line-path")).toBe("red");
    expect(root().querySelector("[data-part='chart-area'] path")?.getAttribute("fill")).toBe("red");
    await view.unmount();
    view = await mount(<ComboChart data={MONTHS} colors={["red", "blue"]} seriesLabel="回款" line={{ data: LINE, label: "增长率" }} testId="chart" />);
    expect(strokeOf("chart-line-path")).toBe("blue");
    await view.unmount();
    view = await mount(<LineChart data={MONTHS} area color="green" testId="chart" />);
    expect(strokeOf("chart-line-path")).toBe("green");
    expect(root().querySelector("[data-part='chart-area'] path")?.getAttribute("fill")).toBe("green");
  });
});
