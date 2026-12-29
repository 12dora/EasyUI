// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";

import { MotionEntryScope, MotionPolicy } from "../motion-policy";
import { ProgressBar, StackBar } from "./progress-bar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  installReducedMotion(false);
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

describe("ProgressBar", () => {
  it("exposes progressbar semantics and the value slot with tabular numbers", async () => {
    view = await mount(<ProgressBar value={30} label="回款" valueLabel={({ percent }) => `${percent}%`} testId="p" motion="none" />);
    const track = view.host.querySelector('[role="progressbar"]');
    expect(track?.getAttribute("aria-valuenow")).toBe("30");
    expect(track?.getAttribute("aria-valuemax")).toBe("100");
    const value = view.host.querySelector('[data-part="value"]');
    expect(value?.textContent).toBe("30%");
    expect(value?.className).toContain("tabular-nums");
  });

  it("renders stacked segments with semantic tones and no animation under motion none", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <StackBar segments={[{ value: 40, tone: "success" }, { value: 10, tone: "danger" }]} />
      </MotionPolicy>,
    );
    const segs = [...view.host.querySelectorAll<HTMLElement>('[data-part="segment"]')];
    expect(segs.map((s) => s.dataset.tone)).toEqual(["success", "danger"]);
    expect(segs[0]?.style.width).toBe("40%");
    expect(segs[0]?.style.transform).toBe("scaleX(1)");
    expect(segs[0]?.style.transition).toBe("");
  });

  it("clamps out-of-range values", async () => {
    view = await mount(<ProgressBar value={250} motion="none" />);
    expect(view.host.querySelector<HTMLElement>('[data-part="segment"]')?.style.width).toBe("100%");
  });

  it("grows to full scale after the first frame when motion is on", async () => {
    view = await mount(<ProgressBar value={50} />);
    await settle(40);
    expect(view.host.querySelector<HTMLElement>('[data-part="segment"]')?.style.transform).toBe("scaleX(1)");
  });

  it.each([
    ["xs", "h-0.5"],
    ["sm", "h-1"],
    ["md", "h-1.5"],
    ["lg", "h-2"],
    [undefined, "h-2"],
  ] as const)("size %s renders the %s track", async (size, height) => {
    view = await mount(<ProgressBar value={40} size={size} motion="none" aria-label="进度" />);
    expect(view.host.querySelector('[data-part="track"]')?.className).toContain(height);
  });

  it("completeTone applies only once the value reaches max", async () => {
    view = await mount(<ProgressBar value={99} completeTone="success" motion="none" />);
    expect(view.host.querySelector('[data-part="segment"]')?.getAttribute("data-tone")).toBe("accent");
    await view.unmount();
    view = await mount(<ProgressBar value={8} max={8} tone="warning" completeTone="success" motion="none" />);
    expect(view.host.querySelector('[data-part="segment"]')?.getAttribute("data-tone")).toBe("success");
  });

  it("markers draw labelled threshold lines outside the progressbar node", async () => {
    view = await mount(
      <ProgressBar value={40} max={200} motion="none" aria-label="批量配额" testId="quota" markers={[{ value: 140, label: "批量配额线 70%", tone: "warning", key: "bulk" }, { value: 500, label: "越界" }]} />,
    );
    const marker = view.host.querySelector<HTMLElement>('[data-test-id="quota-marker-bulk"]');
    expect(marker?.getAttribute("role")).toBe("img");
    expect(marker?.getAttribute("aria-label")).toBe("批量配额线 70%");
    expect(marker?.getAttribute("title")).toBe("批量配额线 70%");
    expect(marker?.dataset.tone).toBe("warning");
    expect(marker?.style.left).toBe("70%");
    // 轨道(progressbar)的子节点对读屏是展示性的:线不能放在里面。
    expect(view.host.querySelector('[role="progressbar"] [data-part="progress-marker"]')).toBeNull();
    const markers = [...view.host.querySelectorAll<HTMLElement>('[data-part="progress-marker"]')];
    expect(markers.map((m) => m.style.left)).toEqual(["70%", "100%"]);
    expect(markers[1]?.dataset.tone).toBe("neutral");
  });

  it("without markers the track structure is unchanged", async () => {
    view = await mount(<ProgressBar value={40} motion="none" testId="p" markers={[]} />);
    expect(view.host.querySelector('[data-part="progress-track-frame"]')).toBeNull();
    expect(view.host.querySelector('[data-test-id="p"] > [data-part="track"]')).not.toBeNull();
  });
});

