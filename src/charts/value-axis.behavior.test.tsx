// @vitest-environment happy-dom
/**
 * 用户风险:比率轴按数据自动定上沿(87% 的峰值顶到图顶,看起来像满分)、刻度没有「%」/ 时长读不懂;
 * 及格线 / 目标线只在折线图上有,柱图的分布只能靠宿主另接图表库;读屏听不到参考线。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { BarChart } from "./bar-chart";
import { ColumnChart } from "./column-chart";
import { ComboChart } from "./combo-chart";
import { domainTicks } from "./geometry";
import { LineChart } from "./line-chart";
import type { ChartPoint } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const RATES: ChartPoint[] = [
  { label: "1月", value: 72 },
  { label: "2月", value: 87 },
  { label: "3月", value: 64 },
];

const SCORES: ChartPoint[] = [
  { label: "0-59", value: 4 },
  { label: "60-79", value: 11 },
  { label: "80-100", value: 7 },
];

const root = () => byTestId(view?.host as HTMLElement, "chart");
const ticks = (axis = "y") => [...root().querySelectorAll(`[data-axis-tick='${axis}']`)].map((tick) => tick.textContent);
const summaryText = () => root().querySelector("[data-part='chart-summary']")?.textContent ?? null;
const references = () => [...root().querySelectorAll("[data-part='chart-reference']")];

describe("domainTicks", () => {
  it("轴恰好是固定范围,刻度取范围内的步长整倍数;可不含 0", () => {
    expect(domainTicks([0, 100], 64, 87)).toEqual({ min: 0, max: 100, step: 25, ticks: [0, 25, 50, 75, 100] });
    expect(domainTicks([60, 100], 64, 87)).toEqual({ min: 60, max: 100, step: 10, ticks: [60, 70, 80, 90, 100] });
  });

  it("数据超出范围时只把超出的一侧延伸到下一个整倍数,不裁数据", () => {
    const ticks = domainTicks([0, 100], 0, 112);
    expect(ticks.min).toBe(0);
    expect(ticks.max).toBe(125);
    expect(ticks.ticks.at(-1)).toBe(125);
  });
});

describe("valueDomain + formatTick", () => {
  it("LineChart:固定 0–100,刻度带 %;数据峰值不再顶到图顶", async () => {
    view = await mount(<LineChart data={RATES} valueDomain={[0, 100]} formatTick={(value) => `${value}%`} testId="chart" />);
    expect(ticks()).toEqual(["0%", "25%", "50%", "75%", "100%"]);
  });

  it("LineChart:范围可不含 0(分数轴从 60 起)", async () => {
    view = await mount(<LineChart data={RATES} valueDomain={[60, 100]} testId="chart" />);
    expect(ticks()).toEqual(["60", "70", "80", "90", "100"]);
  });

  it("ColumnChart:formatTick 定刻度文字(时长 mm:ss);固定范围总含 0", async () => {
    const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    view = await mount(<ColumnChart data={SCORES} valueDomain={[5, 20]} formatTick={mmss} testId="chart" />);
    expect(ticks()[0]).toBe("0:00");
    expect(ticks().at(-1)).toBe("0:20");
  });
});

describe("ComboChart 主 / 副轴 valueDomain + formatTick", () => {
  it("主轴同柱图规则:固定范围总含 0,刻度按 formatTick", async () => {
    view = await mount(<ComboChart data={SCORES} seriesLabel="人数" valueDomain={[5, 20]} formatTick={(value) => `${value} 人`} line={{ data: RATES, label: "比率" }} testId="chart" />);
    expect(ticks()[0]).toBe("0 人");
    expect(ticks().at(-1)).toBe("20 人");
  });

  it("副轴 line.valueDomain [0,100] + line.formatTick:右侧刻度 0%…100%", async () => {
    const line = { data: [{ label: "0-59", value: 72 }, { label: "60-79", value: 87 }, { label: "80-100", value: 64 }], label: "及格率", valueDomain: [0, 100] as const, formatTick: (value: number) => `${value}%` };
    view = await mount(<ComboChart data={SCORES} seriesLabel="人数" line={line} testId="chart" />);
    expect(ticks("y2")).toEqual(["0%", "25%", "50%", "75%", "100%"]);
  });

  it("副轴 line.valueDomain 可不含 0(按折线规则,从 60 起)", async () => {
    const line = { data: [{ label: "0-59", value: 72 }, { label: "60-79", value: 87 }, { label: "80-100", value: 64 }], label: "均分", valueDomain: [60, 100] as const };
    view = await mount(<ComboChart data={SCORES} seriesLabel="人数" line={line} testId="chart" />);
    expect(ticks("y2")[0]).toBe("60");
    expect(ticks("y2").at(-1)).toBe("100");
  });

  it("都不给范围时副轴仍与主轴网格对齐(刻度数相同),line.formatTick 照样生效", async () => {
    const line = { data: [{ label: "0-59", value: 40 }, { label: "60-79", value: 90 }, { label: "80-100", value: 60 }], label: "比率", formatTick: (value: number) => `${value}%` };
    view = await mount(<ComboChart data={SCORES} seriesLabel="人数" line={line} testId="chart" />);
    expect(ticks("y2")).toHaveLength(ticks().length);
    expect(ticks("y2").every((text) => text?.endsWith("%"))).toBe(true);
  });
});

describe("references", () => {
  it("ColumnChart:数值参考线水平贯穿图区,读屏摘要报出;分类参考线落在该柱中心", async () => {
    view = await mount(
      <ColumnChart data={SCORES} references={[{ value: 10, label: "均值" }, { category: "60-79" }]} formatValue={(value) => `${value} 人`} testId="chart" />,
    );
    const [mean, band] = references();
    const meanLine = mean?.querySelector("line");
    expect(meanLine?.getAttribute("y1")).toBe(meanLine?.getAttribute("y2"));
    expect(mean?.textContent).toBe("均值");
    const bandLine = band?.querySelector("line");
    expect(bandLine?.getAttribute("x1")).toBe(bandLine?.getAttribute("x2"));
    expect(summaryText()).toContain("均值 10 人");
    expect(summaryText()).toContain("参考线 60-79");
  });

  it("数值参考线超出数据时轴延伸把它包进来", async () => {
    view = await mount(<ColumnChart data={SCORES} references={[{ value: 30, label: "目标" }]} testId="chart" />);
    expect(Number(ticks().at(-1))).toBeGreaterThanOrEqual(30);
  });

  it("BarChart:数值参考线竖直(数值沿 x);找不到的分类不画", async () => {
    view = await mount(<BarChart data={SCORES} references={[{ value: 6, label: "及格" }, { category: "不存在" }]} testId="chart" />);
    expect(references()).toHaveLength(1);
    const line = references()[0]?.querySelector("line");
    expect(line?.getAttribute("x1")).toBe(line?.getAttribute("x2"));
    expect(summaryText()).toContain("及格 6");
  });

  it("LineChart:多条参考线,英文摘要", async () => {
    view = await mount(<LineChart data={RATES} references={[{ value: 60, label: "Pass" }, { value: 80 }]} locale="en" testId="chart" />);
    expect(references()).toHaveLength(2);
    expect(summaryText()).toContain("Pass 60");
    expect(summaryText()).toContain("reference 80");
  });
});
