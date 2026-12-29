// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ChartCard } from "./chart-card";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const LABELS = { empty: "暂无数据", error: "加载失败", retry: "重试" };

function body(host: ParentNode): HTMLElement {
  const el = host.querySelector<HTMLElement>('[data-part="chart-card-body"]');
  if (!el) throw new Error("missing body");
  return el;
}

describe("ChartCard", () => {
  it("renders children at the default height when ready", async () => {
    view = await mount(<ChartCard title="销售趋势" labels={LABELS} testId="c"><div data-test-id="chart" /></ChartCard>);
    expect(byTestId(view.host, "c").textContent).toContain("销售趋势");
    expect(body(view.host).dataset.state).toBe("ready");
    expect(body(view.host).style.height).toBe("240px");
    expect(byTestId(view.host, "chart")).toBeTruthy();
  });

  it("labels the section by its h3 title", async () => {
    view = await mount(<ChartCard title="销售趋势" labels={LABELS} testId="c">x</ChartCard>);
    const section = byTestId(view.host, "c");
    expect(section.tagName).toBe("SECTION");
    const id = section.getAttribute("aria-labelledby") ?? "";
    expect(id).not.toBe("");
    const label = view.host.ownerDocument.getElementById(id);
    expect(label?.textContent).toBe("销售趋势");
    expect(label?.closest("h3")).toBeTruthy();
  });

  it("keeps the same height while loading and hides children", async () => {
    view = await mount(<ChartCard title="t" labels={LABELS} loading height={300}><div data-test-id="chart" /></ChartCard>);
    const el = body(view.host);
    expect(el.dataset.state).toBe("loading");
    expect(el.style.height).toBe("300px");
    expect(el.getAttribute("aria-busy")).toBe("true");
    expect(el.querySelector(".animate-shimmer")).toBeTruthy();
    expect(view.host.querySelector('[data-test-id="chart"]')).toBeNull();
  });

  it("shows error with retry only when onRetry is given", async () => {
    const onRetry = vi.fn();
    view = await mount(<ChartCard title="t" labels={LABELS} error onRetry={onRetry}>x</ChartCard>);
    expect(body(view.host).dataset.state).toBe("error");
    const button = view.host.querySelector("button");
    expect(button?.textContent).toBe("重试");
    if (button) await click(button);
    expect(onRetry).toHaveBeenCalledTimes(1);
    await view.unmount();
    view = await mount(<ChartCard title="t" labels={LABELS} error>x</ChartCard>);
    expect(view.host.querySelector("button")).toBeNull();
    expect(view.host.textContent).toContain("加载失败");
  });

  it("shows the chart illustration when empty", async () => {
    view = await mount(<ChartCard title="t" labels={LABELS} empty actions={<span data-test-id="act" />}>x</ChartCard>);
    expect(body(view.host).dataset.state).toBe("empty");
    expect(view.host.querySelector('[data-illustration-kind="chart"]')).toBeTruthy();
    expect(byTestId(view.host, "act")).toBeTruthy();
  });

  it("空 / 错误态由 EmptyState 自己居中(宿主不再靠 className 补)", async () => {
    view = await mount(<ChartCard title="t" labels={LABELS} empty>x</ChartCard>);
    const empty = view.host.querySelector<HTMLElement>("[data-empty-state-kind]")!;
    expect(empty.getAttribute("data-align")).toBe("center");
    expect(empty.className.split(/\s+/)).not.toContain("items-center");
  });

  it("below:图区下方的明细区,不受图区三态影响;footer 各状态都显示", async () => {
    const card = (loading: boolean) => (
      <ChartCard
        title="t"
        labels={LABELS}
        loading={loading}
        testId="c"
        below={<table data-test-id="detail" />}
        footer={<span>数据来源:订单库</span>}
      >
        <div data-test-id="chart" />
      </ChartCard>
    );
    view = await mount(card(true));
    const below = byTestId(view.host, "c-below");
    expect(below.dataset.part).toBe("chart-card-below");
    expect(below.querySelector("[data-test-id='detail']")).toBeTruthy();
    expect(below.closest("[data-part='chart-card-body']")).toBeNull();
    expect(byTestId(view.host, "c-footer").textContent).toBe("数据来源:订单库");
    expect(byTestId(view.host, "c-footer").closest("[data-part='card-footer']")).toBeTruthy();
    expect(byTestId(view.host, "c-body").dataset.state).toBe("loading");
    await view.rerender(card(false));
    expect(byTestId(view.host, "c-body").dataset.state).toBe("ready");
    expect(byTestId(view.host, "detail")).toBeTruthy();
  });

  it("不给 below / footer 时不占位", async () => {
    view = await mount(<ChartCard title="t" labels={LABELS} testId="c">x</ChartCard>);
    expect(view.host.querySelector("[data-part='chart-card-below']")).toBeNull();
    expect(view.host.querySelector("[data-part='card-footer']")).toBeNull();
  });

  it("locale=en 取英文文案;重试按钮带 testId", async () => {
    view = await mount(<ChartCard title="t" locale="en" error onRetry={() => undefined} testId="c">x</ChartCard>);
    expect(view.host.textContent).toContain("Failed to load");
    expect(byTestId(view.host, "c-retry").textContent).toBe("Retry");
  });
});
