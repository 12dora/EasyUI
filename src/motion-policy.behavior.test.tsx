// @vitest-environment happy-dom
/**
 * 用户风险:动效策略解析错层级(打印 / 考试页仍在动、系统开了减少动态还在动、
 * 数据刷新重播入场动画),或自定义预设注册后不生效。
 */
import { StrictMode } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "./enterprise/behavior-test-utils";
import { DURATION, EASE_OUT_PAPER } from "./motion";
import {
  MOTION_PRESETS,
  MotionPolicy,
  motionDelayMs,
  motionStyle,
  registerMotionPreset,
  resolveMotionSpec,
  useEntryOnce,
  useMotion,
  useMotionLevel,
  type MotionCategory,
  type MotionPresetTable,
  type MotionProp,
  type MotionSpec,
} from "./motion-policy";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
let view: MountedView | null = null;

beforeEach(() => {
  view = null;
});

afterEach(async () => {
  await view?.unmount();
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as Record<string, unknown>).matchMedia;
});

function Probe({ category = "enter", motion }: { category?: MotionCategory; motion?: MotionProp }) {
  const spec = useMotion(category, motion);
  return <output data-part="probe">{JSON.stringify(spec)}</output>;
}

function LevelProbe() {
  return <output data-part="level">{useMotionLevel()}</output>;
}

function read(host: HTMLElement, part = "probe"): MotionSpec | null {
  const text = host.querySelector(`[data-part="${part}"]`)?.textContent ?? "null";
  return JSON.parse(text) as MotionSpec | null;
}

describe("默认表", () => {
  it("default 档数值来自 DURATION 与约定距离", () => {
    const t = MOTION_PRESETS.default;
    expect(t.enter).toMatchObject({ duration: DURATION.page, distance: 8, stagger: 40, staggerMax: 8 });
    expect(t.enter.ease).toEqual(EASE_OUT_PAPER);
    expect(t.exit).toMatchObject({ duration: DURATION.base, distance: 4 });
    expect(t.state).toMatchObject({ duration: DURATION.fast, distance: 0 });
    expect(t.feedback.duration).toBe(DURATION.fast);
    expect(t.navigation.duration).toBe(DURATION.base);
  });

  it("subtle 档时长 ×0.6、位移不超过 4px、错峰 20ms 最多 4 项", () => {
    const t = MOTION_PRESETS.subtle;
    expect(t.enter.duration).toBeCloseTo(DURATION.page * 0.6, 5);
    expect(t.state.duration).toBeCloseTo(DURATION.fast * 0.6, 5);
    for (const key of Object.keys(t) as MotionCategory[]) expect(t[key].distance).toBeLessThanOrEqual(4);
    expect(t.enter).toMatchObject({ stagger: 20, staggerMax: 4 });
  });
});

