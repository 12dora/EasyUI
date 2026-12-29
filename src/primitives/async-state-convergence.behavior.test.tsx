// @vitest-environment happy-dom
/**
 * 用户风险:状态在上一轮淡出 / 淡入还没播完时又变了(刷新 ready→loading→ready、失败后立刻重试成功),
 * 面板卡在 opacity 0 或停在过期内容上;宿主因此自写一份「总收敛到最新目标」的分叉。
 * 这里用假计时器逐毫秒推进,断言任何打断序列最后都停在最新目标的 steady。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_STATE_MS } from "../motion";
import { MotionPolicy } from "../motion-policy";
import { AsyncStateTransition, type AsyncSurfaceState } from "./async-state-transition";
import { KeyedCrossfade } from "./keyed-crossfade";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEXT: Record<AsyncSurfaceState, string> = { loading: "加载中", ready: "数据", empty: "暂无数据", error: "加载失败" };
const FULL = MOTION_STATE_MS.out + MOTION_STATE_MS.in;

let view: MountedView | null = null;
beforeEach(() => {
  installReducedMotion(false);
  vi.useFakeTimers();
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
  installReducedMotion(false);
});

function surface(state: AsyncSurfaceState, policy?: "none") {
  const node = (
    <AsyncStateTransition state={state} loading={TEXT.loading} ready={TEXT.ready} empty={TEXT.empty} error={TEXT.error} testId="s" />
  );
  return policy ? <MotionPolicy level={policy}>{node}</MotionPolicy> : node;
}

async function advance(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

function expectSettled(host: HTMLElement, state: AsyncSurfaceState) {
  const el = byTestId(host, "s");
  expect(el.dataset.asyncState).toBe(state);
  expect(el.dataset.asyncPhase).toBe("steady");
  expect(el.className).toContain("easy-async-state-steady");
  expect(el.textContent).toBe(TEXT[state]);
}

/** 依次切到 steps 里的状态,每步之间推进 gaps[i] 毫秒,最后推进足够长,断言收敛到最后一个状态。 */
async function runSequence(steps: AsyncSurfaceState[], gaps: number[], policy?: "none") {
  view = await mount(surface(steps[0], policy));
  for (let i = 1; i < steps.length; i += 1) {
    await view.rerender(surface(steps[i], policy));
    await advance(gaps[i - 1] ?? 0);
  }
  await advance(FULL * 2);
  expectSettled(view.host, steps[steps.length - 1]);
  await view.unmount();
  view = null;
}

describe("AsyncStateTransition 总收敛到最新目标", () => {
  it("ready→loading→ready 落在淡出窗口内:不停在透明,回到 ready steady", async () => {
    view = await mount(surface("ready"));
    await view.rerender(surface("loading"));
    expect(byTestId(view.host, "s").dataset.asyncPhase).toBe("out");
    await advance(MOTION_STATE_MS.out / 2);
    await view.rerender(surface("ready"));
    expect(byTestId(view.host, "s").dataset.asyncPhase).toBe("steady");
    await advance(FULL * 2);
    expectSettled(view.host, "ready");
  });

  it("ready→loading→ready 落在淡入窗口内:再淡出一次,回到 ready steady", async () => {
    view = await mount(surface("ready"));
    await view.rerender(surface("loading"));
    await advance(MOTION_STATE_MS.out + 1);
    expect(byTestId(view.host, "s").dataset.asyncPhase).toBe("in");
    await view.rerender(surface("ready"));
    expect(byTestId(view.host, "s").dataset.asyncPhase).toBe("out");
    await advance(FULL * 2);
    expectSettled(view.host, "ready");
  });

  it("loading→error→ready 连发:淡出一次后直接换成最新的 ready,不先画 error", async () => {
    view = await mount(surface("loading"));
    await view.rerender(surface("error"));
    await advance(MOTION_STATE_MS.out / 2);
    await view.rerender(surface("ready"));
    const el = byTestId(view.host, "s");
    expect(el.dataset.asyncPhase).toBe("out");
    expect(el.textContent).toBe(TEXT.loading);
    // 淡出不因目标再变而重新计时:从第一次变化起一个淡出时长后就换内容。
    await advance(MOTION_STATE_MS.out / 2 + 1);
    expect(el.dataset.asyncPhase).toBe("in");
    expect(el.textContent).toBe(TEXT.ready);
    await advance(MOTION_STATE_MS.in);
    expectSettled(view.host, "ready");
  });

  it("目标比淡出时长更快地连续变化:不会一直停在透明,一个淡出时长内换上当时最新的目标", async () => {
    view = await mount(surface("loading"));
    const el = byTestId(view.host, "s");
    const flaps = ["error", "ready", "error", "ready", "error", "ready"] as const;
    let swappedAt = -1;
    for (const [i, next] of flaps.entries()) {
      await view.rerender(surface(next));
      await advance(MOTION_STATE_MS.out / 3);
      if (swappedAt < 0 && el.dataset.asyncState !== "loading") swappedAt = i;
    }
    expect(swappedAt).toBeGreaterThanOrEqual(0);
    expect(swappedAt).toBeLessThanOrEqual(3);
    await advance(FULL * 2);
    expectSettled(view.host, "ready");
  });

  it("任意打断时机的往返序列都收敛(逐个偏移扫一遍淡出 + 淡入窗口)", async () => {
    const offsets = [0, 1, MOTION_STATE_MS.out - 1, MOTION_STATE_MS.out, MOTION_STATE_MS.out + 1, FULL - 1, FULL];
    for (const gap of offsets) {
      await runSequence(["ready", "loading", "ready"], [gap]);
      await runSequence(["ready", "loading", "ready", "loading", "ready"], [gap, gap, gap]);
      await runSequence(["loading", "error", "loading", "ready"], [gap, 0, gap]);
      await runSequence(["loading", "ready", "empty"], [gap]);
    }
  });

  it("减少动态与 MotionPolicy none:每一步同一次渲染就换成目标,始终 steady", async () => {
    for (const policy of ["reduced", "none"] as const) {
      installReducedMotion(policy === "reduced");
      const level = policy === "none" ? "none" : undefined;
      view = await mount(surface("ready", level));
      for (const next of ["loading", "ready", "loading", "error", "ready"] as const) {
        await view.rerender(surface(next, level));
        expectSettled(view.host, next);
      }
      await view.unmount();
      view = null;
      await runSequence(["ready", "loading", "ready"], [1], level);
    }
  });

  it("动效在途中被关掉:立即停在最新目标,之后再开也不补播", async () => {
    view = await mount(surface("ready"));
    await view.rerender(surface("loading"));
    await advance(MOTION_STATE_MS.out / 2);
    await view.rerender(surface("loading", "none"));
    expectSettled(view.host, "loading");
    await view.rerender(surface("loading"));
    expectSettled(view.host, "loading");
    await advance(FULL * 2);
    expectSettled(view.host, "loading");
  });
});

