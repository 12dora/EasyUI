// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { DURATION } from "../motion";
import { MotionPolicy } from "../motion-policy";
import { CollapseReveal, ConditionalReveal } from "./collapse-reveal";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  installReducedMotion(false);
  await view?.unmount();
  view = null;
});

const panel = (open: boolean, motion?: "none" | "subtle") => (
  <CollapseReveal open={open} motion={motion} testId="c">
    明细
  </CollapseReveal>
);

describe("CollapseReveal motion", () => {
  it("keeps the legacy page-duration exit at level default (no inline timing)", async () => {
    view = await mount(panel(true));
    expect(byTestId(view.host, "c").getAttribute("style")).toBeNull();
    await view.rerender(panel(false));
    expect(byTestId(view.host, "c").dataset.open).toBe("false");
    await settle(Math.round(DURATION.page * 1000) - 120);
    expect(view.host.querySelector("[data-test-id='c']")).not.toBeNull();
    await settle(200);
    expect(view.host.querySelector("[data-test-id='c']")).toBeNull();
  });

  it("unmounts right after close for motion none, level none and reduced motion", async () => {
    view = await mount(panel(true, "none"));
    expect(byTestId(view.host, "c").style.transition).toBe("none");
    await view.rerender(panel(false, "none"));
    await settle(10);
    expect(view.host.querySelector("[data-test-id='c']")).toBeNull();
    await view.unmount();
    view = await mount(<MotionPolicy level="none">{panel(true)}</MotionPolicy>);
    await view.rerender(<MotionPolicy level="none">{panel(false)}</MotionPolicy>);
    await settle(10);
    expect(view.host.querySelector("[data-test-id='c']")).toBeNull();
    await view.unmount();
    installReducedMotion(true);
    view = await mount(panel(true));
    await view.rerender(panel(false));
    await settle(10);
    expect(view.host.querySelector("[data-test-id='c']")).toBeNull();
  });

  it("uses the subtle exit duration when closing", async () => {
    view = await mount(panel(true, "subtle"));
    await view.rerender(panel(false, "subtle"));
    const duration = parseFloat(byTestId(view.host, "c").style.transitionDuration);
    expect(duration).toBeLessThan(DURATION.page);
    await settle(Math.round(duration * 1000) + 40);
    expect(view.host.querySelector("[data-test-id='c']")).toBeNull();
  });

  it("默认模式展开也有动画:先按收起几何提交一帧,再切到打开", async () => {
    view = await mount(panel(false));
    expect(view.host.querySelector("[data-test-id='c']")).toBeNull();
    const seen: string[] = [];
    const collect = (records: MutationRecord[]) => {
      for (const record of records) if (record.type === "attributes" && record.oldValue !== null) seen.push(record.oldValue);
    };
    const observer = new MutationObserver(collect);
    observer.observe(view.host, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
    await view.rerender(panel(true));
    collect(observer.takeRecords());
    observer.disconnect();
    expect(seen.some((cls) => cls.includes("easy-collapse-closed"))).toBe(true);
    expect(byTestId(view.host, "c").className).toContain("easy-collapse-open");
  });

  it("首次挂载即打开的不重新展开(SSR / 首屏内容);motion none 直接打开", async () => {
    view = await mount(panel(true));
    expect(byTestId(view.host, "c").className).toContain("easy-collapse-open");
    await view.unmount();
    view = await mount(panel(false, "none"));
    await view.rerender(panel(true, "none"));
    expect(byTestId(view.host, "c").className).toContain("easy-collapse-open");
  });

  it("收起后高度过渡结束(transitionend)即卸载,不必等兜底计时", async () => {
    view = await mount(panel(true));
    await view.rerender(panel(false));
    const node = byTestId(view.host, "c");
    const event = new Event("transitionend", { bubbles: true });
    Object.defineProperty(event, "propertyName", { value: "grid-template-rows" });
    await settle(1);
    await act(async () => {
      node.dispatchEvent(event);
    });
    expect(view.host.querySelector("[data-test-id='c']")).toBeNull();
  });
});

describe("CollapseReveal keepMounted opening", () => {
  const kept = (open: boolean) => (
    <CollapseReveal open={open} keepMounted testId="k">
      明细
    </CollapseReveal>
  );

  it("常驻挂载展开与从无到有同一路径:先提交收起帧并强制布局,再切到打开", async () => {
    view = await mount(kept(false));
    await view.rerender(kept(true));
    await view.rerender(kept(false));
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    await view.rerender(kept(true));
    expect(rect).toHaveBeenCalled();
    rect.mockRestore();
    expect(byTestId(view.host, "k").className).toContain("easy-collapse-open");
  });

  it("减弱动效时常驻挂载展开不走起始帧", async () => {
    installReducedMotion(true);
    view = await mount(kept(false));
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    await view.rerender(kept(true));
    expect(rect).not.toHaveBeenCalled();
    rect.mockRestore();
    expect(byTestId(view.host, "k").className).toContain("easy-collapse-open");
  });
});

describe("CollapseReveal closing modes, ConditionalReveal & animateOnMount", () => {
  it("closing=content(默认): 宿主传 null 仍保留最后内容至退场结束;退场途中重开从当前高度无缝继续且不重挂载", async () => {
    const onMount = vi.fn();
    const onUnmount = vi.fn();
    function Probe({ label }: { label: string }) {
      useEffect(() => {
        onMount();
        return () => onUnmount();
      }, []);
      return <span data-test-id="probe">{label}</span>;
    }
    const render = (value: string | null) => (
      <CollapseReveal open={Boolean(value)} testId="cc">
        {value ? <Probe label={value} /> : null}
      </CollapseReveal>
    );
    view = await mount(render("条款 A"));
    const probeBefore = byTestId(view.host, "probe");
    expect(onMount).toHaveBeenCalledTimes(1);

    // 关闭且宿主传 null:保留最后一次打开的活节点(inert + aria-hidden)直至退场结束
    await view.rerender(render(null));
    expect(byTestId(view.host, "cc").dataset.open).toBe("false");
    expect(byTestId(view.host, "cc").getAttribute("aria-hidden")).toBe("true");
    expect(byTestId(view.host, "probe")).toBe(probeBefore);
    expect(onUnmount).not.toHaveBeenCalled();

    // 退场途中重新打开:不重新触发起始收起帧(getBoundingClientRect 不被调用),不重挂载
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    await view.rerender(render("条款 A"));
    expect(rect).not.toHaveBeenCalled();
    rect.mockRestore();
    expect(byTestId(view.host, "cc").className).toContain("easy-collapse-open");
    expect(byTestId(view.host, "probe")).toBe(probeBefore);
    expect(onMount).toHaveBeenCalledTimes(1);
    expect(onUnmount).not.toHaveBeenCalled();

    // 真正收完后卸载
    await view.rerender(render(null));
    const node = byTestId(view.host, "cc");
    const event = new Event("transitionend", { bubbles: true });
    Object.defineProperty(event, "propertyName", { value: "grid-template-rows" });
    await act(async () => {
      node.dispatchEvent(event);
    });
    expect(onUnmount).toHaveBeenCalledTimes(1);
    expect(view.host.querySelector("[data-test-id='cc']")).toBeNull();
  });

  it("ConditionalReveal(closing=space): 关闭瞬间立即卸载子节点,退场期间仅以空占位收起释放的高度", async () => {
    const onUnmount = vi.fn();
    function FieldProbe() {
      useEffect(() => () => onUnmount(), []);
      return <input name="clause" required data-test-id="cond-input" defaultValue="特殊条款" />;
    }
    const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({
      width: 300,
      height: 48,
      top: 0,
      left: 0,
      right: 300,
      bottom: 48,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }));
    const render = (open: boolean) => (
      <ConditionalReveal open={open} testId="cond">
        {open ? <FieldProbe /> : null}
      </ConditionalReveal>
    );
    view = await mount(render(true));
    expect(byTestId(view.host, "cond-input")).not.toBeNull();

    await view.rerender(render(false));
    rectSpy.mockRestore();
    // 真实字段立即卸载(既不校验也不提交),仅保留纯高度占位
    expect(onUnmount).toHaveBeenCalledTimes(1);
    expect(view.host.querySelector("[data-test-id='cond-input']")).toBeNull();
    const spacer = view.host.querySelector<HTMLElement>("[data-part='collapse-reveal-spacer']")!;
    expect(spacer).not.toBeNull();
    expect(spacer.style.height).toBe("48px");

    const node = byTestId(view.host, "cond");
    const event = new Event("transitionend", { bubbles: true });
    Object.defineProperty(event, "propertyName", { value: "grid-template-rows" });
    await act(async () => {
      node.dispatchEvent(event);
    });
    expect(view.host.querySelector("[data-test-id='cond']")).toBeNull();
  });

  it("animateOnMount: 首次挂载即打开时也提交收起帧再展开", async () => {
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    view = await mount(
      <CollapseReveal open animateOnMount testId="aom">
        追加页
      </CollapseReveal>,
    );
    expect(rect).toHaveBeenCalled();
    rect.mockRestore();
    expect(byTestId(view.host, "aom").className).toContain("easy-collapse-open");
  });
});
