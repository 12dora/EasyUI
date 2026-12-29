// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { URL as NodeURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_STATE_MS } from "../motion";
import { MotionPolicy, type MotionProp } from "../motion-policy";
import { KeyedCrossfade } from "./keyed-crossfade";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  installReducedMotion(false);
  await view?.unmount();
  view = null;
});

function fade(activeKey: string, motion?: MotionProp) {
  return (
    <KeyedCrossfade activeKey={activeKey} motion={motion} testId="x">
      {(key) => <p data-test-id={`layer-${key}`}>面板{key}</p>}
    </KeyedCrossfade>
  );
}

function layers(host: HTMLElement): HTMLElement[] {
  return Array.from(byTestId(host, "x").querySelectorAll<HTMLElement>("[data-part='keyed-crossfade-layer']"));
}

const FULL = MOTION_STATE_MS.in + 40;

describe("KeyedCrossfade 重叠交叉淡入淡出", () => {
  it("首屏只有一层且不播淡入", async () => {
    view = await mount(fade("A"));
    const [only] = layers(view.host);
    expect(layers(view.host)).toHaveLength(1);
    expect(only?.className).not.toContain("easy-keyed-crossfade-enter");
  });

  it("换 key 时新旧两层同时在场,旧层退场(隐藏、不可交互),播完卸载", async () => {
    view = await mount(fade("A"));
    await view.rerender(fade("B"));
    const both = layers(view.host);
    expect(both).toHaveLength(2);
    const old = byTestId(view.host, "layer-A").parentElement as HTMLElement;
    const next = byTestId(view.host, "layer-B").parentElement as HTMLElement;
    expect(old.dataset.exiting).toBe("true");
    expect(old.getAttribute("aria-hidden")).toBe("true");
    expect(old.className).toContain("easy-keyed-crossfade-exit");
    expect(next.dataset.exiting).toBeUndefined();
    expect(next.className).toContain("easy-keyed-crossfade-enter");
    await settle(FULL);
    expect(layers(view.host)).toHaveLength(1);
    expect(byTestId(view.host, "x").textContent).toBe("面板B");
  });

  it("带内边距的容器:新旧层同在内层舞台(同一定位原点),交叉期间舞台裁切,播完解除", async () => {
    const padded = (key: string) => (
      <KeyedCrossfade activeKey={key} className="p-4" testId="x">
        {(k) => <p data-test-id={`layer-${k}`}>面板{k}</p>}
      </KeyedCrossfade>
    );
    view = await mount(padded("A"));
    const outer = byTestId(view.host, "x");
    const stage = outer.querySelector<HTMLElement>("[data-part='keyed-crossfade-stage']");
    expect(outer.className).toContain("p-4");
    expect(stage?.className).toBe("easy-keyed-crossfade-stage");
    expect(stage?.parentElement).toBe(outer);
    expect(stage?.dataset.crossfading).toBeUndefined();
    await view.rerender(padded("B"));
    const old = byTestId(view.host, "layer-A").parentElement as HTMLElement;
    const next = byTestId(view.host, "layer-B").parentElement as HTMLElement;
    expect(old.parentElement).toBe(stage);
    expect(next.parentElement).toBe(stage);
    expect(old.className).toContain("easy-keyed-crossfade-exit");
    expect(stage?.dataset.crossfading).toBe("true");
    await settle(FULL);
    expect(stage?.dataset.crossfading).toBeUndefined();
  });

  it("A→B→A 中途回到 A:A 取回成当前层,B 退场后卸载", async () => {
    view = await mount(fade("A"));
    await view.rerender(fade("B"));
    await settle(MOTION_STATE_MS.in / 4);
    await view.rerender(fade("A"));
    const a = byTestId(view.host, "layer-A").parentElement as HTMLElement;
    expect(a.dataset.exiting).toBeUndefined();
    await settle(FULL);
    expect(layers(view.host)).toHaveLength(1);
    expect(byTestId(view.host, "x").textContent).toBe("面板A");
  });
});