describe("useMotion 解析顺序", () => {
  it("无 Provider 时按 default", async () => {
    view = await mount(<Probe />);
    expect(read(view.host)).toEqual(JSON.parse(JSON.stringify(MOTION_PRESETS.default.enter)));
  });

  it("最近的 Provider 优先于外层,内层 level 生效", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <MotionPolicy level="subtle">
          <Probe />
          <LevelProbe />
        </MotionPolicy>
      </MotionPolicy>,
    );
    expect(read(view.host)?.stagger).toBe(20);
    expect(view.host.querySelector('[data-part="level"]')?.textContent).toBe("subtle");
  });

  it("省略 level 的 Provider 沿用外层", async () => {
    view = await mount(
      <MotionPolicy level="subtle">
        <MotionPolicy>
          <LevelProbe />
        </MotionPolicy>
      </MotionPolicy>,
    );
    expect(view.host.querySelector('[data-part="level"]')?.textContent).toBe("subtle");
  });

  it("组件 motion 级别名优先于 Provider", async () => {
    view = await mount(
      <MotionPolicy level="subtle">
        <Probe motion="default" />
      </MotionPolicy>,
    );
    expect(read(view.host)?.distance).toBe(8);
  });

  it("motion=none 与 Provider none 均返回 null,且 prop 可在 none Provider 内重新开启", async () => {
    view = await mount(
      <>
        <Probe motion="none" />
        <MotionPolicy level="none">
          <Probe />
        </MotionPolicy>
      </>,
    );
    const outputs = [...view.host.querySelectorAll("output")].map((o) => o.textContent);
    expect(outputs).toEqual(["null", "null"]);
    await view.rerender(
      <MotionPolicy level="none">
        <Probe motion="default" />
      </MotionPolicy>,
    );
    expect(read(view.host)?.duration).toBe(DURATION.page);
  });

  it("部分规格合并到已解析规格之上", async () => {
    view = await mount(
      <MotionPolicy level="subtle">
        <Probe motion={{ distance: 12 }} />
      </MotionPolicy>,
    );
    const spec = read(view.host);
    expect(spec?.distance).toBe(12);
    expect(spec?.stagger).toBe(20);
  });

  it("Provider 为 none 时部分规格仍为 null", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <Probe motion={{ distance: 12 }} />
      </MotionPolicy>,
    );
    expect(read(view.host)).toBeNull();
  });

  it("未知预设名回退到 Provider 级别", async () => {
    view = await mount(
      <MotionPolicy level="subtle">
        <Probe motion="no-such-preset" />
      </MotionPolicy>,
    );
    expect(read(view.host)?.stagger).toBe(20);
  });

  it("系统减少动态一律返回 null,即使显式指定级别", async () => {
    installReducedMotion(true);
    view = await mount(<Probe motion="default" />);
    expect(read(view.host)).toBeNull();
  });
});

describe("registerMotionPreset", () => {
  const table: MotionPresetTable = {
    enter: { duration: 0.5, ease: [0, 0, 1, 1], distance: 20, stagger: 10, staggerMax: 3 },
    exit: { duration: 0.1, ease: [0, 0, 1, 1], distance: 0, stagger: 0, staggerMax: 0 },
    state: { duration: 0.1, ease: [0, 0, 1, 1], distance: 0, stagger: 0, staggerMax: 0 },
    feedback: { duration: 0.1, ease: [0, 0, 1, 1], distance: 0, stagger: 0, staggerMax: 0 },
    navigation: { duration: 0.1, ease: [0, 0, 1, 1], distance: 0, stagger: 0, staggerMax: 0 },
  };

  it("既可作组件 motion 名也可作 Provider level", async () => {
    registerMotionPreset("brand", table);
    view = await mount(
      <>
        <Probe motion="brand" />
        <MotionPolicy level="brand">
          <Probe />
        </MotionPolicy>
      </>,
    );
    const all = [...view.host.querySelectorAll("output")].map((o) => JSON.parse(o.textContent ?? "null") as MotionSpec);
    expect(all.map((s) => s.duration)).toEqual([0.5, 0.5]);
  });

  it("类别缺失或字段不全时抛出明确错误", () => {
    const { feedback: _omit, ...rest } = table;
    expect(() => registerMotionPreset("broken", rest as unknown as MotionPresetTable)).toThrow(/feedback/);
    const bad = { ...table, enter: { ...table.enter, duration: Number.NaN } };
    expect(() => registerMotionPreset("broken", bad)).toThrow(/enter/);
    const badEase = { ...table, exit: { ...table.exit, ease: [0, 1] } } as unknown as MotionPresetTable;
    expect(() => registerMotionPreset("broken", badEase)).toThrow(/exit/);
    expect(resolveMotionSpec("enter", "default", "broken")).toEqual(MOTION_PRESETS.default.enter);
  });

  it("保留名不可覆盖", () => {
    expect(() => registerMotionPreset("none", table)).toThrow();
    expect(() => registerMotionPreset("default", table)).toThrow();
  });

  it("Provider 级别名未注册时按 default", () => {
    expect(resolveMotionSpec("enter", "never-registered")).toEqual(MOTION_PRESETS.default.enter);
  });
});