describe("ProgressBar value tween", () => {
  const segment = (host: HTMLElement) => host.querySelector<HTMLElement>('[data-part="segment"]');

  it("首次生长用 enter 档;之后数值变化改用 state 档过渡 transform,宽度立即到位", async () => {
    view = await mount(<ProgressBar value={10} testId="p" />);
    await settle(40);
    expect(segment(view.host)?.style.getPropertyValue("--easy-motion-duration")).toBe("0.3s");
    await view.rerender(<ProgressBar value={80} testId="p" />);
    const seg = segment(view.host);
    expect(seg?.style.width).toBe("80%");
    expect(seg?.style.transform).toBe("scaleX(1)");
    expect(seg?.style.transition).toContain("transform");
    expect(seg?.style.transition).not.toContain("width");
    expect(seg?.style.getPropertyValue("--easy-motion-duration")).toBe("0.16s");
  });

  it("MotionPolicy subtle 缩短补间时长", async () => {
    view = await mount(
      <MotionPolicy level="subtle">
        <ProgressBar value={10} />
      </MotionPolicy>,
    );
    await settle(40);
    await view.rerender(
      <MotionPolicy level="subtle">
        <ProgressBar value={60} />
      </MotionPolicy>,
    );
    expect(parseFloat(segment(view.host)?.style.getPropertyValue("--easy-motion-duration") ?? "")).toBeCloseTo(0.096, 3);
  });

  it("堆叠条:每段都补间,宽度各自立即到位", async () => {
    const stack = (a: number, b: number) => <StackBar segments={[{ value: a, tone: "success" }, { value: b, tone: "danger" }]} />;
    view = await mount(stack(40, 10));
    await settle(40);
    await view.rerender(stack(20, 30));
    const segs = [...view.host.querySelectorAll<HTMLElement>('[data-part="segment"]')];
    expect(segs.map((s) => s.style.width)).toEqual(["20%", "30%"]);
    expect(segs.every((s) => s.style.transition.includes("transform") && s.style.transform === "scaleX(1)")).toBe(true);
  });

  it("数值没变的重渲染不触发补间", async () => {
    view = await mount(<ProgressBar value={30} testId="p" />);
    await settle(40);
    await view.rerender(<ProgressBar value={30} label="回款" testId="p" />);
    expect(segment(view.host)?.style.getPropertyValue("--easy-motion-duration")).toBe("0.3s");
  });

  it("减少动态 / motion none:数值变化立即到位,没有过渡", async () => {
    installReducedMotion(true);
    view = await mount(<ProgressBar value={10} />);
    await view.rerender(<ProgressBar value={90} />);
    expect(segment(view.host)?.style.width).toBe("90%");
    expect(segment(view.host)?.style.transition).toBe("");
    expect(segment(view.host)?.style.transform).toBe("scaleX(1)");
    await view.unmount();
    installReducedMotion(false);
    view = await mount(<ProgressBar value={10} motion="none" />);
    await view.rerender(<ProgressBar value={90} motion="none" />);
    expect(segment(view.host)?.style.transition).toBe("");
  });

  it("不是首次挂载(MotionEntryScope entry=false)时没有生长,但数值变化仍补间", async () => {
    view = await mount(
      <MotionEntryScope entry={false}>
        <ProgressBar value={10} />
      </MotionEntryScope>,
    );
    expect(segment(view.host)?.style.transform).toBe("scaleX(1)");
    await view.rerender(
      <MotionEntryScope entry={false}>
        <ProgressBar value={70} />
      </MotionEntryScope>,
    );
    expect(segment(view.host)?.style.getPropertyValue("--easy-motion-duration")).toBe("0.16s");
  });

  it("缩到 0 的段:留退场层收起到 scaleX(0),过一阵后移除;布局宽度立即为 0", async () => {
    const stack = (a: number) => <StackBar segments={[{ key: "a", value: a, tone: "success" }, { key: "b", value: 10, tone: "danger" }]} />;
    view = await mount(stack(40));
    await settle(40);
    await view.rerender(stack(0));
    const ghost = view.host.querySelector<HTMLElement>('[data-part="segment-ghost"]');
    expect(ghost?.style.transform).toBe("scaleX(0)");
    expect(ghost?.style.left).toBe("0%");
    expect(ghost?.style.width).toBe("40%");
    expect(ghost?.getAttribute("aria-hidden")).toBe("true");
    expect(view.host.querySelector<HTMLElement>('[data-part="segment"]')?.style.width).toBe("0%");
    await settle(300);
    expect(view.host.querySelector('[data-part="segment-ghost"]')).toBeNull();
  });

  it("有 key 的段被移除:退场层在它原来的位置,留下的段宽度不变", async () => {
    const stack = (keys: string[]) => (
      <StackBar segments={keys.map((key) => ({ key, value: 20, tone: key === "a" ? "success" : "danger" }))} />
    );
    view = await mount(stack(["a", "b"]));
    await settle(40);
    await view.rerender(stack(["b"]));
    expect(view.host.querySelector<HTMLElement>('[data-part="segment-ghost"]')?.dataset.tone).toBe("success");
    const segs = [...view.host.querySelectorAll<HTMLElement>('[data-part="segment"]')];
    expect(segs.map((seg) => seg.dataset.tone)).toEqual(["danger"]);
  });

  it("减少动态:缩到 0 立即消失,没有退场层", async () => {
    installReducedMotion(true);
    const stack = (a: number) => <StackBar segments={[{ key: "a", value: a }, { key: "b", value: 10 }]} />;
    view = await mount(stack(40));
    await view.rerender(stack(0));
    expect(view.host.querySelector('[data-part="segment-ghost"]')).toBeNull();
  });
});

