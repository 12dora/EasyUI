// @vitest-environment happy-dom
/**
 * 用户风险:页签条里的选中指示条在激活页签离开条(收进「+N」、条被隐藏、折行)再回来时,带着旧的过渡类从 0 宽滑出来。
 * 指示条只在「同一个已落位的实例里选中项变化」时才动画;重新出现和挂载一样原地落位。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TabList, type TabDefinition } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TABS: readonly TabDefinition[] = [
  { key: "a", label: "概览", dataAttributes: { "data-test-id": "tab-a" } },
  { key: "b", label: "订单", dataAttributes: { "data-test-id": "tab-b" } },
];

const descriptors = new Map<string, PropertyDescriptor | undefined>();
let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;
let view: MountedView | null = null;

function stub(target: object, name: string, descriptor: PropertyDescriptor) {
  descriptors.set(name, Object.getOwnPropertyDescriptor(target, name));
  Object.defineProperty(target, name, { configurable: true, ...descriptor });
}

function restoreAll() {
  for (const [name, descriptor] of descriptors) {
    const target = name === "requestAnimationFrame" || name === "cancelAnimationFrame" ? window : HTMLElement.prototype;
    if (descriptor) Object.defineProperty(target, name, descriptor);
    else delete (target as unknown as Record<string, unknown>)[name];
  }
  descriptors.clear();
}

/** happy-dom 不排版:页签各宽 80,按顺序排;动画帧手动推进。 */
beforeEach(() => {
  installReducedMotion(false);
  frames = new Map();
  nextFrame = 1;
  const isTab = (node: HTMLElement) => node.getAttribute("role") === "tab";
  stub(HTMLElement.prototype, "offsetWidth", { get: function (this: HTMLElement) { return isTab(this) ? 80 : 0; } });
  stub(HTMLElement.prototype, "offsetLeft", {
    get: function (this: HTMLElement) {
      return isTab(this) ? Array.from(this.parentElement?.children ?? []).indexOf(this) * 80 : 0;
    },
  });
  stub(window, "requestAnimationFrame", { writable: true, value: (callback: FrameRequestCallback) => (frames.set(nextFrame, callback), nextFrame++) });
  stub(window, "cancelAnimationFrame", { writable: true, value: (id: number) => frames.delete(id) });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  restoreAll();
});

async function flushFrames() {
  await act(async () => {
    const pending = Array.from(frames.values());
    frames.clear();
    for (const callback of pending) callback(0);
  });
}

function Strip({ active }: { active: string }) {
  return <TabList idBase="t" aria-label="分区" tabs={TABS} activeKey={active} onSelect={() => undefined} testId="strip" />;
}

const indicator = () => byTestId(view!.host, "strip-indicator");
const hasTransition = () => indicator().className.includes("transition-");

describe("TabList 指示条消失后再出现", () => {
  // 挂载时原地落位、选中项变化时滑动,由 tabs.behavior.test.tsx 的 "places one indicator…" 覆盖;这里只钉「已落位 → 消失 → 再出现」。
  it("已开过渡的实例里,激活页签离开条再回来:过渡类撤掉,原地落位,下一帧才重新开启", async () => {
    view = await mount(<Strip active="a" />);
    await flushFrames();
    expect(hasTransition()).toBe(true);

    await view.rerender(<Strip active="gone" />);
    expect(indicator().style.opacity).toBe("0");
    expect(hasTransition()).toBe(false);

    await view.rerender(<Strip active="b" />);
    expect(indicator().style.opacity).toBe("1");
    expect(indicator().style.transform).toBe("translateX(80px) scaleX(80)");
    expect(hasTransition()).toBe(false);

    await flushFrames();
    expect(hasTransition()).toBe(true);
    await view.rerender(<Strip active="a" />);
    expect(indicator().style.transform).toBe("translateX(0px) scaleX(80)");
    expect(hasTransition()).toBe(true);
  });
});
