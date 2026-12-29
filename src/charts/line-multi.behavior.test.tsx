// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CHART_TOKENS } from "../chart-theme";
import { LineChart } from "./line-chart";
import { lineSeries, mergeCategories } from "./line-series";
import type { ChartPoint } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const MONTHS = ["2025-03", "2025-04", "2025-05", "2025-06"];
const INVOICED = [120, 80, 150, 40];
const RECEIVED = [100, null, 130, 60];

/** 开票 / 回款两点一月,按月交错(宿主 flatten 后的形状)。 */
const TWO_SERIES: ChartPoint[] = MONTHS.flatMap((label, index) => [
  { label, value: INVOICED[index] ?? null, series: "开票" },
  { label, value: RECEIVED[index] ?? null, series: "回款" },
]);

const SINGLE: ChartPoint[] = MONTHS.map((label, index) => ({ label, value: INVOICED[index] ?? null }));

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
const part = (name: string) => root().querySelector(`[data-part='${name}']`);
const parts = (name: string) => [...root().querySelectorAll<SVGElement>(`[data-part='${name}']`)];
/** 折线组(根 SVG 自己也是 `data-part="chart-line"`,只取 `g`)。 */
const lineGroups = () => [...root().querySelectorAll<SVGGElement>("g[data-part='chart-line']")];
const tooltipRows = () => [...root().querySelectorAll<HTMLElement>("[data-part='chart-tooltip-row']")].map((row) => row.textContent);
const summaryText = () => part("chart-summary")?.textContent ?? null;
const announceText = () => part("chart-announce")?.textContent ?? null;
const legendLabels = () => [...root().querySelectorAll<SVGElement>("[data-legend-label]")].map((item) => item.dataset.legendLabel);

describe("lineSeries", () => {
  it("单序列原样保留 data(含重复标签);多序列按 label / series 首次出现对齐", () => {
    const single = lineSeries([...SINGLE, { label: "2025-03", value: 1 }]);
    expect(single.multi).toBe(false);
    expect(single.labels).toEqual([...MONTHS, "2025-03"]);
    const multi = lineSeries(TWO_SERIES);
    expect(multi.multi).toBe(true);
    expect(multi.labels).toEqual(MONTHS);
    expect(multi.series.map((line) => line.name)).toEqual(["开票", "回款"]);
    expect(multi.series[1]?.values).toEqual(RECEIVED);
  });

  it("某序列缺分类时该处为 null", () => {
    const multi = lineSeries([
      { label: "a", value: 1, series: "x" },
      { label: "b", value: 2, series: "x" },
      { label: "b", value: 3, series: "y" },
    ]);
    expect(multi.series[1]?.points[0]).toBeNull();
    expect(multi.series[1]?.values).toEqual([null, 3]);
  });
});

