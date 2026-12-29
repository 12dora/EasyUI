// @vitest-environment happy-dom
/**
 * 用户风险:关着的量尺寸(`enabled: false`)挂在每张表格上;挂载时不能为它多渲染一遍,关着时也不能调 `select`
 * (派生值凭空出现),之后打开、元素还是 0×0(藏在页签 / 对话框里)时要给出 `select(0×0)` 而不是一直「未测到」。
 */
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useElementSize, type ElementSize } from "./use-element-size";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let width = 0;
let renders = 0;
let selects = 0;
let seen: (boolean | undefined)[] = [];
let view: MountedView | null = null;

beforeEach(() => {
  width = 0;
  renders = 0;
  selects = 0;
  seen = [];
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-test-id") === "probe" ? width : 0;
    },
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

/** 内联 `select`:每次渲染新引用(最容易在关着时被调到的写法)。 */
function Probe({ enabled, tick }: { enabled: boolean; tick: number }) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  renders += 1;
  const wide = useElementSize(node, {
    enabled,
    select: (size: ElementSize) => {
      selects += 1;
      return size.width > 0;
    },
  });
  seen.push(wide);
  return <div ref={setNode} data-test-id="probe" data-tick={tick} />;
}

describe("useElementSize — enabled: false", () => {
  it("关着:挂载不多渲染(元素到位那一次之外),重渲染时不调 select,结果保持未测到", async () => {
    view = await mount(<Probe enabled={false} tick={0} />);
    // 第 1 次渲染 + 元素经 callback ref 到位的第 2 次;关着的观察不再加一次。
    expect(renders).toBe(2);
    await view.rerender(<Probe enabled={false} tick={1} />);
    expect(selects).toBe(0);
    expect(seen.at(-1)).toBeUndefined();
  });

  it("关着 → 打开、元素 0×0:给出 select(0×0);之后有宽了跟着变", async () => {
    view = await mount(<Probe enabled={false} tick={0} />);
    await view.rerender(<Probe enabled tick={1} />);
    await view.rerender(<Probe enabled tick={2} />);
    expect(seen.at(-1)).toBe(false);
    width = 300;
    await view.rerender(<Probe enabled={false} tick={3} />);
    await view.rerender(<Probe enabled tick={4} />);
    await view.rerender(<Probe enabled tick={5} />);
    expect(seen.at(-1)).toBe(true);
  });
});
