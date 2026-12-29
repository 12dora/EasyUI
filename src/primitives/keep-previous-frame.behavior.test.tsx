// @vitest-environment happy-dom
import { act } from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { KeepPreviousFrame } from "./keep-previous-frame";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("KeepPreviousFrame", () => {
  it("renders a plain wrapper without stale attributes when not stale", async () => {
    view = await mount(
      <KeepPreviousFrame stale={false} testId="frame">
        <span data-test-id="child">内容</span>
      </KeepPreviousFrame>,
    );
    const el = byTestId(view.host, "frame");
    expect(el.getAttribute("data-part")).toBe("keep-previous-frame");
    expect(el.hasAttribute("aria-busy")).toBe(false);
    expect(el.hasAttribute("data-stale")).toBe(false);
    expect(el.className).not.toContain("opacity-60");
    expect(el.className).not.toContain("pointer-events-none");
    expect(el.className).toContain("transition-opacity");
    // state 类时长 160ms(--duration-fast),DESIGN-SPEC 1.7。
    expect(el.className).toContain("--duration-fast");
  });

  it("dims, blocks pointer input and marks busy while stale, without inert", async () => {
    view = await mount(
      <KeepPreviousFrame stale testId="frame">
        <button type="button">操作</button>
      </KeepPreviousFrame>,
    );
    const el = byTestId(view.host, "frame");
    expect(el.className).toContain("opacity-60");
    expect(el.className).toContain("pointer-events-none");
    expect(el.hasAttribute("inert")).toBe(false);
    expect(el.getAttribute("aria-busy")).toBe("true");
    expect(el.getAttribute("data-stale")).toBe("true");
  });

  it("toggles stale on the same node without remounting children", async () => {
    view = await mount(
      <KeepPreviousFrame stale={false} testId="frame">
        <span data-test-id="child">内容</span>
      </KeepPreviousFrame>,
    );
    const frameBefore = byTestId(view.host, "frame");
    const childBefore = byTestId(view.host, "child");
    await view.rerender(
      <KeepPreviousFrame stale testId="frame">
        <span data-test-id="child">内容</span>
      </KeepPreviousFrame>,
    );
    expect(byTestId(view.host, "frame")).toBe(frameBefore);
    expect(byTestId(view.host, "child")).toBe(childBefore);
    expect(frameBefore.getAttribute("aria-busy")).toBe("true");
    await view.rerender(
      <KeepPreviousFrame stale={false} testId="frame">
        <span data-test-id="child">内容</span>
      </KeepPreviousFrame>,
    );
    expect(byTestId(view.host, "child")).toBe(childBefore);
    expect(frameBefore.hasAttribute("aria-busy")).toBe(false);
  });

  it("keeps keyboard focus on a focused control inside when stale flips on", async () => {
    const tree = (stale: boolean) => (
      <KeepPreviousFrame stale={stale} testId="frame">
        <button type="button" data-test-id="page-next">
          下一页
        </button>
      </KeepPreviousFrame>
    );
    view = await mount(tree(false));
    const button = byTestId(view.host, "page-next");
    button.focus();
    expect(document.activeElement).toBe(button);
    await view.rerender(tree(true));
    expect(document.activeElement).toBe(button);
    await view.rerender(tree(false));
    expect(document.activeElement).toBe(button);
  });

  it("appends a custom className", async () => {
    view = await mount(
      <KeepPreviousFrame stale={false} className="min-h-0 flex-1" testId="frame">
        x
      </KeepPreviousFrame>,
    );
    expect(byTestId(view.host, "frame").className).toContain("min-h-0 flex-1");
  });
});

function fireKey(target: Element, type: "keydown" | "keyup", key: string): KeyboardEvent {
  const event = new KeyboardEvent(type, { key, bubbles: true, cancelable: true });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}
