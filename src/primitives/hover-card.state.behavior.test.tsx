// @vitest-environment happy-dom
/**
 * HoverCard 禁用原因、动效档位、卸载时清计时器、Dialog 里 Esc 分层。
 */
import { act, StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { Dialog } from "./dialog";
import { HoverCard } from "./hover-card";
import { panel, pointer, pressEscape } from "./hover-card-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("HoverCard 禁用原因与动效", () => {
  it("disabledReason:包进可聚焦的 aria-disabled span,聚焦显示原因", async () => {
    view = await mount(
      <HoverCard content="导出" disabledReason="没有导出权限" testId="card">
        <button type="button" disabled data-test-id="btn">导出</button>
      </HoverCard>,
    );
    const wrap = byTestId(view.host, "card");
    expect(wrap.getAttribute("tabindex")).toBe("0");
    expect(wrap.getAttribute("role")).toBe("button");
    expect(wrap.getAttribute("aria-disabled")).toBe("true");
    expect(wrap.contains(byTestId(view.host, "btn"))).toBe(true);
    expect(wrap.className).toContain("*:pointer-events-none");
    await act(async () => wrap.focus());
    expect(panel()?.textContent).toBe("没有导出权限");
    const described = document.getElementById(wrap.getAttribute("aria-describedby") ?? "");
    expect(described?.textContent).toBe("没有导出权限");
  });

  it('motion="none" 交给 PopoverSurface,浮层无动效', async () => {
    view = await mount(
      <HoverCard content="说明" motion="none" testId="card">
        <button type="button" data-test-id="btn">导出</button>
      </HoverCard>,
    );
    await act(async () => byTestId(view!.host, "btn").focus());
    expect(panel()?.getAttribute("data-easy-motion")).toBe("none");
  });
});

describe("HoverCard 状态机", () => {
  it("打开延迟未到就卸载:计时器清掉,不报 setState 警告", async () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    view = await mount(
      <HoverCard content="说明" openDelay={300} testId="card">
        <button type="button" data-test-id="btn">导出</button>
      </HoverCard>,
    );
    await pointer(byTestId(view.host, "btn"), "pointerenter");
    await view.unmount();
    view = null;
    await act(async () => vi.advanceTimersByTime(1000));
    expect(error).not.toHaveBeenCalled();
    expect(panel()).toBeNull();
    error.mockRestore();
  });

  it("关闭延迟未到就卸载:同样不报错", async () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    view = await mount(
      <HoverCard content="说明" testId="card">
        <button type="button" data-test-id="btn">导出</button>
      </HoverCard>,
    );
    const button = byTestId(view.host, "btn");
    await pointer(button, "pointerenter");
    await pointer(button, "pointerleave");
    await view.unmount();
    view = null;
    await act(async () => vi.advanceTimersByTime(1000));
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("StrictMode 下开合与 Esc 正常", async () => {
    view = await mount(
      <StrictMode>
        <HoverCard content="说明" testId="card">
          <span data-test-id="text">张三</span>
        </HoverCard>
      </StrictMode>,
    );
    const text = byTestId(view.host, "text");
    expect(text.getAttribute("tabindex")).toBe("0");
    await act(async () => text.focus());
    expect(panel()).not.toBeNull();
    await pressEscape(text);
    expect(panel()).toBeNull();
    await act(async () => text.blur());
    await act(async () => text.focus());
    expect(panel()).not.toBeNull();
  });

  it("不传 motion 时跟随最近的 <MotionPolicy level=\"none\">", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <HoverCard content="说明" testId="card">
          <button type="button" data-test-id="btn">导出</button>
        </HoverCard>
      </MotionPolicy>,
    );
    await act(async () => byTestId(view!.host, "btn").focus());
    expect(panel()?.getAttribute("data-easy-motion")).toBe("none");
  });

  it("Dialog 里:第一次 Esc 只关浮层,对话框不关;第二次 Esc 关对话框", async () => {
    let closed = 0;
    view = await mount(
      <Dialog open onClose={() => (closed += 1)} title="详情">
        <HoverCard content="最近 30 天" testId="card">
          <button type="button" data-test-id="btn">趋势</button>
        </HoverCard>
      </Dialog>,
    );
    const button = byTestId(document.body, "btn");
    await act(async () => button.focus());
    expect(panel()).not.toBeNull();
    await pressEscape(button);
    expect(panel()).toBeNull();
    expect(closed).toBe(0);
    await pressEscape(button);
    expect(closed).toBe(1);
  });

  it("disabledReason:鼠标悬停在包裹 span 上打开(禁用按钮本身不派发指针事件)", async () => {
    view = await mount(
      <HoverCard content="导出" disabledReason="没有导出权限" testId="card">
        <button type="button" disabled data-test-id="btn">导出</button>
      </HoverCard>,
    );
    await pointer(byTestId(view.host, "card"), "pointerenter");
    expect(panel()?.textContent).toBe("没有导出权限");
    expect(byTestId(view.host, "btn").hasAttribute("tabindex")).toBe(false);
  });
});
