// @vitest-environment happy-dom
/**
 * 用户风险:「打开哪一行」放在页面 useState 里,一次行点击让整页(表格、筛选栏)同步重渲染,
 * 正好压在侧滑入场动画第一帧上,肉眼可见地顿一下。核对:页面持有的 selection 引用不变且不随开合重渲染,
 * 只有宿主随开合更新;关闭保留 value(退场期间面板内容不塌);没变化的 update 不通知。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SlideOver } from "./slide-over";
import { resetSlideOverDeferral, setSlideOverDeferral } from "./slide-over-entered";
import { createSlideOverSelection, SlideOverHost, useSlideOverSelection, type SlideOverSelection } from "./slide-over-selection";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  resetSlideOverDeferral();
  await view?.unmount();
  view = null;
});

const byTestId = (testId: string): HTMLElement | null => document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);

describe("createSlideOverSelection", () => {
  it("show / close / clear / update:关闭保留 value,没变化不通知,取消订阅后不再通知", () => {
    const selection = createSlideOverSelection<string>();
    const listener = vi.fn();
    const unsubscribe = selection.subscribe(listener);

    selection.show("a");
    expect(selection.get()).toEqual({ value: "a", open: true });
    selection.close();
    expect(selection.get()).toEqual({ value: "a", open: false });
    selection.close();
    expect(listener).toHaveBeenCalledTimes(2);

    selection.update((current) => current);
    expect(listener).toHaveBeenCalledTimes(2);
    selection.update((current) => ({ value: `${current.value}!`, open: true }));
    expect(selection.get()).toEqual({ value: "a!", open: true });
    selection.clear();
    expect(selection.get()).toEqual({ value: null, open: false });
    selection.clear();
    expect(listener).toHaveBeenCalledTimes(4);

    unsubscribe();
    selection.show("b");
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it("initial 作为初始状态", () => {
    const selection = createSlideOverSelection<number>({ value: 3, open: true });
    expect(selection.get()).toEqual({ value: 3, open: true });
  });
});

describe("SlideOverHost", () => {
  it("只有宿主随开合重渲染,持有 selection 的页面不重渲染;selection 引用不变", async () => {
    const pageRenders = vi.fn();
    const hostRenders = vi.fn();
    const seen: Array<SlideOverSelection<number>> = [];
    function Page(): ReactNode {
      const selection = useSlideOverSelection<number>();
      seen.push(selection);
      pageRenders();
      return (
        <>
          <button type="button" data-test-id="open" onClick={() => selection.show(7)}>
            open
          </button>
          <SlideOverHost selection={selection}>
            {(state, close) => {
              hostRenders();
              return state.open ? (
                <button type="button" data-test-id="row" onClick={close}>
                  {`row-${state.value}`}
                </button>
              ) : null;
            }}
          </SlideOverHost>
        </>
      );
    }
    view = await mount(<Page />);
    expect(pageRenders).toHaveBeenCalledTimes(1);
    expect(hostRenders).toHaveBeenCalledTimes(1);

    await click(byTestId("open")!);
    expect(byTestId("row")?.textContent).toBe("row-7");
    await click(byTestId("row")!);
    expect(byTestId("row")).toBeNull();

    expect(pageRenders).toHaveBeenCalledTimes(1);
    expect(hostRenders).toHaveBeenCalledTimes(3);
    expect(new Set(seen).size).toBe(1);
  });

  it("配合 SlideOver:点行打开、关闭按钮收起;关闭后 value 仍在(退场内容不塌)", async () => {
    setSlideOverDeferral(false);
    const values: Array<string | null> = [];
    function Page(): ReactNode {
      const selection = useSlideOverSelection<string>();
      return (
        <>
          <button type="button" data-test-id="open-a" onClick={() => selection.show("甲公司")}>
            a
          </button>
          <SlideOverHost selection={selection}>
            {({ value, open }, close) => {
              values.push(value);
              return (
                <SlideOver open={open} onClose={close} title={value ?? ""} testId="sheet">
                  <p>{`详情 ${value}`}</p>
                </SlideOver>
              );
            }}
          </SlideOverHost>
        </>
      );
    }
    view = await mount(<Page />);
    expect(byTestId("sheet")).toBeNull();

    await click(byTestId("open-a")!);
    expect(byTestId("sheet")?.textContent).toContain("详情 甲公司");

    await click(byTestId("sheet-backdrop")!);
    expect(values[values.length - 1]).toBe("甲公司");
    expect(byTestId("sheet")?.textContent).toContain("详情 甲公司");
  });
});
