// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionEntryScope, MotionPolicy } from "../motion-policy";
import { Reveal, staggerDelay } from "./reveal";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  installReducedMotion(false);
  await view?.unmount();
  view = null;
});

describe("staggerDelay", () => {
  it("steps by 40ms and caps the index at 8", () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(3)).toBe(120);
    expect(staggerDelay(20)).toBe(320);
    expect(staggerDelay(-2)).toBe(0);
    expect(staggerDelay(5, 10, 2)).toBe(20);
  });
});

describe("Reveal", () => {
  it("renders the chosen tag with the fade-up class and combined delay", async () => {
    view = await mount(
      <ul>
        <Reveal as="li" index={2} delay={30} className="x" testId="r">
          项
        </Reveal>
      </ul>,
    );
    const el = byTestId(view.host, "r");
    expect(el.tagName).toBe("LI");
    expect(el.className).toContain("easy-fade-up");
    expect(el.className).toContain("x");
    expect(el.style.getPropertyValue("--easy-delay")).toBe("110ms");
    expect(el.textContent).toBe("项");
  });

  it("defaults to a div with zero delay and the legacy fade-up class", async () => {
    view = await mount(<Reveal testId="r">a</Reveal>);
    const el = byTestId(view.host, "r");
    expect(el.tagName).toBe("DIV");
    expect(el.className).toBe("easy-fade-up");
    expect(el.style.getPropertyValue("--easy-delay")).toBe("0ms");
  });

  it("renders the final state without animation under reduced motion", async () => {
    installReducedMotion(true);
    view = await mount(<Reveal testId="r">a</Reveal>);
    const el = byTestId(view.host, "r");
    expect(el.className).not.toContain("easy-fade-up");
    expect(el.className).not.toContain("easy-motion-enter");
    expect(el.textContent).toBe("a");
  });

  it("drops animation for motion=\"none\" and under MotionPolicy level none", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <Reveal testId="p">a</Reveal>
        <Reveal testId="q" motion="none">
          b
        </Reveal>
      </MotionPolicy>,
    );
    expect(byTestId(view.host, "p").className).toBe("");
    expect(byTestId(view.host, "q").className).toBe("");
  });

  it("uses the subtle spec (shorter stagger, motion vars) under level subtle", async () => {
    view = await mount(
      <MotionPolicy level="subtle">
        <Reveal testId="r" index={6}>
          a
        </Reveal>
      </MotionPolicy>,
    );
    const el = byTestId(view.host, "r");
    expect(el.className).toContain("easy-motion-enter");
    // subtle:20ms 一步、封顶 4 → 80ms
    expect(el.style.getPropertyValue("--easy-motion-delay")).toBe("80ms");
    expect(el.style.getPropertyValue("--easy-motion-duration")).not.toBe("");
  });

  it("does not switch class (and so never replays) when the parent rerenders", async () => {
    view = await mount(<Reveal testId="r">a</Reveal>);
    await view.rerender(<Reveal testId="r" motion={{ distance: 2 }}>a</Reveal>);
    expect(byTestId(view.host, "r").className).toBe("easy-fade-up");
  });

  it("drops the entry class after its own animationend so a re-shown element never replays", async () => {
    view = await mount(
      <Reveal testId="r">
        <span data-test-id="child">a</span>
      </Reveal>,
    );
    const el = byTestId(view.host, "r");
    await act(async () => {
      byTestId(view!.host, "child").dispatchEvent(new Event("animationend", { bubbles: true }));
    });
    expect(el.className).toBe("easy-fade-up");
    await act(async () => {
      el.dispatchEvent(new Event("animationend", { bubbles: true }));
    });
    expect(el.className).toBe("");
    expect(el.style.getPropertyValue("--easy-delay")).toBe("");
  });

  it("MotionEntryScope entry={false} 之下(同分区切页签重挂)不挂任何入场类,直接呈现", async () => {
    view = await mount(
      <MotionEntryScope entry={false}>
        <Reveal testId="legacy" index={1}>
          a
        </Reveal>
        <MotionPolicy level="subtle">
          <Reveal testId="spec">b</Reveal>
        </MotionPolicy>
      </MotionEntryScope>,
    );
    for (const id of ["legacy", "spec"]) {
      const el = byTestId(view.host, id);
      expect(el.className).toBe("");
      expect(el.style.getPropertyValue("--easy-delay")).toBe("");
      expect(el.style.getPropertyValue("--easy-motion-delay")).toBe("");
    }
  });

  it("entry 作用域开着(缺省 / entry={true})照旧播 easy-fade-up", async () => {
    view = await mount(
      <MotionEntryScope entry>
        <Reveal testId="r">a</Reveal>
      </MotionEntryScope>,
    );
    expect(byTestId(view.host, "r").className).toBe("easy-fade-up");
  });

  it("挂载后重渲染不会因 useEntryOnce 翻转而摘掉进行中的入场类", async () => {
    view = await mount(<Reveal testId="r">a</Reveal>);
    await view.rerender(<Reveal testId="r">b</Reveal>);
    expect(byTestId(view.host, "r").className).toBe("easy-fade-up");
  });
});
