// @vitest-environment happy-dom
/**
 * GuideTour 高亮孔跟随目标(startTargetSync)。
 * 用户风险:AppShell 的 <main> / 表格横向滚动、入场位移结束后,高亮孔还停在旧位置。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startTargetSync } from "./guide-tour-sync";

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

let box: Box;
let target: HTMLElement;
let inner: HTMLElement;
let stop: (() => void) | null = null;
let scrollEvents = 0;
const onWindowScroll = () => {
  scrollEvents += 1;
};

function frames(count: number): void {
  for (let i = 0; i < count; i += 1) vi.advanceTimersByTime(16);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "clearTimeout"] });
  box = { left: 100, top: 100, width: 40, height: 20 };
  inner = document.createElement("div");
  target = document.createElement("button");
  target.getBoundingClientRect = () => ({ ...box, x: box.left, y: box.top, right: box.left + box.width, bottom: box.top + box.height, toJSON: () => ({}) });
  inner.appendChild(target);
  document.body.appendChild(inner);
  scrollEvents = 0;
  window.addEventListener("scroll", onWindowScroll);
});

afterEach(() => {
  stop?.();
  stop = null;
  window.removeEventListener("scroll", onWindowScroll);
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("startTargetSync", () => {
  it("内部容器滚动(scroll 不冒泡、捕获可见)后矩形变了:派发一次 window scroll 让 rc-tour 重量", () => {
    stop = startTargetSync(() => target);
    frames(5); // 打开后的稳定窗口走完
    scrollEvents = 0;
    box = { ...box, top: 60 };
    inner.dispatchEvent(new Event("scroll", { bubbles: false }));
    frames(1);
    expect(scrollEvents).toBe(1);
  });

  it("矩形没变:不触发更新", () => {
    stop = startTargetSync(() => target);
    frames(5);
    scrollEvents = 0;
    inner.dispatchEvent(new Event("scroll", { bubbles: false }));
    window.dispatchEvent(new Event("resize"));
    frames(3);
    expect(scrollEvents).toBe(0);
  });

  it("同一帧内多次触发只更新一次;窗口 scroll 的自派发不自激", () => {
    stop = startTargetSync(() => target);
    frames(5);
    scrollEvents = 0;
    box = { ...box, left: 130 };
    for (let i = 0; i < 4; i += 1) inner.dispatchEvent(new Event("scroll"));
    frames(10);
    expect(scrollEvents).toBe(1);
  });

  it("打开后入场位移还在跑:逐帧复查直到矩形稳定,最终位置被同步", () => {
    stop = startTargetSync(() => target);
    scrollEvents = 0;
    for (const top of [108, 104, 101, 100]) {
      box = { ...box, top };
      frames(1);
    }
    frames(5);
    expect(scrollEvents).toBeGreaterThanOrEqual(1);
    const settled = scrollEvents;
    frames(20); // 稳定后停止逐帧复查
    expect(scrollEvents).toBe(settled);
  });

  it("目标在视口外时不触发(rc-tour 会把它滚回来),回到视口内再同步", () => {
    stop = startTargetSync(() => target);
    frames(5);
    scrollEvents = 0;
    box = { ...box, top: -500 };
    inner.dispatchEvent(new Event("scroll"));
    frames(2);
    expect(scrollEvents).toBe(0);
    box = { ...box, top: 40 };
    inner.dispatchEvent(new Event("scroll"));
    frames(2);
    expect(scrollEvents).toBe(1);
  });

  it("清理后移除监听:之后的滚动不再触发,也不留待执行的帧", () => {
    const add = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(document, "removeEventListener");
    const clear = startTargetSync(() => target);
    clear();
    for (const [type] of add.mock.calls) {
      expect(remove.mock.calls.some(([removed]) => removed === type)).toBe(true);
    }
    scrollEvents = 0;
    box = { ...box, top: 10 };
    inner.dispatchEvent(new Event("scroll"));
    frames(5);
    expect(scrollEvents).toBe(0);
    add.mockRestore();
    remove.mockRestore();
  });
});