describe("useEntryOnce", () => {
  function Entry({ tick }: { tick: number }) {
    const first = useEntryOnce();
    return <output data-part="entry" data-tick={tick}>{String(first)}</output>;
  }

  it("首帧为 true,后续渲染为 false", async () => {
    view = await mount(<Entry tick={0} />);
    expect(view.host.querySelector("output")?.textContent).toBe("true");
    await view.rerender(<Entry tick={1} />);
    expect(view.host.querySelector("output")?.textContent).toBe("false");
  });

  it("StrictMode 下首帧仍为 true,之后为 false", async () => {
    view = await mount(
      <StrictMode>
        <Entry tick={0} />
      </StrictMode>,
    );
    expect(view.host.querySelector("output")?.textContent).toBe("true");
    await view.rerender(
      <StrictMode>
        <Entry tick={1} />
      </StrictMode>,
    );
    expect(view.host.querySelector("output")?.textContent).toBe("false");
  });
});

describe("motionStyle / motionDelayMs", () => {
  it("输出三个自定义属性", () => {
    const style = motionStyle(MOTION_PRESETS.default.enter) as Record<string, string>;
    expect(style).toEqual({
      "--easy-motion-duration": "0.3s",
      "--easy-motion-distance": "8px",
      "--easy-motion-ease": "cubic-bezier(0.16, 1, 0.3, 1)",
    });
  });

  it("null 返回空对象", () => {
    expect(motionStyle(null)).toEqual({});
  });

  it("错峰延迟按 staggerMax 封顶,null 与无错峰为 0", () => {
    const enter = MOTION_PRESETS.default.enter;
    expect(motionDelayMs(enter, 0)).toBe(0);
    expect(motionDelayMs(enter, 3)).toBe(120);
    expect(motionDelayMs(enter, 100)).toBe(320);
    expect(motionDelayMs(enter, -2)).toBe(0);
    expect(motionDelayMs(null, 5)).toBe(0);
    expect(motionDelayMs(MOTION_PRESETS.default.state, 5)).toBe(0);
  });
});

describe("theme.css 动效块", () => {
  const css = readFileSync(resolve(import.meta.dirname, "theme.css"), "utf8");

  it("含入场 / 淡入关键帧与两个工具类", () => {
    expect(css).toContain("@keyframes easy-motion-enter");
    expect(css).toContain("@keyframes easy-motion-fade");
    expect(css).toContain(".easy-motion-enter {");
    expect(css).toContain(".easy-motion-fade {");
    expect(css).toContain("var(--easy-motion-delay, 0ms)");
  });

  it("fill-mode 为 backwards(不留住终态),工具类在 components 层", () => {
    const block = css.slice(css.indexOf("/* ===== 动效(MotionPolicy)"));
    const layered = block.slice(block.indexOf("@layer components"), block.indexOf("/* 减少动态"));
    expect(layered).toContain(".easy-motion-enter");
    expect(layered).toContain(".easy-motion-fade");
    expect(layered).toContain("backwards;");
    expect(block).not.toMatch(/var\(--ease-out-paper\)\) both/);
  });

  it("四个自定义属性用 @property 声明为不继承", () => {
    for (const name of ["duration", "distance", "ease", "delay"]) {
      expect(css).toContain(`@property --easy-motion-${name} { syntax: "*"; inherits: false; }`);
    }
  });

  it("减少动态下中和这两个类", () => {
    const block = css.slice(css.indexOf("/* ===== 动效(MotionPolicy)"));
    const reduced = block.slice(block.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain(".easy-motion-enter");
    expect(reduced).toContain(".easy-motion-fade");
    expect(reduced).toContain("animation: none !important");
  });
});