describe("分类次序合并 / 无名点", () => {
  it("按序列排、首个序列缺月:分类仍按时间顺序", () => {
    const model = lineSeries([
      { label: "03", value: 1, series: "A" },
      { label: "05", value: 2, series: "A" },
      { label: "03", value: 3, series: "B" },
      { label: "04", value: 4, series: "B" },
      { label: "05", value: 5, series: "B" },
    ]);
    expect(model.labels).toEqual(["03", "04", "05"]);
    expect(model.series[0]?.values).toEqual([1, null, 2]);
  });

  it("按分类排、各序列交错(无公共分类):保持输入的首次出现顺序", () => {
    const model = lineSeries([
      { label: "01", value: 10, series: "A" },
      { label: "02", value: 20, series: "B" },
      { label: "03", value: 30, series: "A" },
      { label: "04", value: 40, series: "B" },
    ]);
    expect(model.labels).toEqual(["01", "02", "03", "04"]);
    expect(model.series[1]?.values).toEqual([null, 20, null, 40]);
  });

  it("rank 作并列时的次序,序列内先后仍优先", () => {
    expect(mergeCategories([["01", "03"], ["02", "04"]], ["01", "02", "03", "04"])).toEqual(["01", "02", "03", "04"]);
    expect(mergeCategories([["03", "05"], ["03", "04", "05"]], ["03", "05", "04"])).toEqual(["03", "04", "05"]);
  });

  it("两种输入形状下 incompleteFrom 都只标末期", async () => {
    const months = ["2025-03", "2025-04", "2025-05", "2025-06"];
    const seriesMajor: ChartPoint[] = [
      ...months.filter((label) => label !== "2025-04").map((label) => ({ label, value: 10, series: "开票" })),
      ...months.map((label) => ({ label, value: 20, series: "回款" })),
    ];
    const interleaved: ChartPoint[] = months.map((label, index) => ({ label, value: 10, series: index % 2 === 0 ? "开票" : "回款" }));
    for (const data of [seriesMajor, interleaved, TWO_SERIES]) {
      view = await mount(<LineChart data={data} incompleteFrom="2025-06" testId="chart" />);
      expect([...root().querySelectorAll("[data-axis-tick='x']")].map((tick) => tick.textContent)).toEqual(["2025", "04", "05", "06"]);
      const incompleteLabels = [...root().querySelectorAll<SVGElement>("[data-incomplete]")].map((point) => point.dataset.pointLabel);
      expect(new Set(incompleteLabels)).toEqual(new Set(["2025-06"]));
      expect(summaryText()).toContain("2025-06 起为未完成期");
      await view.unmount();
      view = null;
    }
  });

  it("按分类排与按序列排得到同一顺序;无约束的按首次出现;次序冲突不丢分类", () => {
    expect(mergeCategories([["a", "c"], ["a", "b", "c"]])).toEqual(["a", "b", "c"]);
    expect(mergeCategories([["x", "y"], ["p", "q"]])).toEqual(["x", "y", "p", "q"]);
    expect(mergeCategories([["a", "b"], ["b", "a"]])).toEqual(["a", "b"]);
  });

  it("多序列时没写 series 的点丢弃并计数,不生成无名序列", () => {
    const model = lineSeries([...TWO_SERIES, { label: "2025-07", value: 9 }]);
    expect(model.series.map((line) => line.name)).toEqual(["开票", "回款"]);
    expect(model.labels).toEqual(MONTHS);
    expect(model.dropped).toBe(1);
    expect(lineSeries(SINGLE).dropped).toBe(0);
  });

  it("开发期 console.warn 一次;图例与提示框没有空序列", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      view = await mount(<LineChart data={[...TWO_SERIES, { label: "2025-03", value: 9 }]} testId="chart" />);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toContain("1 个点没写 series");
      expect(legendLabels()).toEqual(["开票", "回款"]);
      await key(svg(), "ArrowRight");
      expect(tooltipRows()).toEqual(["开票120", "回款100"]);
    } finally {
      warn.mockRestore();
    }
  });
});

