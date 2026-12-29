// @vitest-environment happy-dom
/**
 * 用户风险:motion 运行时改为异步加载后,首帧必须先出现同样外观的静态选中条 / 面板(不空白、不闪),
 * 加载完成后换成动效版本且仍在原位;级别 none 时也一样能正常渲染。
 */
import { afterEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { loadMotionRuntime, useMotionRuntime } from "../motion-runtime-loader";
import { ActiveMarker } from "./nav-parts";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function Probe() {
  const runtime = useMotionRuntime();
  return <span data-test-id="probe">{runtime ? "loaded" : "pending"}</span>;
}

describe("motion-runtime 异步加载", () => {
  it("useMotionRuntime 到位后返回模块,loadMotionRuntime 复用同一次加载", async () => {
    installReducedMotion(false);
    view = await mount(<Probe />);
    expect(view.host.querySelector("[data-test-id='probe']")?.textContent).toBe("pending");
    await loadMotionRuntime();
    await settle(20);
    expect(view.host.querySelector("[data-test-id='probe']")?.textContent).toBe("loaded");
    expect(loadMotionRuntime()).toBe(loadMotionRuntime());
  });

  it.each(["default", "none"] as const)("ActiveMarker 在级别 %s 下加载前后都渲染选中条(同类名、aria-hidden)", async (level) => {
    installReducedMotion(false);
    view = await mount(
      <MotionPolicy level={level}>
        <ActiveMarker layoutId="m-1" />
      </MotionPolicy>,
    );
    const marker = () => view!.host.querySelector("span[aria-hidden='true'].bg-nav-active");
    expect(marker()).not.toBeNull();
    await loadMotionRuntime();
    await settle(20);
    expect(marker()).not.toBeNull();
    expect(marker()?.className).toContain("w-0.75");
  });
});
