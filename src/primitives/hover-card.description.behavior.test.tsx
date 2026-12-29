// @vitest-environment happy-dom
/**
 * HoverCard 读屏说明只挂纯文字(不复制节点)。
 */
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Button } from "./button";
import { HoverCard } from "./hover-card";
import { Chip, panel, pointer } from "./hover-card-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("HoverCard 读屏说明只挂纯文字(不复制节点)", () => {
  it("富内容的非交互浮层:describedby 指向纯文字,子树里的 test id 不出现第二份", async () => {
    view = await mount(
      <HoverCard content={<ul><li data-test-id="row-a">张三</li><li>李四</li></ul>} testId="card">
        <button type="button" data-test-id="btn">2 人</button>
      </HoverCard>,
    );
    const button = byTestId(view.host, "btn");
    const description = document.getElementById(button.getAttribute("aria-describedby") ?? "");
    expect(description?.textContent).toBe("张三 李四");
    expect(description?.children).toHaveLength(0);
    expect(document.querySelectorAll("[data-test-id='row-a']")).toHaveLength(0);
    await act(async () => button.focus());
    expect(document.querySelectorAll("[data-test-id='row-a']")).toHaveLength(1);
  });

  it("浮层文字与触发元素自己的文字相同(截断单元格):不挂 describedby", async () => {
    const cell = <span><b>甲</b>乙</span>;
    view = await mount(
      <HoverCard content={cell.props.children} testId="card">
        {cell}
      </HoverCard>,
    );
    const span = view.host.querySelector("span")!;
    expect(span.hasAttribute("aria-describedby")).toBe(false);
    expect(view.host.querySelectorAll("[hidden]")).toHaveLength(0);
  });

  it("内容为空:只渲染触发元素,不补 tabindex、聚焦不开", async () => {
    view = await mount(
      <HoverCard content={null} testId="card">
        <span data-test-id="text">张三</span>
      </HoverCard>,
    );
    const text = byTestId(view.host, "text");
    expect(text.hasAttribute("tabindex")).toBe(false);
    await act(async () => text.focus());
    expect(panel()).toBeNull();
  });

  it("组件触发点(渲染成 span)挂载后补 tabindex=0,键盘可打开", async () => {
    view = await mount(
      <HoverCard content="审批中" testId="card">
        <Chip>3 人</Chip>
      </HoverCard>,
    );
    const chip = byTestId(view.host, "chip");
    expect(chip.getAttribute("tabindex")).toBe("0");
    await act(async () => chip.focus());
    expect(panel()).not.toBeNull();
  });

  it("名称提示(内容 = aria-label):触屏点按只做按钮自己的事,不留提示", async () => {
    const onClick = vi.fn();
    view = await mount(
      <HoverCard content="复制" testId="card">
        <button type="button" aria-label="复制" onClick={onClick} data-test-id="btn" />
      </HoverCard>,
    );
    const button = byTestId(view.host, "btn");
    await pointer(button, "pointerdown", "touch");
    await act(async () => button.click());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(panel()).toBeNull();
  });

  it("内容只有组件(读不出文字):开着时 describedby 指向浮层本身,关着不挂", async () => {
    function Avatars() {
      return <i data-test-id="avatars" />;
    }
    view = await mount(
      <HoverCard content={<Avatars />} testId="card">
        <button type="button" data-test-id="btn">3 人</button>
      </HoverCard>,
    );
    const button = byTestId(view.host, "btn");
    expect(button.hasAttribute("aria-describedby")).toBe(false);
    await act(async () => button.focus());
    expect(button.getAttribute("aria-describedby")).toBe(panel()!.id);
    expect(view.host.querySelectorAll("[hidden]")).toHaveLength(0);
  });

  it("库 Button 的 blockedReason 与浮层同一句:触屏点按只报一次(不开浮层)", async () => {
    view = await mount(
      <HoverCard content="没有导出权限" testId="card">
        <Button blockedReason="没有导出权限" testId="btn">导出</Button>
      </HoverCard>,
    );
    const button = byTestId(view.host, "btn");
    await pointer(button, "pointerdown", "touch");
    await act(async () => button.click());
    expect(panel()).toBeNull();
  });

  it("触发元素的回调 ref 在重渲染时不重复调用(宿主 setState 型 ref 不多渲染一轮)", async () => {
    const ref = vi.fn();
    let bump: () => void = () => undefined;
    function Host() {
      const [n, setN] = useState(0);
      bump = () => setN((v) => v + 1);
      return (
        <HoverCard content={`说明 ${n}`} testId="card">
          <button type="button" ref={ref}>触发</button>
        </HoverCard>
      );
    }
    view = await mount(<Host />);
    const calls = ref.mock.calls.length;
    await act(async () => bump());
    expect(ref.mock.calls.length).toBe(calls);
  });
});
