// @vitest-environment happy-dom
/**
 * 用户风险:补间引擎改为异步加载后,数字在引擎到位前不能先画 0 再滚(「终值 → 0 → 终值」闪烁),
 * 也不能一直停在 0。引擎没到位时直接是终值、不建视口观察;到位后新挂载的数字照常滚。
 * 本文件不预加载运行时:首次挂载时运行时必然还没到位。
 */
import { afterEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { loadMotionRuntime } from "../motion-runtime-loader";
import { AnimatedNumber } from "./animated-number";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalObserver = Object.getOwnPropertyDescriptor(globalThis, "IntersectionObserver");
let view: MountedView | null = null;
let observers = 0;

class CountingObserver {
  constructor() {
    observers += 1;
  }
  observe() {}
  disconnect() {}
  unobserve() {}
  takeRecords() {
    return [];
  }
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (originalObserver) Object.defineProperty(globalThis, "IntersectionObserver", originalObserver);
  else delete (globalThis as Record<string, unknown>).IntersectionObserver;
});

describe("AnimatedNumber · 异步运行时", () => {
  it("运行时没到位:首帧就是终值,不建观察器;到位后保持终值不重滚", async () => {
    installReducedMotion(false);
    Object.defineProperty(globalThis, "IntersectionObserver", { configurable: true, writable: true, value: CountingObserver });
    view = await mount(<AnimatedNumber value={1234} />);
    const text = () => view!.host.querySelector("[role='img'] [aria-hidden='true']")?.textContent;
    expect(text()).toBe("1,234");
    expect(observers).toBe(0);
    await loadMotionRuntime();
    await settle(20);
    expect(text()).toBe("1,234");
    expect(observers).toBe(0);
  });
});