describe("LineChart 多序列", () => {
  it("两个序列:两条线、线条档依次取色、图例列出序列、不画面积", async () => {
    view = await mount(<LineChart data={TWO_SERIES} area testId="chart" />);
    const lines = lineGroups();
    expect(lines.map((line) => line.dataset.series)).toEqual(["开票", "回款"]);
    expect(parts("chart-line-path").map((path) => path.getAttribute("stroke"))).toEqual([CHART_TOKENS.seriesStrong[0], CHART_TOKENS.seriesStrong[1]]);
    expect(part("chart-area")).toBeNull();
    expect(legendLabels()).toEqual(["开票", "回款"]);
    const swatches = [...root().querySelectorAll("[data-part='chart-series-legend'] line")].map((line) => line.getAttribute("stroke"));
    expect(swatches).toEqual([CHART_TOKENS.seriesStrong[0], CHART_TOKENS.seriesStrong[1]]);
    // 回款 4 月缺失:该序列断开,该点保留 data-point 组但不画圆点(同单序列)。
    expect(lines[1]?.querySelector("[data-part='chart-line-path']")?.getAttribute("d")?.match(/M/g)).toHaveLength(2);
    const received = [...root().querySelectorAll<SVGElement>("[data-point-series='回款']")];
    expect(received.map((point) => point.dataset.pointValue)).toEqual(["100", "", "130", "60"]);
    expect(received[1]?.querySelector("circle")).toBeNull();
    expect(root().querySelectorAll("[data-point-series='开票']")).toHaveLength(4);
    expect([...root().querySelectorAll("[data-axis-tick='x']")]).toHaveLength(MONTHS.length);
  });

  it("提示框按分类列出各序列的值(缺失的序列不列),播报逐个读出", async () => {
    view = await mount(<LineChart data={TWO_SERIES} unitLabel="万元" testId="chart" />);
    await key(svg(), "ArrowRight");
    expect(part("chart-tooltip")?.textContent).toContain("2025-03");
    expect(tooltipRows()).toEqual(["开票120 万元", "回款100 万元"]);
    expect(part("chart-tooltip-value")).toBeNull();
    expect(announceText()).toBe("2025-03 开票 120 万元 回款 100 万元");
    expect(root().querySelectorAll("[data-mark-index='0'][data-active]")).toHaveLength(2);
    await key(svg(), "ArrowRight");
    expect(tooltipRows()).toEqual(["开票80 万元"]);
  });

  it("悬停按 x 吸附分类,同时报两个序列", async () => {
    view = await mount(<LineChart data={TWO_SERIES} testId="chart" />);
    await pointer(svg(), 640);
    expect(part("chart-tooltip")?.textContent).toContain("2025-06");
    expect(tooltipRows()).toEqual(["开票40", "回款60"]);
    expect(part("chart-cursor")).not.toBeNull();
  });

  it("未完成期:每条线末段虚线,图例追加「未完成期」,提示框标注", async () => {
    view = await mount(<LineChart data={TWO_SERIES} incompleteFrom="2025-06" testId="chart" />);
    expect(parts("chart-line-incomplete")).toHaveLength(2);
    expect(legendLabels()).toEqual(["开票", "回款", "未完成期"]);
    await key(svg(), "End");
    expect(part("chart-tooltip")?.textContent).toContain("未完成期");
    expect(root().querySelectorAll("[data-incomplete][data-point-label='2025-06']")).toHaveLength(2);
  });

  it("读屏摘要:分类数 + 序列数 + 各序列最高 / 最低", async () => {
    view = await mount(<LineChart data={TWO_SERIES} testId="chart" />);
    expect(summaryText()).toBe("共 4 项，2 条折线，开票最高 2025-05 150，最低 2025-06 40，回款最高 2025-05 130，最低 2025-06 60");
  });

  it("宿主 color 不压掉多序列配色;colors 按序列取", async () => {
    view = await mount(<LineChart data={TWO_SERIES} color="green" colors={["red", "blue"]} testId="chart" />);
    expect(parts("chart-line-path").map((path) => path.getAttribute("stroke"))).toEqual(["red", "blue"]);
  });
});

describe("LineChart 单序列不变", () => {
  it("一条线、无图例、无序列标记,提示框单值行", async () => {
    view = await mount(<LineChart data={SINGLE} area testId="chart" />);
    expect(lineGroups()).toHaveLength(1);
    expect(lineGroups()[0]?.hasAttribute("data-series")).toBe(false);
    expect(part("chart-series-legend")).toBeNull();
    expect(part("chart-area")).not.toBeNull();
    expect(root().querySelector("[data-point-series]")).toBeNull();
    expect(summaryText()).toBe("共 4 项，最高 2025-05 150，最低 2025-06 40");
    await key(svg(), "ArrowRight");
    expect(part("chart-tooltip-value")?.textContent).toBe("120");
    expect(tooltipRows()).toEqual([]);
  });

  it("所有点同一个 series:仍是单序列,提示框副标题是序列名", async () => {
    view = await mount(<LineChart data={SINGLE.map((point) => ({ ...point, series: "开票" }))} testId="chart" />);
    expect(part("chart-series-legend")).toBeNull();
    await key(svg(), "ArrowRight");
    expect(part("chart-tooltip")?.textContent).toContain("开票");
    expect(part("chart-tooltip-value")?.textContent).toBe("120");
  });
});