describe("KeyedCrossfade 动效策略", () => {
  it("motion=none、级别 none、减少动态时只渲染新层", async () => {
    view = await mount(fade("A", "none"));
    await view.rerender(fade("B", "none"));
    expect(layers(view.host)).toHaveLength(1);
    expect(layers(view.host)[0]?.className).not.toContain("easy-keyed-crossfade-enter");
    await view.unmount();

    view = await mount(<MotionPolicy level="none">{fade("A")}</MotionPolicy>);
    await view.rerender(<MotionPolicy level="none">{fade("B")}</MotionPolicy>);
    expect(layers(view.host)).toHaveLength(1);
    expect(byTestId(view.host, "x").textContent).toBe("面板B");
    await view.unmount();

    installReducedMotion(true);
    view = await mount(fade("A"));
    await view.rerender(fade("B"));
    expect(layers(view.host)).toHaveLength(1);
    expect(byTestId(view.host, "x").textContent).toBe("面板B");
  });

  it("subtle 在层上写更短的内联时长,且更早卸载旧层", async () => {
    view = await mount(fade("A", "subtle"));
    await view.rerender(fade("B", "subtle"));
    const duration = parseFloat(layers(view.host)[0]?.style.transitionDuration ?? "");
    expect(duration).toBeGreaterThan(0);
    expect(duration).toBeLessThan(0.16);
    await settle(Math.round(duration * 1000) + 30);
    expect(layers(view.host)).toHaveLength(1);
  });
});

describe("KeyedCrossfade lockHeight 与退场定格", () => {
  // 宿主只按「当前数据」写 children(图表就是这样):旧 key 的层必须定格在退场前的内容。
  function locked(activeKey: string, data: string, lockHeight = true) {
    return (
      <KeyedCrossfade activeKey={activeKey} lockHeight={lockHeight} testId="x">
        {() => <p data-test-id={`frame-${data}`}>{data}</p>}
      </KeyedCrossfade>
    );
  }

  it("lockHeight:舞台是单格网格,新旧层同在一格(退场层不绝对定位),播完回到一层", async () => {
    view = await mount(locked("A", "甲"));
    const stage = byTestId(view.host, "x").querySelector<HTMLElement>("[data-part='keyed-crossfade-stage']");
    expect(stage?.dataset.lockHeight).toBe("true");
    expect(stage?.style.display).toBe("grid");
    await view.rerender(locked("B", "乙"));
    const [old, next] = layers(view.host);
    expect(old?.dataset.exiting).toBe("true");
    for (const layer of [old, next]) {
      expect(layer?.style.gridArea).toContain("1");
      expect(layer?.style.position).toBe("relative");
    }
    await settle(FULL);
    expect(layers(view.host)).toHaveLength(1);
  });

  it("退场层定格在退场前的内容,不拿新数据重画旧 key", async () => {
    view = await mount(locked("A", "甲", false));
    await view.rerender(locked("B", "乙", false));
    const [old, next] = layers(view.host);
    expect(old?.textContent).toBe("甲");
    expect(next?.textContent).toBe("乙");
    await view.rerender(locked("B", "丙", false));
    expect(layers(view.host)[0]?.textContent).toBe("甲");
    expect(layers(view.host)[1]?.textContent).toBe("丙");
  });

  it("theme.css:交叉期间只有不锁高的舞台才裁溢出", () => {
    const theme = readFileSync(new NodeURL("../theme.css", import.meta.url), "utf8");
    const rules = theme.match(/[^{}]*\[data-crossfading\][^{}]*\{[^}]*overflow[^}]*\}/g) ?? [];
    expect(rules).toHaveLength(1);
    expect(rules[0]).toContain(":not([data-lock-height])");
  });

  it("缺省不锁高:舞台不设网格", async () => {
    view = await mount(locked("A", "甲", false));
    const stage = byTestId(view.host, "x").querySelector<HTMLElement>("[data-part='keyed-crossfade-stage']");
    expect(stage?.dataset.lockHeight).toBeUndefined();
    expect(stage?.style.display).toBe("");
  });
});
