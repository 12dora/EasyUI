// @vitest-environment happy-dom
/**
 * User risk: 表格里成百上千个没被截断的富单元格各自带着一套悬停 / 聚焦状态机,翻页、改筛选时白白多渲染。
 * 这里钉住:内容为空的 HoverCard 不挂开合接线;有内容时照常打开。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { HoverCard } from "./hover-card";
import { panel, pointer } from "./hover-card-test-support";

const openCalls = vi.hoisted(() => ({ count: 0 }));

vi.mock("./use-hover-focus-open", async () => {
  const actual = await vi.importActual<typeof import("./use-hover-focus-open")>("./use-hover-focus-open");
  return {
    ...actual,
    useHoverFocusOpen: (...args: Parameters<typeof actual.useHoverFocusOpen>) => {
      openCalls.count += 1;
      return actual.useHoverFocusOpen(...args);
    },
  };
});

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  openCalls.count = 0;
});

describe("HoverCard 空内容路径", () => {
  it.each([null, undefined, false, ""])("内容为 %j:不运行开合接线,触发元素原样渲染", async (content) => {
    view = await mount(
      <HoverCard content={content} testId="card">
        <span data-test-id="text">张三</span>
      </HoverCard>,
    );
    expect(openCalls.count).toBe(0);
    const text = byTestId(view.host, "text");
    expect(view.host.innerHTML).toBe(text.outerHTML);
    await pointer(text, "pointerenter");
    expect(panel()).toBeNull();
  });

  it("内容出现后挂接线并可悬停打开,再变空即卸载浮层;触发元素始终是同一个节点", async () => {
    const node = (content: string) => (
      <HoverCard content={content} testId="card">
        <span data-test-id="text">张三</span>
      </HoverCard>
    );
    view = await mount(node(""));
    expect(openCalls.count).toBe(0);
    const text = byTestId(view.host, "text");
    await view.rerender(node("全文"));
    expect(openCalls.count).toBeGreaterThan(0);
    expect(byTestId(view.host, "text")).toBe(text);
    await pointer(text, "pointerenter");
    expect(panel()).not.toBeNull();
    expect(text.getAttribute("aria-describedby")).not.toBeNull();
    await view.rerender(node(""));
    expect(panel()).toBeNull();
    await act(async () => undefined);
    expect(byTestId(view.host, "text")).toBe(text);
    expect(text.hasAttribute("tabindex")).toBe(false);
  });

  it("触发元素的回调 ref 返回清理函数:空 / 有内容之间切换不重复挂,卸载时只清理一次", async () => {
    const events: string[] = [];
    const ref = (node: HTMLSpanElement | null) => {
      if (node === null) {
        events.push("null");
        return undefined;
      }
      events.push("attach");
      return () => events.push("cleanup");
    };
    const node = (content: string) => (
      <HoverCard content={content} testId="card">
        <span ref={ref} data-test-id="text">张三</span>
      </HoverCard>
    );
    view = await mount(node(""));
    await view.rerender(node("全文"));
    await view.rerender(node(""));
    expect(events).toEqual(["attach"]);
    await view.unmount();
    view = null;
    expect(events).toEqual(["attach", "cleanup"]);
  });

  it("触发点聚焦时内容变空:库补的 tabindex 留到失焦,焦点不掉到 body;内容再出现时接回", async () => {
    const node = (content: string) => (
      <HoverCard content={content} testId="card">
        <span data-test-id="text">张三</span>
      </HoverCard>
    );
    view = await mount(node("全文"));
    const text = byTestId(view.host, "text");
    await act(async () => text.focus());
    expect(document.activeElement).toBe(text);
    await view.rerender(node(""));
    expect(text.getAttribute("tabindex")).toBe("0");
    expect(document.activeElement).toBe(text);
    await view.rerender(node("全文"));
    expect(text.getAttribute("tabindex")).toBe("0");
    await view.rerender(node(""));
    expect(text.getAttribute("tabindex")).toBe("0");
    await act(async () => text.blur());
    expect(text.hasAttribute("tabindex")).toBe(false);
  });
});
