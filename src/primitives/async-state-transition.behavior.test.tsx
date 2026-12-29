// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_STATE_MS } from "../motion";
import { MotionPolicy } from "../motion-policy";
import { AsyncStateTransition, asyncStateTimings, type AsyncSurfaceState } from "./async-state-transition";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  installReducedMotion(false);
  await view?.unmount();
  view = null;
});

function surface(state: AsyncSurfaceState, motion?: "none" | "subtle") {
  return (
    <AsyncStateTransition state={state} loading="加载中" ready="数据" empty="暂无数据" error="加载失败" motion={motion} testId="s" />
  );
}

describe("asyncStateTimings", () => {
  it("matches MOTION_STATE_MS at the default 0.16s state duration", () => {
    expect(asyncStateTimings(0.16)).toEqual({ in: MOTION_STATE_MS.in, out: MOTION_STATE_MS.out });
  });
});

describe("AsyncStateTransition motion", () => {
  it("crossfades by default without inline timing", async () => {
    view = await mount(surface("loading"));
    await view.rerender(surface("ready"));
    const el = byTestId(view.host, "s");
    expect(el.dataset.asyncPhase).toBe("out");
    expect(el.style.transitionDuration).toBe("");
    await settle(MOTION_STATE_MS.out + MOTION_STATE_MS.in + 40);
    expect(el.dataset.asyncState).toBe("ready");
    expect(el.dataset.asyncPhase).toBe("steady");
  });

  it("switches immediately for motion none, level none and reduced motion", async () => {
    view = await mount(surface("loading", "none"));
    await view.rerender(surface("ready", "none"));
    expect(byTestId(view.host, "s").dataset.asyncState).toBe("ready");
    await view.unmount();
    view = await mount(<MotionPolicy level="none">{surface("loading")}</MotionPolicy>);
    await view.rerender(<MotionPolicy level="none">{surface("empty")}</MotionPolicy>);
    expect(byTestId(view.host, "s").dataset.asyncState).toBe("empty");
    await view.unmount();
    installReducedMotion(true);
    view = await mount(surface("loading"));
    await view.rerender(surface("ready"));
    expect(byTestId(view.host, "s").dataset.asyncPhase).toBe("steady");
    expect(byTestId(view.host, "s").textContent).toBe("数据");
  });

  it("settles on the still-displayed state when interrupted mid-exit (A→B→A)", async () => {
    view = await mount(surface("loading"));
    await view.rerender(surface("ready"));
    await settle(MOTION_STATE_MS.out / 2);
    await view.rerender(surface("loading"));
    const el = byTestId(view.host, "s");
    expect(el.dataset.asyncPhase).toBe("steady");
    await settle(MOTION_STATE_MS.out + MOTION_STATE_MS.in + 40);
    expect(el.dataset.asyncState).toBe("loading");
    expect(el.dataset.asyncPhase).toBe("steady");
  });

  it("applies the shorter subtle duration inline", async () => {
    view = await mount(surface("loading", "subtle"));
    const el = byTestId(view.host, "s");
    expect(el.style.transitionDuration).not.toBe("");
    expect(parseFloat(el.style.transitionDuration)).toBeLessThan(0.16);
  });

  it("error 是同一淡入淡出里的一个状态:失败 → 重试 → 数据都先出后入", async () => {
    view = await mount(surface("loading"));
    await view.rerender(surface("error"));
    const el = byTestId(view.host, "s");
    expect(el.dataset.asyncPhase).toBe("out");
    await settle(MOTION_STATE_MS.out + MOTION_STATE_MS.in + 40);
    expect(el.dataset.asyncState).toBe("error");
    expect(el.textContent).toBe("加载失败");
    await view.rerender(surface("ready"));
    expect(el.dataset.asyncPhase).toBe("out");
    await settle(MOTION_STATE_MS.out + MOTION_STATE_MS.in + 40);
    expect(el.textContent).toBe("数据");
  });

  it("未传 error 插槽时 error 状态不画内容", async () => {
    view = await mount(<AsyncStateTransition state="error" loading="加载中" ready="数据" motion="none" testId="s" />);
    expect(byTestId(view.host, "s").textContent).toBe("");
  });

  describe("淡出层", () => {
    const withButton = (state: AsyncSurfaceState) => (
      <div tabIndex={-1} data-test-id="outer">
        <AsyncStateTransition state={state} loading={<button type="button" data-test-id="act">重试</button>} ready="数据" testId="s" />
      </div>
    );
    const bare = (state: AsyncSurfaceState) => (
      <AsyncStateTransition state={state} loading={<button type="button" data-test-id="act">重试</button>} ready="数据" testId="s" />
    );

    it("状态一变,旧内容立即 inert + aria-hidden;淡入阶段与稳定后恢复", async () => {
      view = await mount(bare("loading"));
      const el = byTestId(view.host, "s");
      expect(el.hasAttribute("inert")).toBe(false);
      await view.rerender(bare("ready"));
      expect(el.dataset.asyncPhase).toBe("out");
      expect(el.hasAttribute("inert")).toBe(true);
      expect(el.getAttribute("aria-hidden")).toBe("true");
      await settle(MOTION_STATE_MS.out + MOTION_STATE_MS.in + 40);
      expect(el.hasAttribute("inert")).toBe(false);
      expect(el.hasAttribute("aria-hidden")).toBe(false);
    });

    it("焦点在旧内容里:交给最近的可聚焦祖先", async () => {
      view = await mount(withButton("loading"));
      byTestId(view.host, "act").focus();
      expect(document.activeElement).toBe(byTestId(view.host, "act"));
      await view.rerender(withButton("ready"));
      expect(document.activeElement).toBe(byTestId(view.host, "outer"));
    });

    it("没有可聚焦祖先:失焦,不留在不可交互的旧内容里", async () => {
      view = await mount(bare("loading"));
      byTestId(view.host, "act").focus();
      await view.rerender(bare("ready"));
      expect(byTestId(view.host, "s").contains(document.activeElement)).toBe(false);
    });

    it("新旧插槽是同一个元素:不 inert、不交出焦点(表单原地保留)", async () => {
      const form = <input data-test-id="f" />;
      const same = (state: AsyncSurfaceState) => <AsyncStateTransition state={state} loading="加载中" ready={form} empty={form} testId="s" />;
      view = await mount(same("ready"));
      byTestId(view.host, "f").focus();
      await view.rerender(same("empty"));
      expect(byTestId(view.host, "s").dataset.asyncState).toBe("ready");
      expect(byTestId(view.host, "s").hasAttribute("inert")).toBe(false);
      expect(byTestId(view.host, "s").hasAttribute("aria-hidden")).toBe(false);
      expect(document.activeElement).toBe(byTestId(view.host, "f"));
    });

    it("减少动态:没有淡出阶段,也不加 inert", async () => {
      installReducedMotion(true);
      view = await mount(bare("loading"));
      await view.rerender(bare("ready"));
      expect(byTestId(view.host, "s").hasAttribute("inert")).toBe(false);
      expect(byTestId(view.host, "s").textContent).toBe("数据");
    });
  });
});
