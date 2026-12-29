// @vitest-environment happy-dom
/**
 * 用户风险:列表行的动效 —— 删除时收起时长与通知时机不一致(跳变 / 拖尾),首屏错峰在刷新或面板再显示时重播,
 * 关掉动效(none / 减少动效)后仍在动。行布局本身见 list-row.behavior.test.tsx。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy, MOTION_PRESETS } from "../motion-policy";
import { List, ListRow } from "./list-row";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render(node: ReactNode): Promise<HTMLDivElement> {
  view = await mount(node);
  return view.host;
}

function part(host: ParentNode, name: string): HTMLElement {
  const element = host.querySelector(`[data-part='${name}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-part='${name}']`);
  return element;
}

function parts(host: ParentNode, name: string): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>(`[data-part='${name}']`));
}

describe("ListRow exiting", () => {
  afterEach(() => installReducedMotion(false));

  it("exiting=false 时展开;置 true 后收起并在动画结束后调 onExited", async () => {
    installReducedMotion(false);
    const onExited = vi.fn();
    const row = (exiting: boolean) => (
      <List>
        <ListRow title="甲" exiting={exiting} onExited={onExited} />
      </List>
    );
    const host = await render(row(false));
    const li = part(host, "list-row");
    expect(li.querySelector(".easy-collapse")?.getAttribute("data-open")).toBe("true");
    await view?.rerender(row(true));
    expect(part(host, "list-row").tagName).toBe("LI");
    expect(li.dataset.exiting).toBe("true");
    expect(li.querySelector(".easy-collapse")?.getAttribute("data-open")).toBe("false");
    expect(onExited).not.toHaveBeenCalled();
    await settle(350);
    expect(onExited).toHaveBeenCalledTimes(1);
  });

  it("减少动效时 onExited 立即触发", async () => {
    installReducedMotion(true);
    const onExited = vi.fn();
    await render(
      <List>
        <ListRow title="甲" exiting onExited={onExited} />
      </List>,
    );
    await settle(5);
    expect(onExited).toHaveBeenCalledTimes(1);
  });

  it("List motion 同时作用于收起:收起容器与 onExited 计时用同一个 exit 时长", async () => {
    installReducedMotion(false);
    const onExited = vi.fn();
    const row = (exiting: boolean) => (
      <List motion={{ duration: 0.05 }}>
        <ListRow title="甲" exiting={exiting} onExited={onExited} />
      </List>
    );
    const host = await render(row(false));
    await view?.rerender(row(true));
    const collapse = part(host, "list-row").querySelector<HTMLElement>(".easy-collapse");
    expect(collapse?.style.transitionDuration).toBe("0.05s");
    await settle(30);
    expect(onExited).not.toHaveBeenCalled();
    await settle(60);
    expect(onExited).toHaveBeenCalledTimes(1);
  });

  it("默认策略:收起时长取 exit 档,onExited 在其后触发", async () => {
    installReducedMotion(false);
    const onExited = vi.fn();
    const exitMs = Math.round(MOTION_PRESETS.default.exit.duration * 1000);
    await render(
      <List>
        <ListRow title="甲" exiting onExited={onExited} />
      </List>,
    );
    await settle(exitMs - 40);
    expect(onExited).not.toHaveBeenCalled();
    await settle(80);
    expect(onExited).toHaveBeenCalledTimes(1);
  });

  it("MotionPolicy level=none 时 onExited 立即触发", async () => {
    installReducedMotion(false);
    const onExited = vi.fn();
    await render(
      <MotionPolicy level="none">
        <List>
          <ListRow title="甲" exiting onExited={onExited} />
        </List>
      </MotionPolicy>,
    );
    await settle(5);
    expect(onExited).toHaveBeenCalledTimes(1);
  });

  it("收起容器向两侧外扩 8px、内层补回;li 退场时分隔线透明", async () => {
    const host = await render(
      <List divided>
        <ListRow title="甲" onClick={() => undefined} exiting={false} />
      </List>,
    );
    const li = part(host, "list-row");
    const collapse = li.querySelector<HTMLElement>(".easy-collapse");
    expect(collapse?.className).toContain("-mx-2");
    expect(collapse?.querySelector(".easy-collapse-inner > .px-2")).not.toBeNull();
    expect(li.className).toContain("data-[exiting=true]:border-transparent");
  });

  it("只给 onExited 也包收起容器,exiting 从缺省变 true 仍有动画", async () => {
    installReducedMotion(false);
    const onExited = vi.fn();
    const row = (exiting?: boolean) => (
      <List>
        <ListRow title="甲" exiting={exiting} onExited={onExited} />
      </List>
    );
    const host = await render(row());
    const li = part(host, "list-row");
    expect(li.querySelector(".easy-collapse")?.getAttribute("data-open")).toBe("true");
    await view?.rerender(row(true));
    expect(li.querySelector(".easy-collapse")?.getAttribute("data-open")).toBe("false");
    await settle(350);
    expect(onExited).toHaveBeenCalledTimes(1);
  });
});


async function animationEnd(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new Event("animationend", { bubbles: true }));
  });
}

describe("List 首次挂载错峰入场", () => {
  const enter = MOTION_PRESETS.default.enter;
  afterEach(() => installReducedMotion(false));

  function rows(keys: string[], motion?: "none") {
    return (
      <List motion={motion} testId="list">
        {keys.map((key) => (
          <ListRow key={key} title={key} />
        ))}
      </List>
    );
  }

  function delays(host: ParentNode): string[] {
    return parts(host, "list-row").map((row) => row.style.getPropertyValue("--easy-motion-delay"));
  }

  it("首次挂载:每行带入场类,延迟按序号递增,写入时长变量", async () => {
    installReducedMotion(false);
    const host = await render(rows(["甲", "乙", "丙"]));
    const lis = parts(host, "list-row");
    for (const li of lis) expect(li.className.split(/\s+/)).toEqual(expect.arrayContaining(["min-w-0", "easy-motion-enter"]));
    expect(delays(host)).toEqual(["0ms", `${enter.stagger}ms`, `${2 * enter.stagger}ms`]);
    expect(lis[0]?.style.getPropertyValue("--easy-motion-duration")).toBe(`${enter.duration}s`);
  });

  it("刷新数据:已有行元素不重挂载、延迟不变;后来新增的行单独入场、无延迟", async () => {
    installReducedMotion(false);
    const host = await render(rows(["甲", "乙"]));
    const [first] = parts(host, "list-row");
    await settle(5);
    await view?.rerender(rows(["甲", "乙", "丙"]));
    const lis = parts(host, "list-row");
    expect(lis[0]).toBe(first);
    expect(delays(host)).toEqual(["0ms", `${enter.stagger}ms`, "0ms"]);
    expect(lis[2]?.className).toContain("easy-motion-enter");
  });

  it("本行入场动画结束后摘掉类与变量(隐藏面板再显示不会重播);子元素冒泡的 animationend 不算", async () => {
    installReducedMotion(false);
    const host = await render(rows(["甲", "乙"]));
    const [first, second] = parts(host, "list-row");
    await animationEnd(part(first as HTMLElement, "list-row-title"));
    expect(first?.className).toContain("easy-motion-enter");
    await animationEnd(first as HTMLElement);
    expect(first?.className).toBe("min-w-0");
    expect(first?.style.getPropertyValue("--easy-motion-delay")).toBe("");
    expect(second?.className).toContain("easy-motion-enter");
    await view?.rerender(rows(["甲", "乙"]));
    expect(first?.className).toBe("min-w-0");
  });

  it("超过 staggerMax 的行共用最后一档延迟", async () => {
    installReducedMotion(false);
    const keys = Array.from({ length: enter.staggerMax + 2 }, (_, index) => `行${index}`);
    const host = await render(rows(keys));
    expect(delays(host).at(-1)).toBe(`${enter.staggerMax * enter.stagger}ms`);
  });

  it("motion=none、MotionPolicy none、系统减少动效:不带入场类与样式", async () => {
    installReducedMotion(false);
    let host = await render(rows(["甲"], "none"));
    expect(part(host, "list-row").className).toBe("min-w-0");
    expect(part(host, "list-row").getAttribute("style")).toBeNull();
    await view?.unmount();
    host = await render(<MotionPolicy level="none">{rows(["甲"])}</MotionPolicy>);
    expect(part(host, "list-row").className).toBe("min-w-0");
    await view?.unmount();
    installReducedMotion(true);
    host = await render(rows(["甲"]));
    expect(part(host, "list-row").className).toBe("min-w-0");
  });

  it("List 之外单独使用的行没有入场动效", async () => {
    installReducedMotion(false);
    const host = await render(<ListRow title="孤行" />);
    expect(part(host, "list-row").className).toBe("min-w-0");
  });
});
