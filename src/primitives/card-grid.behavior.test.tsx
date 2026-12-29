// @vitest-environment happy-dom
/**
 * 用户风险:卡片网格首屏错峰入场,但每次刷新数据都重播一遍(闪);删除卡片时宿主套的 AnimatePresence
 * 被网格项吞掉、退场播不出来;或普通子元素的 DOM 结构变了,等高 / 对齐几何测试失效。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy, MOTION_PRESETS } from "../motion-policy";
import { CardGrid, CardGridItem } from "./card-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

function items(host: ParentNode): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>("[data-part='card-grid-item']"));
}

function delays(host: ParentNode): string[] {
  return items(host).map((item) => item.style.getPropertyValue("--easy-motion-delay"));
}

const enter = MOTION_PRESETS.default.enter;
const exitMs = Math.round(MOTION_PRESETS.default.exit.duration * 1000) + 50;

function grid(keys: string[], props: { motion?: "none" } = {}) {
  return (
    <CardGrid testId="grid" {...props}>
      {keys.map((key) => (
        <div key={key} data-card={key}>
          {key}
        </div>
      ))}
    </CardGrid>
  );
}


async function animationEnd(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new Event("animationend", { bubbles: true }));
  });
}

describe("CardGrid 入场", () => {
  it("普通子元素仍各包一层 h-full min-w-0 网格项,首次挂载带入场类并按序号错峰", async () => {
    view = await mount(grid(["a", "b", "c"]));
    const cells = items(view.host);
    expect(cells).toHaveLength(3);
    for (const cell of cells) {
      expect(cell.className.split(/\s+/)).toEqual(expect.arrayContaining(["h-full", "min-w-0", "easy-motion-enter"]));
      expect(cell.firstElementChild?.getAttribute("data-card")).not.toBeNull();
    }
    expect(delays(view.host)).toEqual(["0ms", `${enter.stagger}ms`, `${2 * enter.stagger}ms`]);
    expect(cells[0]?.style.getPropertyValue("--easy-motion-duration")).toBe(`${enter.duration}s`);
  });

  it("刷新数据(重渲染):已有项不重排延迟、元素不重挂载;后来新增的项单独入场、无延迟", async () => {
    view = await mount(grid(["a", "b"]));
    const [first] = items(view.host);
    await settle(5);
    await view.rerender(grid(["a", "b", "c"]));
    const cells = items(view.host);
    expect(cells[0]).toBe(first);
    expect(delays(view.host)).toEqual(["0ms", `${enter.stagger}ms`, "0ms"]);
    expect(cells[2]?.className).toContain("easy-motion-enter");
  });

  it("网格项入场动画结束后摘掉类与变量;子元素冒泡的 animationend 不算", async () => {
    view = await mount(grid(["a", "b"]));
    const [first, second] = items(view.host);
    await animationEnd(first?.firstElementChild as Element);
    expect(first?.className).toContain("easy-motion-enter");
    await animationEnd(first as HTMLElement);
    expect(first?.className).toBe("h-full min-w-0");
    expect(first?.getAttribute("style")).toBeNull();
    expect(second?.className).toContain("easy-motion-enter");
  });

  it("超过 staggerMax 的项共用最后一档延迟", async () => {
    const keys = Array.from({ length: enter.staggerMax + 3 }, (_, index) => `k${index}`);
    view = await mount(grid(keys));
    const last = delays(view.host).at(-1);
    expect(last).toBe(`${enter.staggerMax * enter.stagger}ms`);
  });

  it("motion=none / MotionPolicy none / 系统减少动效:不带入场类与样式", async () => {
    view = await mount(grid(["a"], { motion: "none" }));
    expect(items(view.host)[0]?.className).toBe("h-full min-w-0");
    expect(items(view.host)[0]?.getAttribute("style")).toBeNull();
    await view.unmount();
    view = await mount(<MotionPolicy level="none">{grid(["a"])}</MotionPolicy>);
    expect(items(view.host)[0]?.className).toBe("h-full min-w-0");
    await view.unmount();
    installReducedMotion(true);
    view = await mount(grid(["a"]));
    expect(items(view.host)[0]?.className).toBe("h-full min-w-0");
  });

  it("null 子元素被跳过,网格本身结构与类名不变", async () => {
    view = await mount(
      <CardGrid testId="grid" columns={2} gap="lg">
        <div key="a">A</div>
        {null}
      </CardGrid>,
    );
    const root = byTestId(view.host, "grid");
    expect(root.dataset.part).toBe("card-grid");
    expect(root.className).toContain("gap-[var(--ui-gap-lg,16px)]");
    expect(items(view.host)).toHaveLength(1);
  });
});

describe("CardGridItem 退场", () => {
  function presence(exiting: boolean, onExited: () => void, motion?: "none") {
    return (
      <CardGrid motion={motion}>
        <CardGridItem key="a" exiting={exiting} onExited={onExited}>
          <div data-card="a">A</div>
        </CardGridItem>
        <div key="b">B</div>
      </CardGrid>
    );
  }

  it("CardGridItem 不被二次包裹:网格项直接是它,保留 data-part", async () => {
    view = await mount(presence(false, () => undefined));
    const cells = items(view.host);
    expect(cells).toHaveLength(2);
    expect(cells[0]?.firstElementChild?.getAttribute("data-card")).toBe("a");
    expect(cells[0]?.querySelector("[data-part='card-grid-item']")).toBeNull();
  });

  it("exiting=true:只动 opacity/transform,淡出 + 缩小 0.98,时长 + 50ms 后调 onExited 一次", async () => {
    const onExited = vi.fn();
    view = await mount(presence(false, onExited));
    const cell = items(view.host)[0] as HTMLElement;
    expect(cell.hasAttribute("inert")).toBe(false);
    expect(cell.hasAttribute("aria-hidden")).toBe(false);
    expect(cell.style.transitionProperty).toBe("opacity, transform");
    await view.rerender(presence(true, onExited));
    expect(cell.dataset.exiting).toBe("true");
    expect(cell.hasAttribute("inert")).toBe(true);
    expect(cell.getAttribute("aria-hidden")).toBe("true");
    expect(cell.style.opacity).toBe("0");
    expect(cell.style.transform).toBe("scale(0.98)");
    expect(onExited).not.toHaveBeenCalled();
    await settle(exitMs + 20);
    expect(onExited).toHaveBeenCalledTimes(1);
    await settle(exitMs);
    expect(onExited).toHaveBeenCalledTimes(1);
  });

  it("退场途中宿主重渲染不重置兜底计时", async () => {
    const onExited = vi.fn();
    view = await mount(presence(true, onExited));
    await settle(exitMs - 60);
    await view.rerender(presence(true, onExited));
    await settle(80);
    expect(onExited).toHaveBeenCalledTimes(1);
  });

  it("motion=none:退场下一拍即调 onExited,无过渡样式", async () => {
    const onExited = vi.fn();
    view = await mount(presence(true, onExited, "none"));
    const cell = items(view.host)[0] as HTMLElement;
    expect(cell.style.transitionProperty).toBe("");
    await settle(5);
    expect(onExited).toHaveBeenCalledTimes(1);
  });

  it("网格外单独使用也渲染网格项", async () => {
    view = await mount(
      <CardGridItem>
        <span>独立</span>
      </CardGridItem>,
    );
    const [cell] = items(view.host);
    expect(cell?.textContent).toBe("独立");
    expect(cell?.className).toContain("easy-motion-enter");
    expect(cell?.style.getPropertyValue("--easy-motion-delay")).toBe("0ms");
  });
});