describe("ProgressBar 不确定态与进行中", () => {
  const track = (host: HTMLElement) => host.querySelector<HTMLElement>('[data-part="track"]')!;
  const runner = (host: HTMLElement) => host.querySelector<HTMLElement>('[data-part="indeterminate"]');
  const sheen = (host: HTMLElement) => host.querySelector<HTMLElement>('[data-part="sheen"]');

  it("indeterminate:没有 aria-valuenow,轨道标 data-indeterminate,有动效时游动条带动画类", async () => {
    view = await mount(<ProgressBar indeterminate aria-label="扫描" />);
    const el = track(view.host);
    expect(el.getAttribute("role")).toBe("progressbar");
    expect(el.hasAttribute("aria-valuenow")).toBe(false);
    expect(el.getAttribute("aria-valuemax")).toBe("100");
    expect(el.dataset.indeterminate).toBe("true");
    expect(runner(view.host)?.className).toContain("easy-progress-runner");
    expect(runner(view.host)?.style.opacity).toBe("");
    expect(runner(view.host)?.getAttribute("aria-hidden")).toBe("true");
  });

  it("indeterminate + 已填部分:已填照画,游动条同色叠在轨道上", async () => {
    view = await mount(<ProgressBar indeterminate value={75} max={100} tone="success" />);
    expect(view.host.querySelector<HTMLElement>('[data-part="segment"]')?.style.width).toBe("75%");
    expect(track(view.host).hasAttribute("aria-valuenow")).toBe(false);
    expect(runner(view.host)?.style.backgroundColor).toBe(view.host.querySelector<HTMLElement>('[data-part="segment"]')?.style.backgroundColor);
  });

  it("减少动态 / motion none:没有游动动画,无已填时停一段静态三分之一条,有已填时只画已填", async () => {
    installReducedMotion(true);
    view = await mount(<ProgressBar indeterminate />);
    expect(runner(view.host)).not.toBeNull();
    expect(runner(view.host)?.className).not.toContain("easy-progress-runner");
    expect(runner(view.host)?.style.width).toBe("35%");
    // 静止的游动条要看得出不是真实进度:低透明度。
    expect(runner(view.host)?.style.opacity).toBe("0.35");
    await view.unmount();
    view = await mount(<ProgressBar indeterminate value={50} />);
    expect(runner(view.host)).toBeNull();
    await view.unmount();
    installReducedMotion(false);
    view = await mount(<ProgressBar indeterminate motion="none" />);
    expect(runner(view.host)?.className).not.toContain("easy-progress-runner");
  });

  it("active:已填部分上有柔光;满值 / 未 active / 不确定态 / 无动效时没有", async () => {
    view = await mount(<ProgressBar value={40} active />);
    await settle(40);
    expect(sheen(view.host)).not.toBeNull();
    expect(sheen(view.host)?.style.transform).toBe("scaleX(0.4)");
    expect(sheen(view.host)?.querySelector(".easy-progress-sheen")).not.toBeNull();
    await view.rerender(<ProgressBar value={100} active />);
    expect(sheen(view.host)).toBeNull();
    await view.rerender(<ProgressBar value={40} />);
    expect(sheen(view.host)).toBeNull();
    await view.rerender(<ProgressBar value={40} active indeterminate />);
    expect(sheen(view.host)).toBeNull();
    await view.rerender(<ProgressBar value={40} active motion="none" />);
    expect(sheen(view.host)).toBeNull();
    await view.unmount();
    installReducedMotion(true);
    view = await mount(<ProgressBar value={40} active />);
    expect(sheen(view.host)).toBeNull();
  });

  it("柔光层与已填部分同步补间(同一套 transform 过渡)", async () => {
    view = await mount(<ProgressBar value={20} active />);
    await settle(40);
    await view.rerender(<ProgressBar value={60} active />);
    expect(sheen(view.host)?.style.transform).toBe("scaleX(0.6)");
    expect(sheen(view.host)?.style.transition).toContain("transform");
  });
});

