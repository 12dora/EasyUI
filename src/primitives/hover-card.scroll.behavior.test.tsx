// @vitest-environment happy-dom
/**
 * HoverCard interactive + 静态长名单:内容里没有可 Tab 的项时键盘也能进浮层正文滚动;
 * 宿主自己给了 tabIndex 的 span 触发点照样补 role="button"。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { HoverCard } from "./hover-card";
import { panel, press, pressEscape } from "./hover-card-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const NAMES = Array.from({ length: 40 }, (_, index) => `成员 ${index + 1}`);

function roster() {
  return (
    <ul>
      {NAMES.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  );
}

function body(): HTMLElement | null {
  return panel()?.querySelector<HTMLElement>("[data-part='hover-card-body']") ?? null;
}

async function renderRoster(trigger = <button type="button" data-test-id="btn">40 人</button>) {
  view = await mount(
    <>
      <HoverCard interactive title="参与人" testId="card" content={roster()}>
        {trigger}
      </HoverCard>
      <button type="button" data-test-id="after">下一项</button>
    </>,
  );
}

describe("HoverCard 静态长名单的键盘滚动", () => {
  it("↓ 进入可滚动正文(tabIndex=-1,不进 Tab 序列),焦点在里面浮层不关", async () => {
    await renderRoster();
    const button = byTestId(view!.host, "btn");
    await act(async () => button.focus());
    expect(await press(button, "ArrowDown")).toBe(true);
    const scroller = body();
    expect(scroller).not.toBeNull();
    expect(scroller!.className).toContain("overflow-y-auto");
    expect(scroller!.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(scroller);
    expect(panel()).not.toBeNull();
  });

  it("浮层没开时按 ↓:先打开再聚焦正文", async () => {
    await renderRoster();
    const button = byTestId(view!.host, "btn");
    await act(async () => button.focus());
    await pressEscape(button);
    expect(panel()).toBeNull();
    await press(button, "ArrowDown");
    expect(document.activeElement).toBe(body());
  });

  it("正文里 Tab 去触发点之后的元素并关闭;Shift+Tab / Esc 回触发点", async () => {
    await renderRoster();
    const button = byTestId(view!.host, "btn");
    await act(async () => button.focus());
    await press(button, "ArrowDown");
    expect(await press(body()!, "Tab")).toBe(true);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(byTestId(view!.host, "after"));

    await act(async () => button.focus());
    await press(button, "ArrowDown");
    expect(await press(body()!, "Tab", true)).toBe(true);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button);

    await act(async () => button.blur());
    await act(async () => button.focus());
    await press(button, "ArrowDown");
    await pressEscape(body()!);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("有可 Tab 项时仍进第一项;非交互浮层的正文不可聚焦", async () => {
    view = await mount(
      <>
        <HoverCard interactive testId="card" content={<a href="#a" data-test-id="first">单据 A</a>}>
          <button type="button" data-test-id="btn">1 张</button>
        </HoverCard>
        <HoverCard testId="tip" content="说明">
          <button type="button" data-test-id="plain">说明</button>
        </HoverCard>
      </>,
    );
    const button = byTestId(view.host, "btn");
    await act(async () => button.focus());
    await press(button, "ArrowDown");
    expect(document.activeElement).toBe(byTestId(document.body, "first"));
    await act(async () => byTestId(view!.host, "plain").focus());
    expect(panel("tip")?.querySelector("[tabindex]")).toBeNull();
  });
});

describe("HoverCard 触发点角色", () => {
  it("宿主写了 tabIndex={0} 的 span:补 role=button,Enter 进正文;tabindex 不动", async () => {
    await renderRoster(
      <span tabIndex={0} data-test-id="text">
        40 人
      </span>,
    );
    const text = byTestId(view!.host, "text");
    expect(text.getAttribute("role")).toBe("button");
    expect(text.getAttribute("tabindex")).toBe("0");
    await act(async () => text.focus());
    expect(await press(text, "Enter")).toBe(true);
    expect(document.activeElement).toBe(body());
  });

  it("宿主写了 role / tabIndex=-1、原生按钮、非交互浮层:不补角色", async () => {
    view = await mount(
      <>
        <HoverCard interactive content={roster()}>
          <span role="link" tabIndex={0} data-test-id="own-role">甲</span>
        </HoverCard>
        <HoverCard interactive content={roster()}>
          <span tabIndex={-1} data-test-id="minus">乙</span>
        </HoverCard>
        <HoverCard interactive content={roster()}>
          <button type="button" data-test-id="native">丙</button>
        </HoverCard>
        <HoverCard content="说明">
          <span tabIndex={0} data-test-id="tip">丁</span>
        </HoverCard>
      </>,
    );
    expect(byTestId(view.host, "own-role").getAttribute("role")).toBe("link");
    expect(byTestId(view.host, "minus").hasAttribute("role")).toBe(false);
    expect(byTestId(view.host, "native").hasAttribute("role")).toBe(false);
    expect(byTestId(view.host, "tip").hasAttribute("role")).toBe(false);
  });

  it("内容变空:撤掉补的 role,宿主自己的 tabindex 保留", async () => {
    const node = (content: string) => (
      <HoverCard interactive content={content}>
        <span tabIndex={0} data-test-id="text">
          40 人
        </span>
      </HoverCard>
    );
    view = await mount(node("名单"));
    const text = byTestId(view.host, "text");
    expect(text.getAttribute("role")).toBe("button");
    await view.rerender(node(""));
    expect(text.hasAttribute("role")).toBe(false);
    expect(text.getAttribute("tabindex")).toBe("0");
  });
});
