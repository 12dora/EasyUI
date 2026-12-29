// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CHART_TOKENS } from "../chart-theme";
import { UiLocaleProvider } from "../ui-locale";
import { HeatmapChart, heatmapLevel, type HeatmapCell } from "./heatmap-chart";
import { heatmapNextIndex } from "./heatmap-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const ROWS = ["一", "二", "三"];
const CELLS: HeatmapCell[] = [
  { row: 0, col: 1, value: 100 },
  { row: 1, col: 2, value: 1 },
  { row: 2, col: 3, value: 50 },
  { row: 9, col: 0, value: 999 },
];

const root = (): HTMLElement => byTestId((view as MountedView).host, "heat");
const cellEls = (): HTMLElement[] => [...root().querySelectorAll<HTMLElement>("[data-part='heatmap-cell']")];
const cellAt = (row: number, col: number): HTMLElement => cellEls().find((cell) => cell.dataset.row === String(row) && cell.dataset.col === String(col)) as HTMLElement;
const tooltipText = (): string | null => root().querySelector("[data-part='chart-tooltip']")?.textContent ?? null;

async function pointer(element: Element, type = "pointermove"): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: 30, clientY: 30 }));
  });
}

async function key(element: Element, name: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });
}

async function touch(element: Element, type: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "touch", clientX: 30, clientY: 30 }));
  });
}

describe("heatmapLevel", () => {
  it("0 与无效值为中性档,正值 1…steps,最大值最深", () => {
    expect(heatmapLevel(0, 100, 7)).toBe(0);
    expect(heatmapLevel(-3, 100, 7)).toBe(0);
    expect(heatmapLevel(Number.NaN, 100, 7)).toBe(0);
    expect(heatmapLevel(10, 100, Number.NaN)).toBe(0);
    expect(heatmapLevel(10, 100, Number.POSITIVE_INFINITY)).toBe(0);
    expect(heatmapLevel(0.001, 100, 7)).toBe(1);
    expect(heatmapLevel(50, 100, 7)).toBe(4);
    expect(heatmapLevel(100, 100, 7)).toBe(7);
    expect(heatmapLevel(5, 5, 3)).toBe(3);
  });
});

describe("heatmapNextIndex", () => {
  it("方向键按行列移动,不循环;首尾键", () => {
    expect(heatmapNextIndex("ArrowRight", null, 3, 4)).toBe(0);
    expect(heatmapNextIndex("ArrowLeft", null, 3, 4)).toBe(11);
    expect(heatmapNextIndex("ArrowRight", 3, 3, 4)).toBe(3);
    expect(heatmapNextIndex("ArrowDown", 1, 3, 4)).toBe(5);
    expect(heatmapNextIndex("ArrowDown", 9, 3, 4)).toBe(9);
    expect(heatmapNextIndex("ArrowUp", 5, 3, 4)).toBe(1);
    expect(heatmapNextIndex("Home", 5, 3, 4)).toBe(0);
    expect(heatmapNextIndex("End", 5, 3, 4)).toBe(11);
    expect(heatmapNextIndex("a", 5, 3, 4)).toBeNull();
    expect(heatmapNextIndex("ArrowRight", null, 0, 4)).toBeNull();
  });
});

describe("HeatmapChart", () => {
  it("画出 行 × 列 个格子,越界格子忽略,缺的格子为中性 0", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} testId="heat" />);
    expect(cellEls()).toHaveLength(18);
    expect(cellAt(0, 0).dataset.level).toBe("0");
    expect(cellAt(0, 0).className).toContain("bg-paper-deep");
    expect(cellAt(0, 0).style.background).toBe("");
    expect([...root().querySelectorAll("[data-part='heatmap-row-label']")].map((label) => label.textContent)).toEqual(ROWS);
  });

  it("色阶:最大值最深,正值至少最弱一档", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} testId="heat" />);
    const steps = CHART_TOKENS.sequential.length;
    expect(cellAt(0, 1).dataset.level).toBe(String(steps));
    expect(cellAt(1, 2).dataset.level).toBe("1");
    expect(cellAt(2, 3).dataset.level).toBe(String(heatmapLevel(50, 100, steps)));
  });

  it("列标签每 colTickStep 列写一个,可自定;缺省 24 列、步长 3", async () => {
    view = await mount(<HeatmapChart cells={[]} rowLabels={ROWS} testId="heat" />);
    const text = (): string[] => [...root().querySelectorAll("[data-part='heatmap-col-label']")].map((label) => label.textContent ?? "");
    expect(text()).toHaveLength(24);
    expect(text().filter(Boolean)).toEqual(["0", "3", "6", "9", "12", "15", "18", "21"]);
    await view.unmount();
    view = await mount(<HeatmapChart cells={[]} rowLabels={ROWS} cols={4} colTickStep={2} colLabels={["a", "b", "c", "d"]} testId="heat" />);
    expect(text()).toEqual(["a", "", "c", ""]);
  });

  it("悬停显示提示框(默认文字),离开收起,其余格子调暗", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} colLabels={["0", "1", "2", "3", "4", "5"]} testId="heat" />);
    expect(tooltipText()).toBeNull();
    await pointer(cellAt(0, 1));
    expect(tooltipText()).toContain("一 1");
    expect(tooltipText()).toContain("100");
    expect(cellAt(0, 0).style.opacity).not.toBe("1");
    expect(cellAt(0, 1).style.opacity).toBe("1");
    await pointer(byTestId(root(), "heat-grid"), "pointerout");
    expect(tooltipText()).toBeNull();
  });

  it("触屏:点按显示,手指抬起(pointerout)不收起", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} testId="heat" />);
    await touch(cellAt(0, 1), "pointerdown");
    expect(tooltipText()).toContain("100");
    await touch(byTestId(root(), "heat-grid"), "pointerout");
    expect(tooltipText()).toContain("100");
  });

  it("formatTooltip 决定标题与数值", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} formatTooltip={(cell) => ({ title: `周${ROWS[cell.row]} ${cell.col}:00`, value: `${cell.value} 分钟` })} testId="heat" />);
    await pointer(cellAt(2, 3));
    expect(tooltipText()).toContain("周三 3:00");
    expect(tooltipText()).toContain("50 分钟");
    await pointer(cellAt(2, 0));
    expect(tooltipText()).toContain("0 分钟");
  });
});

