// @vitest-environment happy-dom
/**
 * HoverCard 富内容(interactive):键盘进出浮层、焦点离开即关、点外面关闭。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { HoverCard } from "./hover-card";
import { panel, pointer, press, pressEscape } from "./hover-card-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("HoverCard 富内容(interactive)", () => {
  async function renderRich() {
    view = await mount(
      <>
      <HoverCard
        interactive
        title="关联单据"
        testId="card"
        content={
          <ul>
            <li><a href="#a" data-test-id="first">单据 A</a></li>
            <li><a href="#b" data-test-id="last">单据 B</a></li>
          </ul>
        }
      >
        <button type="button" data-test-id="btn">2 张</button>
      </HoverCard>
      <button type="button" data-test-id="after">下一项</button>
      </>,
    );
    return byTestId(view.host, "btn");
  }

  it("dialog 角色、标题作读屏名;触发点 aria-expanded / aria-controls;内容限高内部滚动", async () => {
    const button = await renderRich();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.hasAttribute("aria-describedby")).toBe(false);
    await act(async () => button.focus());
    const card = panel()!;
    expect(card.getAttribute("role")).toBe("dialog");
    expect(card.getAttribute("aria-label")).toBe("关联单据");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-controls")).toBe(card.id);
    expect(card.querySelector(".max-h-80.overflow-y-auto")).not.toBeNull();
    expect(card.className).toContain("text-caption");
  });

  it("聚焦只显示浮层,Tab 不被拦截(一次就到下一个元素),焦点离开即关", async () => {
    const button = await renderRich();
    await act(async () => button.focus());
    expect(panel()).not.toBeNull();
    expect(await press(button, "Tab")).toBe(false);
    expect(document.activeElement).toBe(button);
    await act(async () => byTestId(view!.host, "after").focus());
    expect(panel()).toBeNull();
  });

  it("↓ 进入浮层第一项,焦点在浮层里不关;Tab 出最后一项去触发点之后的元素并关闭", async () => {
    const button = await renderRich();
    await act(async () => button.focus());
    expect(await press(button, "ArrowDown")).toBe(true);
    const first = byTestId(document.body, "first");
    expect(document.activeElement).toBe(first);
    expect(panel()).not.toBeNull();

    const last = byTestId(document.body, "last");
    await act(async () => last.focus());
    expect(panel()).not.toBeNull();
    expect(await press(last, "Tab")).toBe(true);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(byTestId(view!.host, "after"));
  });

  it("Tab 出最后一项时下一个元素聚焦失败(CSS 隐藏):回到触发点,焦点不掉到 body", async () => {
    const button = await renderRich();
    const after = byTestId(view!.host, "after");
    after.focus = () => undefined;
    await act(async () => button.focus());
    await press(button, "ArrowDown");
    const last = byTestId(document.body, "last");
    await act(async () => last.focus());
    expect(await press(last, "Tab")).toBe(true);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("Shift+Tab 出第一项:回到触发点并关闭,不重新打开", async () => {
    const button = await renderRich();
    await act(async () => button.focus());
    await press(button, "ArrowDown");
    const first = byTestId(document.body, "first");
    expect(await press(first, "Tab", true)).toBe(true);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});

describe("HoverCard 富内容键盘续", () => {
  async function renderRich() {
    view = await mount(
      <>
      <HoverCard
        interactive
        title="关联单据"
        testId="card"
        content={
          <ul>
            <li><a href="#a" data-test-id="first">单据 A</a></li>
            <li><a href="#b" data-test-id="last">单据 B</a></li>
          </ul>
        }
      >
        <button type="button" data-test-id="btn">2 张</button>
      </HoverCard>
      <button type="button" data-test-id="after">下一项</button>
      </>,
    );
    return byTestId(view.host, "btn");
  }

  it("浮层没开时按 ↓:先打开再把焦点移进第一项", async () => {
    const button = await renderRich();
    await act(async () => button.focus());
    await pressEscape(button);
    expect(panel()).toBeNull();
    await press(button, "ArrowDown");
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(byTestId(document.body, "first"));
  });

  it("span 触发点补 role=button(aria-expanded 有角色可依),Enter 进入浮层", async () => {
    view = await mount(
      <HoverCard interactive content={<a href="#a" data-test-id="first">单据 A</a>} testId="card">
        <span data-test-id="text">3 人</span>
      </HoverCard>,
    );
    const text = byTestId(view.host, "text");
    expect(text.getAttribute("role")).toBe("button");
    expect(text.getAttribute("tabindex")).toBe("0");
    expect(text.getAttribute("aria-haspopup")).toBe("dialog");
    await act(async () => text.focus());
    // 没有标题时浮层以触发元素的文字为读屏名。
    expect(panel()?.getAttribute("aria-label")).toBe("3 人");
    expect(await press(text, "Enter")).toBe(true);
    expect(document.activeElement).toBe(byTestId(document.body, "first"));
  });

  it("焦点在浮层里时指针离开(触发点 / 浮层)不关,焦点不掉到 body", async () => {
    vi.useFakeTimers();
    const button = await renderRich();
    await pointer(button, "pointerenter");
    await act(async () => button.focus());
    await press(button, "ArrowDown");
    const first = byTestId(document.body, "first");
    expect(document.activeElement).toBe(first);
    await pointer(button, "pointerleave");
    await pointer(panel()!, "pointerenter");
    await pointer(panel()!, "pointerleave");
    await act(async () => vi.advanceTimersByTime(500));
    expect(panel()).not.toBeNull();
    expect(document.activeElement).toBe(first);
  });

  it("焦点在浮层里按 Escape:关闭并把焦点交还触发点", async () => {
    const button = await renderRich();
    await act(async () => button.focus());
    const first = byTestId(document.body, "first");
    await act(async () => first.focus());
    await pressEscape(first);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("点外面关闭(鼠标与触屏)", async () => {
    const button = await renderRich();
    await act(async () => button.focus());
    await act(async () => {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    expect(panel()).toBeNull();
    await act(async () => button.blur());

    const tap = async (el: Element) => {
      await act(async () => {
        el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
      });
      await act(async () => (el as HTMLElement).click());
    };
    await tap(button);
    expect(panel()).not.toBeNull();
    await act(async () => {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
    });
    expect(panel()).toBeNull();
  });
});