function fireClick(target: Element): MouseEvent {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

describe("KeepPreviousFrame dim / delayMs / motion", () => {
  it("dim 三档:default 0.6 / strong 0.5 / light 0.75", async () => {
    view = await mount(
      <>
        <KeepPreviousFrame stale testId="d">x</KeepPreviousFrame>
        <KeepPreviousFrame stale dim="strong" testId="s">x</KeepPreviousFrame>
        <KeepPreviousFrame stale dim="light" testId="l">x</KeepPreviousFrame>
      </>,
    );
    expect(byTestId(view.host, "d").className).toContain("opacity-60");
    expect(byTestId(view.host, "s").className).toContain("opacity-50");
    expect(byTestId(view.host, "l").className).toContain("opacity-75");
    expect(byTestId(view.host, "l").getAttribute("data-dim")).toBe("light");
  });

  it("delayMs:到点前不变淡但已拦截;stale 结束立即变亮", async () => {
    const frame = (stale: boolean) => (
      <KeepPreviousFrame stale={stale} delayMs={60} testId="f">
        <button type="button">操作</button>
      </KeepPreviousFrame>
    );
    view = await mount(frame(false));
    await view.rerender(frame(true));
    const el = byTestId(view.host, "f");
    expect(el.className).not.toContain("opacity-60");
    expect(el.className).toContain("pointer-events-none");
    await settle(100);
    expect(el.className).toContain("opacity-60");
    await view.rerender(frame(false));
    expect(el.className).not.toContain("opacity-60");
    await view.rerender(frame(true));
    expect(el.className).not.toContain("opacity-60");
  });

  it("motion=\"none\" 与 MotionPolicy none 不挂过渡;局部 spec 内联时长", async () => {
    view = await mount(
      <>
        <KeepPreviousFrame stale motion="none" testId="a">x</KeepPreviousFrame>
        <MotionPolicy level="none" mirrorToDocument={false}>
          <KeepPreviousFrame stale testId="b">x</KeepPreviousFrame>
        </MotionPolicy>
        <KeepPreviousFrame stale motion={{ duration: 0.4 }} testId="c">x</KeepPreviousFrame>
      </>,
    );
    expect(byTestId(view.host, "a").className).not.toContain("transition-opacity");
    expect(byTestId(view.host, "b").className).not.toContain("transition-opacity");
    expect(byTestId(view.host, "a").className).toContain("opacity-60");
    expect(byTestId(view.host, "c").style.transitionDuration).toBe("0.4s");
  });
});

describe("KeepPreviousFrame click / key blocking while stale", () => {
  it("swallows clicks (including keyboard-synthesized ones) so inner handlers never run", async () => {
    const onClick = vi.fn();
    view = await mount(
      <KeepPreviousFrame stale testId="frame">
        <button type="button" data-test-id="btn" onClick={onClick}>
          下一页
        </button>
      </KeepPreviousFrame>,
    );
    const event = fireClick(byTestId(view.host, "btn"));
    expect(onClick).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it("blocks Enter / Space activation on interactive elements without moving focus", async () => {
    const onKeyDown = vi.fn();
    view = await mount(
      <KeepPreviousFrame stale testId="frame">
        <button type="button" data-test-id="btn" onKeyDown={onKeyDown}>
          下一页
        </button>
        <span role="button" tabIndex={0} data-test-id="aria-btn" onKeyDown={onKeyDown}>
          自定义
        </span>
      </KeepPreviousFrame>,
    );
    const button = byTestId(view.host, "btn");
    button.focus();
    for (const key of ["Enter", " "]) {
      expect(fireKey(button, "keydown", key).defaultPrevented).toBe(true);
    }
    expect(fireKey(button, "keyup", " ").defaultPrevented).toBe(true);
    expect(fireKey(byTestId(view.host, "aria-btn"), "keydown", "Enter").defaultPrevented).toBe(true);
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button);
  });

  it("lets navigation keys and text typing through", async () => {
    const onKeyDown = vi.fn();
    view = await mount(
      <KeepPreviousFrame stale testId="frame">
        <button type="button" data-test-id="btn" onKeyDown={onKeyDown}>
          操作
        </button>
        <input data-test-id="text" onKeyDown={onKeyDown} />
      </KeepPreviousFrame>,
    );
    expect(fireKey(byTestId(view.host, "btn"), "keydown", "Tab").defaultPrevented).toBe(false);
    expect(fireKey(byTestId(view.host, "btn"), "keydown", "ArrowRight").defaultPrevented).toBe(false);
    expect(fireKey(byTestId(view.host, "text"), "keydown", " ").defaultPrevented).toBe(false);
    expect(fireKey(byTestId(view.host, "text"), "keydown", "Enter").defaultPrevented).toBe(false);
    expect(onKeyDown).toHaveBeenCalledTimes(4);
  });
});

describe("KeepPreviousFrame click / key passthrough", () => {
  it("does nothing when not stale", async () => {
    const onClick = vi.fn();
    const onKeyDown = vi.fn();
    view = await mount(
      <KeepPreviousFrame stale={false} testId="frame">
        <button type="button" data-test-id="btn" onClick={onClick} onKeyDown={onKeyDown}>
          操作
        </button>
      </KeepPreviousFrame>,
    );
    const button = byTestId(view.host, "btn");
    expect(fireClick(button).defaultPrevented).toBe(false);
    expect(fireKey(button, "keydown", "Enter").defaultPrevented).toBe(false);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it('interaction="allow" keeps the legacy behaviour: only pointer is blocked by class', async () => {
    const onClick = vi.fn();
    const onKeyDown = vi.fn();
    view = await mount(
      <KeepPreviousFrame stale interaction="allow" testId="frame">
        <button type="button" data-test-id="btn" onClick={onClick} onKeyDown={onKeyDown}>
          操作
        </button>
      </KeepPreviousFrame>,
    );
    const button = byTestId(view.host, "btn");
    expect(byTestId(view.host, "frame").className).toContain("pointer-events-none");
    expect(fireClick(button).defaultPrevented).toBe(false);
    expect(fireKey(button, "keydown", "Enter").defaultPrevented).toBe(false);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it("resumes activation once stale flips off", async () => {
    const onClick = vi.fn();
    const tree = (stale: boolean) => (
      <KeepPreviousFrame stale={stale} testId="frame">
        <button type="button" data-test-id="btn" onClick={onClick}>
          操作
        </button>
      </KeepPreviousFrame>
    );
    view = await mount(tree(true));
    fireClick(byTestId(view.host, "btn"));
    expect(onClick).not.toHaveBeenCalled();
    await view.rerender(tree(false));
    fireClick(byTestId(view.host, "btn"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("KeepPreviousFrame with portal content", () => {
  function PortalFrame({ onClick, onKeyDown, host }: { onClick: () => void; onKeyDown: () => void; host: HTMLElement }) {
    return (
      <KeepPreviousFrame stale testId="frame">
        <button type="button" data-test-id="inside">
          框内
        </button>
        {createPortal(
          <button type="button" data-test-id="portal-btn" onClick={onClick} onKeyDown={onKeyDown}>
            浮层
          </button>,
          host,
        )}
      </KeepPreviousFrame>
    );
  }

  it("lets clicks and Enter / Space from a portal (outside the frame DOM) through", async () => {
    const onClick = vi.fn();
    const onKeyDown = vi.fn();
    const portalHost = document.createElement("div");
    document.body.appendChild(portalHost);
    try {
      view = await mount(<PortalFrame onClick={onClick} onKeyDown={onKeyDown} host={portalHost} />);
      const frame = byTestId(view.host, "frame");
      const portalBtn = byTestId(portalHost, "portal-btn");
      expect(frame.contains(portalBtn)).toBe(false);
      expect(fireClick(portalBtn).defaultPrevented).toBe(false);
      expect(fireKey(portalBtn, "keydown", "Enter").defaultPrevented).toBe(false);
      expect(fireKey(portalBtn, "keyup", " ").defaultPrevented).toBe(false);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onKeyDown).toHaveBeenCalledTimes(1);
      // 框内的照旧被拦。
      expect(fireClick(byTestId(view.host, "inside")).defaultPrevented).toBe(true);
    } finally {
      await view?.unmount();
      view = null;
      portalHost.remove();
    }
  });

  it("does not stop propagation of portal events to document listeners", async () => {
    const portalHost = document.createElement("div");
    document.body.appendChild(portalHost);
    const onDocClick = vi.fn();
    document.addEventListener("click", onDocClick);
    try {
      view = await mount(<PortalFrame onClick={vi.fn()} onKeyDown={vi.fn()} host={portalHost} />);
      fireClick(byTestId(portalHost, "portal-btn"));
      expect(onDocClick).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener("click", onDocClick);
      await view?.unmount();
      view = null;
      portalHost.remove();
    }
  });
});
