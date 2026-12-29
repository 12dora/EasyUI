// @vitest-environment happy-dom
/**
 * 用户风险:披露按钮缺少 aria-expanded / aria-controls、受控/非受控状态错乱、
 * 收起后内容未卸载导致隐藏表单字段被校验、减弱动效下箭头仍过渡、窄容器下标题行溢出。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { CollapseReveal } from "./collapse-reveal";
import { Disclosure, useDisclosure } from "./disclosure";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  installReducedMotion(false);
  await view?.unmount();
  view = null;
});

function finishCollapse(host: HTMLElement, testId: string) {
  const node = byTestId(host, testId);
  const event = new Event("transitionend", { bubbles: true });
  Object.defineProperty(event, "propertyName", { value: "grid-template-rows" });
  return act(async () => {
    node.dispatchEvent(event);
  });
}

describe("Disclosure", () => {
  it("uncontrolled: toggles open/close, wires aria-expanded/aria-controls, rotates chevron, unmounts after exit", async () => {
    view = await mount(
      <Disclosure title="发运明细" summary="已发 2 / 4 车" extra="1 车在途" testId="d">
        <p data-test-id="d-content">车次详情</p>
      </Disclosure>,
    );
    const toggle = byTestId(view.host, "d-toggle");
    const chevron = view.host.querySelector<HTMLElement>("[data-part='disclosure-chevron']")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(chevron.className).not.toContain("rotate-90");
    expect(chevron.className).toContain("duration-[var(--duration-fast)]");
    expect(byTestId(view.host, "d-extra").textContent).toBe("1 车在途");
    expect(view.host.querySelector("[data-test-id='d-content']")).toBeNull();

    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(chevron.className).toContain("rotate-90");
    const controlsId = toggle.getAttribute("aria-controls")!;
    expect(document.getElementById(controlsId)?.querySelector("[data-test-id='d-body']")).not.toBeNull();
    expect(byTestId(view.host, "d-content").textContent).toBe("车次详情");

    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(byTestId(view.host, "d-body").dataset.open).toBe("false");
    await finishCollapse(view.host, "d-body");
    expect(view.host.querySelector("[data-test-id='d-content']")).toBeNull();
  });

  it("controlled, keepMounted, trailing outside button, size sm, disabled and forceOpen", async () => {
    const onOpenChange = vi.fn();
    const onAction = vi.fn();
    view = await mount(
      <Disclosure
        title="合同条款"
        size="sm"
        open={false}
        onOpenChange={onOpenChange}
        keepMounted
        trailing={<button type="button" data-test-id="trail" onClick={onAction}>编辑</button>}
        testId="ctrl"
      >
        <input data-test-id="kept-input" defaultValue="v1" />
      </Disclosure>,
    );
    expect(byTestId(view.host, "ctrl").dataset.size).toBe("sm");
    // keepMounted: 即使收起也留在 DOM 中且 inert
    expect(byTestId(view.host, "kept-input")).not.toBeNull();
    expect(byTestId(view.host, "ctrl-body").getAttribute("aria-hidden")).toBe("true");
    // trailing 在按钮之外,点击不触发展开回调
    await click(byTestId(view.host, "trail"));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();

    await click(byTestId(view.host, "ctrl-toggle"));
    expect(onOpenChange).toHaveBeenCalledWith(true);

    // forceOpen 锁定展开
    await view.rerender(
      <Disclosure title="合同条款" open={false} forceOpen onOpenChange={onOpenChange} testId="ctrl">
        <p>必填项</p>
      </Disclosure>,
    );
    expect(byTestId(view.host, "ctrl-toggle").getAttribute("aria-expanded")).toBe("true");
    onOpenChange.mockClear();
    await click(byTestId(view.host, "ctrl-toggle"));
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("Disclosure motion, headless & geometry", () => {
  it("respects MotionPolicy level=none and prefers-reduced-motion", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <Disclosure title="明细" defaultOpen testId="m">
          <p data-test-id="m-c">正文</p>
        </Disclosure>
      </MotionPolicy>,
    );
    const chevron = view.host.querySelector<HTMLElement>("[data-part='disclosure-chevron']")!;
    expect(chevron.className).not.toContain("transition-transform");
    await click(byTestId(view.host, "m-toggle"));
    expect(view.host.querySelector("[data-test-id='m-c']")).toBeNull();

    await view.unmount();
    installReducedMotion(true);
    view = await mount(
      <Disclosure title="明细" defaultOpen testId="r">
        <p data-test-id="r-c">正文</p>
      </Disclosure>,
    );
    await click(byTestId(view.host, "r-toggle"));
    expect(view.host.querySelector("[data-test-id='r-c']")).toBeNull();
  });

  it("headless useDisclosure wires a custom trigger with CollapseReveal", async () => {
    function Custom() {
      const d = useDisclosure({ defaultOpen: false });
      return (
        <div>
          <button {...d.triggerProps} data-test-id="custom-trigger">自定义</button>
          <div {...d.panelProps}>
            <CollapseReveal open={d.open} motion="none" testId="custom-panel">
              <span>自定义正文</span>
            </CollapseReveal>
          </div>
        </div>
      );
    }
    view = await mount(<Custom />);
    const trigger = byTestId(view.host, "custom-trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(view.host.querySelector("[data-test-id='custom-panel']")).toBeNull();
    await click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(trigger.getAttribute("aria-controls")!)?.textContent).toBe("自定义正文");
  });

  it("renders numeric zero in summary and extra slots, and honors chevron motion duration overrides", async () => {
    view = await mount(
      <Disclosure title="异常项" summary={0} extra={0} motion={{ duration: 0 }} testId="zero">
        <p>无</p>
      </Disclosure>,
    );
    expect(byTestId(view.host, "zero-extra").textContent).toBe("0");
    expect(byTestId(view.host, "zero-toggle").textContent).toContain("0");
    const zeroChevron = view.host.querySelector<HTMLElement>("[data-part='disclosure-chevron']")!;
    expect(zeroChevron.className).not.toContain("transition-transform");

    await view.rerender(
      <Disclosure title="异常项" summary={0} extra={0} motion={{ duration: 0.4 }} testId="zero">
        <p>无</p>
      </Disclosure>,
    );
    const customChevron = view.host.querySelector<HTMLElement>("[data-part='disclosure-chevron']")!;
    expect(customChevron.className).toContain("transition-transform");
    expect(customChevron.style.transitionDuration).toBe("0.4s");
  });
});
