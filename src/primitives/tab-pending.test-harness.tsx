/**
 * 页签先行选中 / 待定面板测试的共用环境(只给 tab-pending*.behavior.test.tsx 用):
 * happy-dom 不排版 —— 页签各宽 80、按顺序排;动画帧手动推进;只假 setTimeout(延迟显形与超时)。
 */
import { act } from "react";
import { afterEach, beforeEach, vi } from "vitest";

import { installReducedMotion } from "../enterprise/behavior-test-utils";
import { TabList, TabPanel, type TabDefinition } from "./tabs";

export const TABS: readonly TabDefinition[] = [
  { key: "a", label: "概览", testId: "tab-a" },
  { key: "b", label: "明细", testId: "tab-b" },
  { key: "c", label: "记录", testId: "tab-c" },
];

const descriptors = new Map<string, PropertyDescriptor | undefined>();
let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;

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

function installStubs() {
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
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
}

/** 在调用它的测试文件里登记 beforeEach / afterEach:装上排版与帧的替身、假计时器,用完复原。 */
export function installTabPendingHarness() {
  beforeEach(installStubs);
  afterEach(() => {
    vi.useRealTimers();
    restoreAll();
  });
}

export async function flushFrames() {
  await act(async () => {
    const pending = Array.from(frames.values());
    frames.clear();
    for (const callback of pending) callback(0);
  });
}

/** 菜单浮层定位与首项聚焦走动画帧:推进帧并让微任务落地。 */
export async function settleMenu() {
  await flushFrames();
  await act(async () => {
    await Promise.resolve();
  });
}

export async function advance(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

/** 宿主不立即接受选择(模拟查询串导航还在途):`active` 由测试直接改。 */
export function LaggingTabs({ active, onSelect = () => undefined }: { active: string; onSelect?: (key: string) => unknown }) {
  return (
    <>
      <TabList idBase="lag" aria-label="视图" tabs={TABS} activeKey={active} onSelect={onSelect} testId="strip" />
      <TabPanel idBase="lag" activeKey={active} testId="panel">
        <p>内容 {active}</p>
      </TabPanel>
    </>
  );
}
