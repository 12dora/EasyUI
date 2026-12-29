// @vitest-environment happy-dom
/**
 * 用户风险:分段切换的选中项「闪」到新选项上,和同页 TabList 的滑动指示条不是一个手感;
 * 或者改成滑块后首帧从 0 滑进来、减少动态 / motion="none" 仍在滑、禁用的选中项滑块没变淡、
 * 计数后到时滑块宽度停在旧值、先行选中时滑块不跟着走。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SegmentedToggle, type SegmentedToggleOption } from "./segmented-toggle";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Key = "day" | "week" | "month";
const OPTIONS: SegmentedToggleOption<Key>[] = [
  { value: "day", label: "日" },
  { value: "week", label: "本周" },
  { value: "month", label: "月" },
];

const DESCRIPTORS = ["offsetLeft", "offsetTop", "offsetWidth", "offsetHeight"] as const;
const originals = new Map(DESCRIPTORS.map((name) => [name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)]));
const originalRaf = Object.getOwnPropertyDescriptor(window, "requestAnimationFrame");
const originalCaf = Object.getOwnPropertyDescriptor(window, "cancelAnimationFrame");
let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;
let view: MountedView | null = null;

function isOption(node: HTMLElement): boolean {
  return node.tagName === "BUTTON" && node.parentElement?.getAttribute("data-part") === "segmented-scroller";
}

/** happy-dom 不排版:选项宽 = 20 + 文字长度 × 12,高 20,从 0 起依次排开。 */
function widthOf(node: Element): number {
  return 20 + (node.textContent ?? "").length * 12;
}

function define(name: (typeof DESCRIPTORS)[number], get: (node: HTMLElement) => number) {
  Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get(this: HTMLElement) { return isOption(this) ? get(this) : 0; } });
}

beforeEach(() => {
  installReducedMotion(false);
  define("offsetWidth", widthOf);
  define("offsetHeight", () => 20);
  define("offsetTop", () => 0);
  define("offsetLeft", (node) => {
    const options = Array.from(node.parentElement?.querySelectorAll("button") ?? []);
    return options.slice(0, options.indexOf(node as HTMLButtonElement)).reduce((sum, option) => sum + widthOf(option), 0);
  });
  frames = new Map();
  nextFrame = 1;
  Object.defineProperty(window, "requestAnimationFrame", { configurable: true, writable: true, value: (callback: FrameRequestCallback) => (frames.set(nextFrame, callback), nextFrame++) });
  Object.defineProperty(window, "cancelAnimationFrame", { configurable: true, writable: true, value: (id: number) => frames.delete(id) });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
  if (originalRaf) Object.defineProperty(window, "requestAnimationFrame", originalRaf);
  if (originalCaf) Object.defineProperty(window, "cancelAnimationFrame", originalCaf);
});

async function flushFrames() {
  await act(async () => {
    const pending = Array.from(frames.values());
    frames.clear();
    for (const callback of pending) callback(0);
  });
}

function Controlled({ initial = "day", options = OPTIONS, motion }: { initial?: Key; options?: SegmentedToggleOption<Key>[]; motion?: "none" }) {
  const [value, setValue] = useState<Key>(initial);
  return <SegmentedToggle value={value} options={options} onChange={setValue} aria-label="统计周期" testId="seg" motion={motion} />;
}

const thumb = () => byTestId(view!.host, "seg-indicator");
const option = (index: number) => view!.host.querySelectorAll("button")[index] as HTMLButtonElement;
const sliding = () => thumb().className.includes("transition-");

describe("SegmentedToggle 选中滑块", () => {
  it("只有一个滑块,压在选中项下面、与它同盒;首帧原地落位不滑,之后切换滑过去", async () => {
    view = await mount(<Controlled />);
    expect(view.host.querySelectorAll("[data-tab-indicator]")).toHaveLength(1);
    expect(thumb().getAttribute("aria-hidden")).toBe("true");
    expect(thumb().parentElement?.getAttribute("data-part")).toBe("segmented-scroller");
    expect(thumb().style.transform).toBe("translate(0px, 0px)");
    expect(thumb().style.width).toBe("32px");
    expect(thumb().style.height).toBe("20px");
    expect(thumb().style.opacity).toBe("1");
    expect(sliding()).toBe(false);
    // 滑块量到位置后,选中项交出自己的底色与投影(绘制前完成,不会两层叠着)。
    expect(option(0).className).not.toContain("bg-paper");
    expect(option(0).className).not.toContain("shadow-");

    await flushFrames();
    expect(sliding()).toBe(true);
    expect(thumb().className).toContain("duration-[var(--duration-base)]");
    await click(option(1));
    expect(option(1).getAttribute("aria-pressed")).toBe("true");
    expect(thumb().style.transform).toBe("translate(32px, 0px)");
    expect(thumb().style.width).toBe("44px");
    expect(sliding()).toBe(true);
  });

  it("先行选中:宿主还没接受新值时滑块已经在所点项上", async () => {
    view = await mount(<SegmentedToggle value="day" options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="seg" />);
    await click(option(2));
    expect(thumb().style.transform).toBe("translate(76px, 0px)");
  });

  it("motion=\"none\" 与系统减少动态:直接换位,不挂过渡", async () => {
    view = await mount(<Controlled motion="none" />);
    await flushFrames();
    await click(option(1));
    expect(thumb().style.transform).toBe("translate(32px, 0px)");
    expect(sliding()).toBe(false);
    await view.unmount();
    installReducedMotion(true);
    view = await mount(<Controlled />);
    await flushFrames();
    await click(option(2));
    expect(sliding()).toBe(false);
  });

  it("滑块量不到位置(未排版 / 服务端渲染 / 水合前)时选中项自己画选中外观,量到后交给滑块", async () => {
    define("offsetWidth", () => 0);
    view = await mount(<Controlled initial="week" />);
    expect(thumb().style.opacity).toBe("0");
    expect(option(1).className).toContain("bg-paper");
    expect(option(1).className).toContain("shadow-");
    define("offsetWidth", widthOf);
    await view.rerender(<Controlled initial="week" options={OPTIONS.map((item) => (item.value === "month" ? { ...item, label: "整月" } : item))} />);
    expect(thumb().style.opacity).toBe("1");
    expect(thumb().style.transform).toBe("translate(32px, 0px)");
    expect(sliding()).toBe(false);
    expect(option(1).className).not.toContain("bg-paper");
  });

  it("值不对应任何选项时不显示滑块;选中项禁用时滑块随选项变淡", async () => {
    view = await mount(<SegmentedToggle value={"year" as Key} options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="seg" />);
    expect(thumb().style.opacity).toBe("0");
    await view.rerender(<SegmentedToggle value="week" options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="seg" disabled />);
    expect(thumb().style.opacity).toBe("0.45");
    expect(thumb().style.transform).toBe("translate(32px, 0px)");
  });

  it("计数后到:选项变宽,滑块跟着重量", async () => {
    view = await mount(<SegmentedToggle value="week" options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="seg" />);
    expect(thumb().style.transform).toBe("translate(32px, 0px)");
    const counted = OPTIONS.map((item) => (item.value === "day" ? { ...item, count: 12 } : item));
    await view.rerender(<SegmentedToggle value="week" options={counted} onChange={() => undefined} aria-label="周期" testId="seg" />);
    expect(thumb().style.transform).toBe("translate(56px, 0px)");
    expect(thumb().style.width).toBe("44px");
  });
});
