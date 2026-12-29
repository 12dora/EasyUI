// @vitest-environment happy-dom
/**
 * User risk: 统计卡趋势线在缺数据时画错(把缺口硬连起来、空数据渲染出垃圾路径),
 * 色调不对应涨跌,或装饰图形被读屏念出 / 有含义的图形读屏读不到。
 */
import { afterEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { Sparkline, sparklinePaths, type SparklineTone } from "./sparkline";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function svgOf(node: Parameters<typeof mount>[0]): Promise<SVGElement> {
  view = await mount(node);
  const svg = view.host.querySelector<SVGElement>("svg[data-test-id='spark']");
  if (!svg) throw new Error("Missing svg[data-test-id='spark']");
  return svg;
}

describe("Sparkline 渲染", () => {
  it("按宽高生成 viewBox,画出一条折线", async () => {
    const svg = await svgOf(<Sparkline values={[1, 3, 2, 5]} width={120} height={30} testId="spark" />);
    expect(svg.getAttribute("viewBox")).toBe("0 0 120 30");
    const line = svg.querySelector("[data-part='line']");
    expect(line?.getAttribute("d")).toMatch(/^M[\d.]+,[\d.]+C/);
    expect(svg.querySelector("[data-part='area']")).toBeNull();
  });

  it("area 时渲染渐变面积,并引用本实例的渐变 id", async () => {
    const svg = await svgOf(<Sparkline values={[1, 3, 2]} area testId="spark" />);
    const area = svg.querySelector("[data-part='area']");
    const gradient = svg.querySelector("linearGradient");
    expect(area).not.toBeNull();
    expect(area?.getAttribute("fill")).toBe(`url(#${gradient?.getAttribute("id")})`);
  });

  it("缺数据(NaN)处断开为两段,不把前后硬连起来", () => {
    const { line } = sparklinePaths([1, 2, Number.NaN, 3, 4], 100, 20);
    expect(line.match(/M/g)).toHaveLength(2);
  });

  it("全部相等时画在中线", () => {
    const { line } = sparklinePaths([5, 5, 5], 100, 20);
    expect(line.startsWith("M2,10")).toBe(true);
  });
});

describe("Sparkline 空数据", () => {
  it.each([[[]], [[Number.NaN, Number.POSITIVE_INFINITY]]])("values=%j → 只渲染空 svg,不出路径", async (values) => {
    const svg = await svgOf(<Sparkline values={values} area testId="spark" />);
    expect(svg.querySelector("path")).toBeNull();
  });

  it("单个点画成圆点,不出折线与面积", async () => {
    const svg = await svgOf(<Sparkline values={[7]} area testId="spark" />);
    const dot = svg.querySelector("[data-part='dot']");
    expect(dot?.tagName.toLowerCase()).toBe("circle");
    expect(dot?.getAttribute("cx")).toBe("48");
    expect(svg.querySelector("[data-part='line']")).toBeNull();
    expect(svg.querySelector("[data-part='area']")).toBeNull();
  });

  it("empty 插槽:没有有效值时代替图形,占同样宽高", async () => {
    view = await mount(<Sparkline values={[null, Number.NaN]} empty="—" width={80} height={24} testId="spark" />);
    const node = view.host.querySelector<HTMLElement>("[data-test-id='spark']");
    expect(node?.tagName.toLowerCase()).toBe("span");
    expect(node?.dataset.part).toBe("sparkline-empty");
    expect(node?.textContent).toBe("—");
    expect(node?.style.width).toBe("80px");
    expect(node?.style.height).toBe("24px");
  });

  it("empty 插槽沿用读屏名:给了 aria-label 是 role=img,否则隐藏", async () => {
    view = await mount(<Sparkline values={[]} empty="—" aria-label="近 7 天趋势" testId="spark" />);
    const named = view.host.querySelector<HTMLElement>("[data-test-id='spark']");
    expect(named?.getAttribute("role")).toBe("img");
    expect(named?.getAttribute("aria-label")).toBe("近 7 天趋势");
    await view.unmount();
    view = await mount(<Sparkline values={[]} empty="—" testId="spark" />);
    const decorative = view.host.querySelector<HTMLElement>("[data-test-id='spark']");
    expect(decorative?.getAttribute("aria-hidden")).toBe("true");
    expect(decorative?.getAttribute("role")).toBeNull();
  });

  it("有有效值时 empty 不出现", async () => {
    const svg = await svgOf(<Sparkline values={[1, 2]} empty="—" testId="spark" />);
    expect(svg.tagName.toLowerCase()).toBe("svg");
  });
});

describe("Sparkline 缺口与范围", () => {
  it("null 与 NaN 一样是缺口:保留 x 位置,孤立点画圆点", () => {
    // 5 个点、宽 96:x 步长 23;下标 1 孤立(前后缺口),下标 3–4 是一段折线。
    const { line, dots } = sparklinePaths([null, 3, null, 1, 2], 96, 28);
    expect(dots).toEqual([{ x: 25, y: 2 }]);
    expect(line.match(/M/g)).toHaveLength(1);
    expect(line.startsWith("M71,26")).toBe(true);
  });

  it("domain 固定 y 范围:中间值落在中线,超出范围贴边", () => {
    const mid = sparklinePaths([50, 50], 100, 20, [0, 100]);
    expect(mid.line.startsWith("M2,10")).toBe(true);
    const clamped = sparklinePaths([150, -20], 100, 20, [0, 100]);
    expect(clamped.line.startsWith("M2,2")).toBe(true);
    expect(clamped.line.endsWith("98,18")).toBe(true);
  });

  it("domain 只给一端时另一端按数据", () => {
    // [0, 自动]:最大值 10 贴顶,5 在中线。
    const { line } = sparklinePaths([10, 5], 100, 20, [0, undefined]);
    expect(line.startsWith("M2,2")).toBe(true);
    expect(line.endsWith("98,10")).toBe(true);
  });
});

describe("Sparkline 色调", () => {
  it.each<[SparklineTone, string]>([
    ["neutral", "--ink-soft"],
    ["success", "--evergreen"],
    ["danger", "--signal"],
    ["accent", "--action"],
  ])("tone=%s → data-tone 与描边色", async (tone, token) => {
    const svg = await svgOf(<Sparkline values={[1, 2]} tone={tone} testId="spark" />);
    expect(svg.getAttribute("data-tone")).toBe(tone);
    expect(svg.querySelector("[data-part='line']")?.getAttribute("stroke")).toContain(token);
  });

  it("缺省 tone 为 neutral", async () => {
    const svg = await svgOf(<Sparkline values={[1, 2]} testId="spark" />);
    expect(svg.getAttribute("data-tone")).toBe("neutral");
  });
});

describe("Sparkline 无障碍与动效", () => {
  it("无 aria-label → 装饰图形,对读屏隐藏且不可聚焦", async () => {
    const svg = await svgOf(<Sparkline values={[1, 2]} testId="spark" />);
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("role")).toBeNull();
    expect(svg.getAttribute("focusable")).toBe("false");
  });

  it("有 aria-label → role=img + aria-label", async () => {
    const svg = await svgOf(<Sparkline values={[1, 2]} aria-label="近 7 日上升" testId="spark" />);
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toBe("近 7 日上升");
    expect(svg.getAttribute("aria-hidden")).toBeNull();
  });

  it("reduced motion → 线条不挂画线过渡", async () => {
    installReducedMotion(true);
    const svg = await svgOf(<Sparkline values={[1, 2, 3]} testId="spark" />);
    const line = svg.querySelector<SVGPathElement>("[data-part='line']");
    expect(line?.getAttribute("style") ?? "").not.toContain("stroke-dashoffset");
  });

  it("motion=none / MotionPolicy none → 静态显示;缺省挂画线过渡", async () => {
    installReducedMotion(false);
    const animated = await svgOf(<Sparkline values={[1, 2, 3]} testId="spark" />);
    expect(animated.querySelector("[data-part='line']")?.getAttribute("style") ?? "").toContain("stroke-dashoffset");
    await view?.unmount();
    const still = await svgOf(<Sparkline values={[1, 2, 3]} motion="none" testId="spark" />);
    expect(still.querySelector("[data-part='line']")?.getAttribute("style")).toBeNull();
    await view?.unmount();
    const policy = await svgOf(
      <MotionPolicy level="none">
        <Sparkline values={[1, 2, 3]} testId="spark" />
      </MotionPolicy>,
    );
    expect(policy.querySelector("[data-part='line']")?.getAttribute("style")).toBeNull();
  });
});
