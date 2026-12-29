// @vitest-environment happy-dom
/** 用户风险:宿主测试(happy-dom 无 IntersectionObserver,或有却从不回调)里统计卡数字停在 0 或从 0 滚动。 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { StatCard } from "./stat-card";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalObserver = Object.getOwnPropertyDescriptor(globalThis, "IntersectionObserver");
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (originalObserver) Object.defineProperty(globalThis, "IntersectionObserver", originalObserver);
  else delete (globalThis as Record<string, unknown>).IntersectionObserver;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
});

describe("StatCard · 无 IntersectionObserver", () => {
  it("动效开启、无 MotionPolicy:首帧即终值", async () => {
    Object.defineProperty(globalThis, "IntersectionObserver", { configurable: true, writable: true, value: undefined });
    installReducedMotion(false);
    view = await mount(<StatCard label="订单" value={4321} testId="kpi" />);
    expect(byTestId(view.host, "kpi-value").textContent).toBe("4,321");
  });

  it("观察器存在但从不回调(happy-dom):稍后落到终值,无需 MotionPolicy none", async () => {
    class SilentObserver {
      observe() {}
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
    }
    Object.defineProperty(globalThis, "IntersectionObserver", { configurable: true, writable: true, value: SilentObserver });
    installReducedMotion(false);
    view = await mount(<StatCard label="订单" value={4321} testId="kpi" />);
    await settle(150);
    expect(byTestId(view.host, "kpi-value").textContent).toBe("4,321");
  });
});
