// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { SuccessCheck } from "./success-check";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("SuccessCheck", () => {
  it("exposes the label as an img and animates by default", async () => {
    installReducedMotion(false);
    view = await mount(<SuccessCheck label="已提交" size={40} testId="s" />);
    const el = byTestId(view.host, "s");
    expect(el.getAttribute("role")).toBe("img");
    expect(el.getAttribute("aria-label")).toBe("已提交");
    expect(el.className).toContain("easy-success-check");
    expect(el.getAttribute("data-tone")).toBe("positive");
    expect(el.querySelector("svg")?.getAttribute("width")).toBe("40");
    expect(el.querySelector(".easy-success-check-circle")).not.toBeNull();
    expect(el.querySelector(".easy-success-check-mark")).not.toBeNull();
  });

  it("is aria-hidden without a label and supports the accent tone", async () => {
    installReducedMotion(false);
    view = await mount(<SuccessCheck tone="accent" testId="s" />);
    const el = byTestId(view.host, "s");
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.getAttribute("role")).toBeNull();
    expect(el.getAttribute("data-tone")).toBe("accent");
  });

  it("renders the static final state under reduced motion", async () => {
    installReducedMotion(true);
    view = await mount(<SuccessCheck label="ok" testId="s" />);
    const el = byTestId(view.host, "s");
    expect(el.getAttribute("data-reduced-motion")).toBe("true");
    expect(el.className).not.toContain("easy-success-check");
    expect(el.querySelector(".easy-success-check-circle")).toBeNull();
    expect(el.querySelector(".easy-success-check-mark")).toBeNull();
  });

  it("motion=\"none\" 与 MotionPolicy none 同样直接给终态", async () => {
    installReducedMotion(false);
    view = await mount(<SuccessCheck label="ok" motion="none" testId="s" />);
    expect(byTestId(view.host, "s").getAttribute("data-reduced-motion")).toBe("true");
    await view.rerender(
      <MotionPolicy level="none">
        <SuccessCheck label="ok" testId="s" />
      </MotionPolicy>,
    );
    expect(byTestId(view.host, "s").querySelector(".easy-success-check-mark")).toBeNull();
  });
});
