// @vitest-environment happy-dom
/**
 * User risk: 表格单元格里的富列表、禁用按钮的原因只靠 hover 才能看到 —— 键盘、触屏、读屏用户拿不到;
 * 指针从触发点移向浮层时浮层先关掉,长列表里的链接点不到。这里钉住 HoverCard 纯文字(tooltip)接线。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { HoverCard } from "./hover-card";
import { panel, pointer, pressEscape } from "./hover-card-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("HoverCard 纯文字(tooltip)", () => {
  it("悬停打开、离开后延迟关闭;移进浮层不关", async () => {
    vi.useFakeTimers();
    view = await mount(
      <HoverCard content="共 3 位审批人" testId="card">
        <a href="#x" data-test-id="link">审批人</a>
      </HoverCard>,
    );
    const link = byTestId(view.host, "link");
    await pointer(link, "pointerenter");
    expect(panel()?.getAttribute("role")).toBe("tooltip");

    await pointer(link, "pointerleave");
    await pointer(panel()!, "pointerenter");
    await act(async () => vi.advanceTimersByTime(500));
    expect(panel()).not.toBeNull();

    await pointer(panel()!, "pointerleave");
    await act(async () => vi.advanceTimersByTime(500));
    expect(panel()).toBeNull();
  });

  it("openDelay 只延迟鼠标悬停;键盘聚焦立即打开,失焦关闭", async () => {
    vi.useFakeTimers();
    view = await mount(
      <HoverCard content="说明" openDelay={300} testId="card">
        <button type="button" data-test-id="btn">导出</button>
      </HoverCard>,
    );
    const button = byTestId(view.host, "btn");
    await pointer(button, "pointerenter");
    await act(async () => vi.advanceTimersByTime(200));
    expect(panel()).toBeNull();
    await act(async () => vi.advanceTimersByTime(200));
    expect(panel()).not.toBeNull();
    await pointer(button, "pointerleave");
    await act(async () => vi.advanceTimersByTime(500));
    expect(panel()).toBeNull();

    await act(async () => button.focus());
    expect(panel()).not.toBeNull();
    await act(async () => button.blur());
    expect(panel()).toBeNull();
  });

  it("触发点 aria-describedby 常驻的 hidden 内容,保留子元素自己的 describedby 与处理函数", async () => {
    const onFocus = vi.fn();
    view = await mount(
      <HoverCard content="最近 30 天" testId="card">
        <button type="button" aria-describedby="own" onFocus={onFocus} data-test-id="btn">趋势</button>
      </HoverCard>,
    );
    const button = byTestId(view.host, "btn");
    const ids = button.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(ids[0]).toBe("own");
    const description = document.getElementById(ids[1]!);
    expect(description?.hidden).toBe(true);
    expect(description?.textContent).toBe("最近 30 天");
    await act(async () => button.focus());
    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it("浮层文字与图标按钮的读屏名相同时不再 describedby", async () => {
    view = await mount(
      <HoverCard content="复制" testId="card">
        <button type="button" aria-label="复制" data-test-id="btn" />
      </HoverCard>,
    );
    expect(byTestId(view.host, "btn").hasAttribute("aria-describedby")).toBe(false);
  });

  it("非原生可聚焦的触发元素补 tabIndex=0;Escape 关闭", async () => {
    view = await mount(
      <HoverCard content="详情" testId="card">
        <span data-test-id="text">张三 等 3 人</span>
      </HoverCard>,
    );
    const text = byTestId(view.host, "text");
    expect(text.getAttribute("tabindex")).toBe("0");
    await act(async () => text.focus());
    expect(panel()).not.toBeNull();
    await pressEscape(text);
    expect(panel()).toBeNull();
  });

  it("触屏:点按切换开合,鼠标点击不改变", async () => {
    view = await mount(
      <HoverCard content="说明" testId="card">
        <button type="button" data-test-id="btn">导出</button>
      </HoverCard>,
    );
    const button = byTestId(view.host, "btn");
    const tap = async () => {
      await pointer(button, "pointerdown", "touch");
      await act(async () => {
        button.focus();
        button.click();
      });
    };
    await tap();
    expect(panel()).not.toBeNull();
    await tap();
    expect(panel()).toBeNull();
    await act(async () => button.click());
    expect(panel()).toBeNull();
  });
});