describe("HeatmapChart keyboard and legend", () => {
  it("键盘:聚焦网格后方向键逐格、Home / End、播报,失焦收起", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} summary="使用时段" testId="heat" />);
    const grid = byTestId(root(), "heat-grid");
    expect(grid.getAttribute("role")).toBe("img");
    expect(grid.getAttribute("aria-label")).toBe("使用时段");
    expect(grid.getAttribute("tabindex")).toBe("0");
    expect(root().querySelector(`#${CSS.escape(grid.getAttribute("aria-describedby") ?? "")}`)?.textContent).toBe("按方向键逐项查看");
    await key(grid, "ArrowRight");
    expect(tooltipText()).toContain("一 0");
    await key(grid, "ArrowRight");
    expect(tooltipText()).toContain("100");
    expect(root().querySelector("[data-part='chart-announce']")?.textContent).toContain("100");
    await key(grid, "ArrowDown");
    expect(tooltipText()).toContain("二 1");
    await key(grid, "End");
    expect(tooltipText()).toContain("三 5");
    await key(grid, "Home");
    expect(tooltipText()).toContain("一 0");
    await act(async () => {
      grid.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    expect(tooltipText()).toBeNull();
  });

  it("图例:缺省「少 / 多」,可自定或关闭;紧凑缺省不画", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} testId="heat" />);
    expect(byTestId(root(), "heat-legend").textContent).toBe("少多");
    expect(root().querySelectorAll("[data-part='heatmap-legend'] span.rounded-sm")).toHaveLength(CHART_TOKENS.sequential.length + 1);
    await view.unmount();
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} legend={{ less: "低", more: "高" }} testId="heat" />);
    expect(byTestId(root(), "heat-legend").textContent).toBe("低高");
    await view.unmount();
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} legend={false} testId="heat" />);
    expect(root().querySelector("[data-part='heatmap-legend']")).toBeNull();
    await view.unmount();
    view = await mount(
      <UiLocaleProvider locale="en">
        <HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} testId="heat" />
      </UiLocaleProvider>,
    );
    expect(byTestId(root(), "heat-legend").textContent).toBe("LessMore");
  });

  it("compact:格子更矮、缺省不画图例,显式 legend 才画", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} testId="heat" />);
    const normal = Number.parseFloat(cellAt(0, 0).style.height);
    await view.unmount();
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} compact testId="heat" />);
    expect(root().dataset.compact).toBe("true");
    expect(Number.parseFloat(cellAt(0, 0).style.height)).toBeLessThan(normal);
    expect(root().querySelector("[data-part='heatmap-legend']")).toBeNull();
    await view.unmount();
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} compact legend={{ less: "少", more: "多" }} testId="heat" />);
    expect(root().querySelector("[data-part='heatmap-legend']")).not.toBeNull();
  });
});

describe("HeatmapChart sizing", () => {
  it("height:行高按总高撑满并夹在 18–40px", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} height={400} testId="heat" />);
    expect(root().style.height).toBe("400px");
    expect(cellAt(0, 0).style.height).toBe("40px");
    await view.unmount();
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} height={40} testId="heat" />);
    expect(cellAt(0, 0).style.height).toBe("18px");
  });

  it("height 放不下所有行:网格在框内滚动,图例留在滚动区外", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} height={40} legend={{ less: "少", more: "多" }} testId="heat" />);
    const scroll = root().querySelector<HTMLElement>("[data-part='heatmap-scroll']") as HTMLElement;
    expect(root().style.height).toBe("40px");
    expect(scroll.className).toContain("overflow-auto");
    expect(scroll.className).toContain("min-h-0");
    expect(scroll.className).toContain("flex-1");
    expect(scroll.querySelector("[data-part='heatmap-grid']")).not.toBeNull();
    expect(scroll.querySelector("[data-part='heatmap-legend']")).toBeNull();
    expect(scroll.parentElement).toBe(root());
    expect(root().querySelector("[data-part='heatmap-legend']")?.parentElement).toBe(root());
  });

  it("焦点环内缩,不被滚动区裁掉", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={6} testId="heat" />);
    const grid = root().querySelector<HTMLElement>("[data-part='heatmap-grid']") as HTMLElement;
    expect(grid.className).toContain("focus-visible:-outline-offset-2");
    expect(grid.className).not.toContain("focus-visible:outline-offset-2");
  });

  it("cols 不是有限数时按缺省 24 列", async () => {
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={Number.NaN} testId="heat" />);
    expect(cellEls()).toHaveLength(ROWS.length * 24);
    await view.unmount();
    view = await mount(<HeatmapChart cells={CELLS} rowLabels={ROWS} cols={Number.POSITIVE_INFINITY} testId="heat" />);
    expect(cellEls()).toHaveLength(ROWS.length * 24);
  });
});
