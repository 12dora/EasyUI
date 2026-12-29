// @vitest-environment happy-dom
import { act } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DURATION } from "../motion";
import { MotionPolicy } from "../motion-policy";
import { StatGrid, statGridDelay } from "./stat-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  installReducedMotion(false);
  await view?.unmount();
  view = null;
});

const cards = [<div key="a">营收</div>, <div key="b">回款</div>];

describe("statGridDelay", () => {
  it("keeps the legacy 40ms × 8 default and accepts optional step/max", () => {
    expect(statGridDelay(3)).toBeCloseTo(0.12);
    expect(statGridDelay(20)).toBeCloseTo(0.32);
    expect(statGridDelay(6, 0.02, 4)).toBeCloseTo(0.08);
    expect(DURATION.slow).toBe(0.4);
  });
});

describe("StatGrid motion", () => {
  it("staggers by default", async () => {
    view = await mount(<StatGrid testId="g">{cards}</StatGrid>);
    expect(byTestId(view.host, "g").dataset.stagger).toBe("true");
    expect(view.host.querySelectorAll("[data-part='stat-grid-item']")).toHaveLength(2);
  });

  it("CSS 入场:项带 .easy-motion-enter 与错峰延迟,播完摘类;服务端输出没有内联 opacity:0", async () => {
    view = await mount(<StatGrid testId="g">{cards}</StatGrid>);
    const items = Array.from(view.host.querySelectorAll<HTMLElement>("[data-part='stat-grid-item']"));
    expect(items.every((item) => item.classList.contains("easy-motion-enter"))).toBe(true);
    expect(items[1]?.style.getPropertyValue("--easy-motion-delay")).toBe("40ms");
    await act(async () => {
      items[0]?.dispatchEvent(new Event("animationend", { bubbles: true }));
    });
    expect(items[0]?.classList.contains("easy-motion-enter")).toBe(false);
    expect(items[1]?.classList.contains("easy-motion-enter")).toBe(true);
    const html = renderToString(<StatGrid>{cards}</StatGrid>);
    expect(html).toContain("easy-motion-enter");
    expect(html).not.toMatch(/opacity:\s*0/);
  });

  it("keeps wrappers but drops animation for motion none, level none and reduced motion", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <StatGrid testId="p">{cards}</StatGrid>
      </MotionPolicy>,
    );
    expect(byTestId(view.host, "p").dataset.stagger).toBeUndefined();
    await view.rerender(<StatGrid testId="p" motion="none">{cards}</StatGrid>);
    expect(byTestId(view.host, "p").dataset.stagger).toBeUndefined();
    await view.unmount();
    installReducedMotion(true);
    view = await mount(<StatGrid testId="r">{cards}</StatGrid>);
    expect(byTestId(view.host, "r").dataset.stagger).toBeUndefined();
    expect(view.host.querySelectorAll("[data-part='stat-grid-item']")).toHaveLength(2);
  });

  it("still animates under level subtle", async () => {
    view = await mount(
      <MotionPolicy level="subtle">
        <StatGrid testId="g">{cards}</StatGrid>
      </MotionPolicy>,
    );
    expect(byTestId(view.host, "g").dataset.stagger).toBe("true");
  });
});