describe("淡出计时器到点与新目标同一次渲染落地", () => {
  let setState: (state: AsyncSurfaceState) => void = () => undefined;
  function Harness() {
    const [state, set] = useState<AsyncSurfaceState>("ready");
    setState = set;
    return <AsyncStateTransition state={state} loading="骨架" ready={state === "ready" ? "新" : "旧"} empty="空" testId="s" />;
  }

  it("换上的是已过期的目标时重新排一轮淡出,最终停在最新目标", async () => {
    view = await mount(<Harness />);
    await act(async () => setState("loading"));
    const el = byTestId(view.host, "s");
    expect(el.dataset.asyncPhase).toBe("out");
    // 淡出计时器到点(换上 loading)与数据到达(ready)合进同一次渲染。
    await act(async () => {
      vi.advanceTimersByTime(MOTION_STATE_MS.out);
      setState("ready");
    });
    await advance(FULL * 3);
    expect(el.dataset.asyncState).toBe("ready");
    expect(el.dataset.asyncPhase).toBe("steady");
    expect(el.textContent).toBe("新");
  });
});

describe("淡出期间定格旧内容", () => {
  /** 宿主把同一个数据驱动的视图传给 ready 与 empty(零行 ↔ 有行刷新不重挂载)。 */
  function records(rows: readonly string[]) {
    const view = <div>{rows.length === 0 ? "无记录" : rows.join(",")}</div>;
    return <AsyncStateTransition state={rows.length === 0 ? "empty" : "ready"} loading="加载中" ready={view} empty={view} testId="s" />;
  }

  it("empty → ready 刷新:淡出层仍是旧的空内容,新行只在淡入阶段出现", async () => {
    view = await mount(records([]));
    await view.rerender(records(["甲", "乙"]));
    const el = byTestId(view.host, "s");
    expect(el.dataset.asyncState).toBe("empty");
    expect(el.dataset.asyncPhase).toBe("out");
    expect(el.textContent).toBe("无记录");
    // 淡出途中同一状态的数据再刷新,淡出层也不跟着变。
    await view.rerender(records(["甲", "乙", "丙"]));
    await advance(MOTION_STATE_MS.out - 1);
    expect(el.textContent).toBe("无记录");
    await advance(1);
    expect(el.dataset.asyncPhase).toBe("in");
    expect(el.textContent).toBe("甲,乙,丙");
    await advance(MOTION_STATE_MS.in);
    expect(el.dataset.asyncPhase).toBe("steady");
    expect(el.textContent).toBe("甲,乙,丙");
  });

  it("同一状态内的数据更新直接替换;减少动态时立即显示新内容", async () => {
    view = await mount(records(["甲"]));
    await view.rerender(records(["甲", "乙"]));
    expect(byTestId(view.host, "s").textContent).toBe("甲,乙");
    await view.unmount();
    installReducedMotion(true);
    view = await mount(records([]));
    await view.rerender(records(["甲"]));
    expect(byTestId(view.host, "s").textContent).toBe("甲");
  });
});

describe("按 key 换内容:KeyedCrossfade 包 AsyncStateTransition", () => {
  function tabs(tab: string, state: AsyncSurfaceState) {
    return (
      <KeyedCrossfade activeKey={tab} testId="k">
        {(key) => (
          <AsyncStateTransition state={state} loading={`${key}加载中`} ready={`${key}数据`} testId={`s-${key}`} />
        )}
      </KeyedCrossfade>
    );
  }

  it("ready 时换 key:旧层定格在旧内容淡出,新层带自己的状态淡入,播完只剩新层并收敛", async () => {
    view = await mount(tabs("甲", "ready"));
    await view.rerender(tabs("乙", "loading"));
    const layers = view.host.querySelectorAll<HTMLElement>("[data-part=keyed-crossfade-layer]");
    expect(layers).toHaveLength(2);
    expect(byTestId(view.host, "s-甲").textContent).toBe("甲数据");
    expect(byTestId(view.host, "s-乙").textContent).toBe("乙加载中");
    await view.rerender(tabs("乙", "ready"));
    // 退场层不拿新数据重画。
    expect(byTestId(view.host, "s-甲").textContent).toBe("甲数据");
    await advance(FULL * 2);
    expect(view.host.querySelectorAll("[data-part=keyed-crossfade-layer]")).toHaveLength(1);
    expect(byTestId(view.host, "s-乙").dataset.asyncPhase).toBe("steady");
    expect(byTestId(view.host, "s-乙").textContent).toBe("乙数据");
  });
});
