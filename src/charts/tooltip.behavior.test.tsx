// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TOOLTIP_ESTIMATE, TOOLTIP_OFFSET } from "./geometry";
import { TOOLTIP_CLASS } from "../primitives/popover-timing";
import { ChartTooltip, ChartUnitCaption, createChartTooltipPosition, useChartTooltip, type ChartTooltipApi } from "./tooltip";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const CONTENT = { label: "2024-03", valueText: "1,200", unitLabel: "万元" };

function tooltipAt(x: number, y: number, containerWidth = 400) {
  const position = createChartTooltipPosition();
  position.set({ x, y });
  return <ChartTooltip content={CONTENT} position={position} containerWidth={containerWidth} containerHeight={240} testId="tip" />;
}

describe("ChartTooltip 夹紧", () => {
  it("在光标右下方偏移显示", async () => {
    view = await mount(tooltipAt(20, 20));
    const node = view.host.querySelector<HTMLElement>("[data-part='chart-tooltip']");
    expect(node?.getAttribute("role")).toBe("tooltip");
    expect(node?.style.left).toBe(`${20 + TOOLTIP_OFFSET}px`);
    expect(node?.style.top).toBe(`${20 + TOOLTIP_OFFSET}px`);
    expect(node?.textContent).toContain("1,200 万元");
    expect(node?.className).toContain("pointer-events-none");
  });

  it("与说明浮层同一套外观,testId 落在提示框上", async () => {
    view = await mount(tooltipAt(20, 20));
    const node = byTestId(view.host, "tip");
    expect(node.dataset.part).toBe("chart-tooltip");
    for (const cls of TOOLTIP_CLASS.split(" ")) expect(node.className.split(/\s+/)).toContain(cls);
    expect(node.className).toContain("shadow-raised");
  });

  it("靠右翻到光标左侧、靠下翻到上方,且不越出容器", async () => {
    view = await mount(tooltipAt(390, 230));
    const node = view.host.querySelector<HTMLElement>("[data-part='chart-tooltip']");
    expect(node?.style.left).toBe(`${390 - TOOLTIP_OFFSET - TOOLTIP_ESTIMATE.width}px`);
    expect(node?.style.top).toBe(`${230 - TOOLTIP_OFFSET - TOOLTIP_ESTIMATE.height}px`);
  });

  it("容器比提示框还窄时贴左边距", async () => {
    view = await mount(tooltipAt(50, 10, 100));
    expect(view.host.querySelector<HTMLElement>("[data-part='chart-tooltip']")?.style.left).toBe("4px");
  });

  it("无内容不渲染", async () => {
    view = await mount(<ChartTooltip content={null} position={createChartTooltipPosition()} containerWidth={400} containerHeight={240} />);
    expect(view.host.querySelector("[data-part='chart-tooltip']")).toBeNull();
  });
});

describe("useChartTooltip", () => {
  let api: ChartTooltipApi | null = null;
  let probeRenders = 0;
  function Probe({ generation }: { generation: string }) {
    probeRenders += 1;
    api = useChartTooltip(generation);
    return (
      <div ref={api.bindContainer} data-test-id="probe" data-active={api.activeIndex ?? "none"}>
        {api.content?.valueText ?? ""}
      </div>
    );
  }

  it("换代次(A→B→A)清空提示与高亮,不复活旧值", async () => {
    view = await mount(<Probe generation="A" />);
    await act(async () => api?.show({ clientX: 5, clientY: 5 }, { label: "一月", valueText: "10" }, 2));
    expect(byTestId(view.host, "probe").dataset.active).toBe("2");
    expect(byTestId(view.host, "probe").textContent).toBe("10");
    await view.rerender(<Probe generation="B" />);
    expect(byTestId(view.host, "probe").dataset.active).toBe("none");
    await view.rerender(<Probe generation="A" />);
    expect(byTestId(view.host, "probe").textContent).toBe("");
  });

  it("同一项上移动只更新坐标仓库,不重渲染宿主", async () => {
    view = await mount(<Probe generation="A" />);
    await act(async () => api?.show({ clientX: 5, clientY: 5 }, { label: "一月", valueText: "10" }, 1));
    const before = probeRenders;
    await act(async () => api?.show({ clientX: 30, clientY: 9 }, { label: "一月", valueText: "10" }, 1));
    expect(api?.position.get()).toEqual({ x: 30, y: 9 });
    expect(probeRenders).toBe(before);
    expect(byTestId(view.host, "probe").textContent).toBe("10");
    await act(async () => api?.show({ clientX: 30, clientY: 9 }, { label: "二月", valueText: "20" }, 2));
    expect(byTestId(view.host, "probe").dataset.active).toBe("2");
  });

  it("点在容器外收起", async () => {
    view = await mount(<Probe generation="A" />);
    await act(async () => api?.show({ clientX: 5, clientY: 5 }, { label: "一月", valueText: "10" }, 0, "touch"));
    expect(api?.source).toBe("touch");
    const probe = byTestId(view.host, "probe");
    await act(async () => {
      probe.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    });
    expect(byTestId(view.host, "probe").dataset.active).toBe("0");
    await act(async () => {
      document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    });
    expect(byTestId(view.host, "probe").dataset.active).toBe("none");
  });

  it("hide 清空", async () => {
    view = await mount(<Probe generation="A" />);
    await act(async () => api?.show({ clientX: 5, clientY: 5 }, { label: "一月", valueText: "10" }, 0));
    await act(async () => api?.hide());
    expect(byTestId(view.host, "probe").dataset.active).toBe("none");
  });
});

describe("ChartUnitCaption", () => {
  it("testId 落在标注上;无单位不渲染", async () => {
    view = await mount(<ChartUnitCaption unitLabel="万元" testId="unit" />);
    expect(byTestId(view.host, "unit").textContent).toBe("万元");
    await view.rerender(<ChartUnitCaption testId="unit" />);
    expect(view.host.querySelector("[data-test-id='unit']")).toBeNull();
  });
});
