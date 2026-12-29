// @vitest-environment happy-dom
/**
 * 用户风险:用中文输入法打「nanjing」时每个拼音字母都打一次建议接口;上屏后表单里留的还是拼音草稿;
 * 组字中清空了输入框,迟到的上屏又把旧文字和旧建议带回来。渲染真实 antd AutoComplete。
 */
import type { AutoComplete, GetRef } from "antd";
import { act, createRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldAutoComplete, type FieldAutoCompleteProps, type FieldAutoCompleteSuggest } from "./field-adapter-autocomplete";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DEBOUNCE = 30;

let view: MountedView | null = null;
// 只冻结 setTimeout:防抖何时到点由用例推进,不受整机负载影响(不用墙钟等待)。
beforeEach(() => {
  installReducedMotion();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(async () => {
  vi.useRealTimers();
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function Harness(props: Omit<FieldAutoCompleteProps, "value" | "onChange"> & { spy?: (value: string) => void }) {
  const { spy, ...rest } = props;
  const [value, setValue] = useState("");
  return (
    <FieldAutoComplete
      {...rest}
      value={value}
      onChange={(next) => {
        setValue(next);
        spy?.(next);
      }}
    />
  );
}

function input(): HTMLInputElement {
  const el = view?.host.querySelector<HTMLInputElement>("input");
  if (!el) throw new Error("missing input");
  return el;
}

/** 敲字,不推进时间。 */
async function typeNow(text: string) {
  const el = input();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, text);
  await act(async () => {
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** 推进假时钟(并清空期间的微任务:请求结果、React 更新)。 */
async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function type(text: string) {
  await typeNow(text);
  await advance(0);
}

function optionTexts(): string[] {
  return Array.from(document.body.querySelectorAll(".ant-select-item-option")).map((el) => el.textContent ?? "");
}

describe("FieldAutoComplete — 输入法组字", () => {
  async function compose(type: "compositionstart" | "compositionend") {
    await act(async () => {
      input().dispatchEvent(new Event(type, { bubbles: true }));
    });
  }

  it("组字中不请求;上屏后按上屏的文字请求一次", async () => {
    const suggest = vi.fn<FieldAutoCompleteSuggest>(async (query) => [`${query}路`]);
    view = await mount(<Harness suggest={suggest} debounceMs={DEBOUNCE} testId="city" />);
    await compose("compositionstart");
    await type("nan");
    await type("nanjing");
    await advance(DEBOUNCE);
    expect(suggest).not.toHaveBeenCalled();
    await type("南京");
    await compose("compositionend");
    await advance(DEBOUNCE);
    expect(suggest.mock.calls.map(([query]) => query)).toEqual(["南京"]);
    expect(optionTexts()).toEqual(["南京路"]);
  });

  /** 只改 DOM 值、不发 input:模拟上屏时浏览器不(或稍后才)补发 input。 */
  function setDomValue(text: string) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input(), text);
  }

  it("上屏前已有 input:值与请求各一次", async () => {
    const spy = vi.fn();
    const suggest = vi.fn<FieldAutoCompleteSuggest>(async (query) => [`${query}路`]);
    view = await mount(<Harness suggest={suggest} debounceMs={DEBOUNCE} spy={spy} testId="city" />);
    await compose("compositionstart");
    await type("nan");
    await type("南京");
    await compose("compositionend");
    await advance(DEBOUNCE);
    expect(spy.mock.calls.filter(([value]) => value === "南京")).toHaveLength(1);
    expect(suggest.mock.calls.map(([query]) => query)).toEqual(["南京"]);
  });

  it("上屏后才补发 input:compositionend 已回填,补发的 input 不重复 onChange", async () => {
    const spy = vi.fn();
    const suggest = vi.fn<FieldAutoCompleteSuggest>(async (query) => [`${query}路`]);
    view = await mount(<Harness suggest={suggest} debounceMs={DEBOUNCE} spy={spy} testId="city" />);
    await compose("compositionstart");
    await type("nan");
    setDomValue("南京");
    await compose("compositionend");
    expect(spy).toHaveBeenLastCalledWith("南京");
    await type("南京");
    await advance(DEBOUNCE);
    expect(spy.mock.calls.filter(([value]) => value === "南京")).toHaveLength(1);
    expect(suggest.mock.calls.map(([query]) => query)).toEqual(["南京"]);
  });

  it("上屏后没有 input:按上屏的文字回填值并请求", async () => {
    const spy = vi.fn();
    const suggest = vi.fn<FieldAutoCompleteSuggest>(async (query) => [`${query}路`]);
    view = await mount(<Harness suggest={suggest} debounceMs={DEBOUNCE} spy={spy} testId="city" />);
    await compose("compositionstart");
    await type("nan");
    setDomValue("南京");
    await compose("compositionend");
    await advance(DEBOUNCE);
    expect(spy).toHaveBeenLastCalledWith("南京");
    expect(input().value).toBe("南京");
    expect(suggest.mock.calls.map(([query]) => query)).toEqual(["南京"]);
  });

  it("开始组字时撤下组字前还在防抖的请求", async () => {
    const suggest = vi.fn<FieldAutoCompleteSuggest>(async (query) => [`${query}路`]);
    view = await mount(<Harness suggest={suggest} debounceMs={DEBOUNCE} testId="city" />);
    await typeNow("n");
    await advance(DEBOUNCE - 1);
    await compose("compositionstart");
    await type("nan");
    await advance(DEBOUNCE * 2);
    expect(suggest).not.toHaveBeenCalled();
  });

  it("组字中清空:立即清掉旧建议,迟到的 compositionend 不再回填 / 请求", async () => {
    const spy = vi.fn();
    const suggest = vi.fn<FieldAutoCompleteSuggest>(async (query) => [`${query}路`]);
    view = await mount(<Harness suggest={suggest} debounceMs={DEBOUNCE} spy={spy} testId="city" />);
    await type("南京");
    await advance(DEBOUNCE);
    expect(optionTexts()).toEqual(["南京路"]);
    suggest.mockClear();
    await compose("compositionstart");
    await type("南京x");
    expect(input().getAttribute("aria-expanded")).toBe("true");
    await type("");
    // 旧建议已清掉:没有可显示的内容,下拉收起(antd 收起后隐藏的旧节点仍留在 DOM 里,所以看开合而不是数节点)。
    expect(input().getAttribute("aria-expanded")).toBe("false");
    setDomValue("南京xi");
    await compose("compositionend");
    await advance(DEBOUNCE);
    expect(spy).toHaveBeenLastCalledWith("");
    expect(suggest).not.toHaveBeenCalled();
    expect(input().getAttribute("aria-expanded")).toBe("false");
  });

  it("宿主的 ref 仍拿到 antd 实例", async () => {
    const ref = createRef<GetRef<typeof AutoComplete>>();
    view = await mount(<Harness suggest={async () => []} ref={ref} />);
    expect(typeof ref.current?.focus).toBe("function");
  });
});