describe("ProgressBar 流式补间 tween=stream", () => {
  const segment = (host: HTMLElement) => host.querySelector<HTMLElement>('[data-part="segment"]')!;

  it("段整轨宽叠放,按 scaleX 补间:线性、约 0.9 s,从当前画面位置接着走(没有反向变换那一帧)", async () => {
    view = await mount(<ProgressBar value={10} tween="stream" />);
    await settle(40);
    expect(segment(view.host).style.transform).toBe("translateX(0%) scaleX(0.1)");
    expect(segment(view.host).style.transition).toBe("transform 0.9s linear");
    await view.rerender(<ProgressBar value={55} tween="stream" />);
    expect(segment(view.host).style.transform).toBe("translateX(0%) scaleX(0.55)");
    expect(segment(view.host).style.transition).toBe("transform 0.9s linear");
    expect(segment(view.host).className).toContain("w-full");
  });

  it("首次出现直接在目标位置(流式数据不重播生长)", async () => {
    view = await mount(<ProgressBar value={30} tween="stream" />);
    expect(segment(view.host).style.transform).toBe("translateX(0%) scaleX(0.3)");
  });

  it("堆叠:后一段按起点平移", async () => {
    view = await mount(<StackBar tween="stream" segments={[{ value: 40, tone: "success" }, { value: 20, tone: "danger" }]} />);
    const segs = [...view.host.querySelectorAll<HTMLElement>('[data-part="segment"]')];
    expect(segs.map((s) => s.style.transform)).toEqual(["translateX(0%) scaleX(0.4)", "translateX(40%) scaleX(0.2)"]);
  });

  it("减少动态 / motion none:立即到位,没有过渡", async () => {
    installReducedMotion(true);
    view = await mount(<ProgressBar value={10} tween="stream" />);
    await view.rerender(<ProgressBar value={90} tween="stream" />);
    expect(segment(view.host).style.transition).toBe("");
    expect(segment(view.host).style.transform).toBe("translateX(0%) scaleX(0.9)");
  });

  it("流式 + active:柔光同样线性补间", async () => {
    view = await mount(<ProgressBar value={25} tween="stream" active />);
    const sheen = view.host.querySelector<HTMLElement>('[data-part="sheen"]');
    expect(sheen?.style.transform).toBe("scaleX(0.25)");
    expect(sheen?.style.transition).toBe("transform 0.9s linear");
  });

  it("不传 tween 时与原来一致:布局宽度立即到位,state 档过渡", async () => {
    view = await mount(<ProgressBar value={10} />);
    await settle(40);
    await view.rerender(<ProgressBar value={70} />);
    expect(segment(view.host).style.width).toBe("70%");
    expect(segment(view.host).style.transition).not.toContain("linear");
  });
});

describe("ProgressBar showPercent", () => {
  const value = (host: HTMLElement) => host.querySelector<HTMLElement>('[data-part="value"]');

  it("数值槽显示向下取整的百分比,等宽数字", async () => {
    view = await mount(<ProgressBar value={99.9} showPercent motion="none" />);
    expect(value(view.host)?.textContent).toBe("99%");
    expect(value(view.host)?.className).toContain("tabular-nums");
  });

  it("valueLabel 优先;indeterminate 时不显示", async () => {
    view = await mount(<ProgressBar value={30} showPercent valueLabel="3 / 10" motion="none" />);
    expect(value(view.host)?.textContent).toBe("3 / 10");
    await view.rerender(<ProgressBar value={30} showPercent indeterminate motion="none" />);
    expect(value(view.host)).toBeNull();
  });

  it("按 max 折算并夹紧", async () => {
    view = await mount(<ProgressBar value={3} max={4} showPercent motion="none" />);
    expect(value(view.host)?.textContent).toBe("75%");
    await view.rerender(<ProgressBar value={9} max={4} showPercent motion="none" />);
    expect(value(view.host)?.textContent).toBe("100%");
  });
});
