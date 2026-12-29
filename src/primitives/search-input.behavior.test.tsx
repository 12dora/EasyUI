// @vitest-environment happy-dom
/**
 * 用户风险:关键字框边打边搜必须节流(否则每敲一个字打一次接口);回车与搜索按钮必须立刻生效;
 * 中文输入法组字期间既不能计时生效(拼音字母被当关键字),组字中的回车也不能提交;卸载后挂起的定时器不得回调;
 * 宿主异步写回 URL 期间用户多打的字不能被吞掉。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, input, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ControlSizeProvider } from "../control-size";
import { UiLocaleProvider } from "../ui-locale";
import { Field } from "./field";
import { FilterBar } from "./filter-bar";
import { SearchInput, type SearchInputProps } from "./search-input";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

async function render(props: Partial<SearchInputProps> = {}) {
  view = await mount(<SearchInput testId="kw" placeholder="考试名称" {...props} />);
  return { field: byTestId(view.host, "kw-input") as HTMLInputElement, host: view.host };
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function keydown(target: HTMLElement, init: KeyboardEventInit) {
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
  });
}

function composition(target: HTMLElement, type: "compositionstart" | "compositionend") {
  act(() => {
    target.dispatchEvent(new Event(type, { bubbles: true }));
  });
}

const query = (host: ParentNode, testId: string) => host.querySelector(`[data-test-id='${testId}']`);

describe("SearchInput · 生效时机", () => {
  it("keeps the input / submit / reset test ids and only offers reset when there is a draft", async () => {
    const { host } = await render({ defaultValue: "期末" });
    expect(query(host, "kw")).not.toBeNull();
    expect(query(host, "kw-input")).not.toBeNull();
    expect(query(host, "kw-submit")).not.toBeNull();
    expect(query(host, "kw-reset")).not.toBeNull();
    await view?.unmount();
    view = await mount(<SearchInput testId="kw" submitButton={false} />);
    expect(query(view.host, "kw-reset")).toBeNull();
    expect(query(view.host, "kw-submit")).toBeNull();
  });

  it("waits debounceMs after the last keystroke, restarting on each one", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { field } = await render({ onChange });
    await input(field, "期");
    advance(200);
    await input(field, "期末");
    advance(299);
    expect(onChange).not.toHaveBeenCalled();
    advance(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("期末");
  });

  it("applies on Enter and on the search button immediately, dropping the pending debounce", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { field, host } = await render({ onChange });
    await input(field, "期末");
    keydown(field, { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith("期末");
    await input(field, "补考");
    await click(byTestId(host, "kw-submit"));
    expect(onChange).toHaveBeenLastCalledWith("补考");
    advance(1000);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("does not trim the applied keyword", async () => {
    const onChange = vi.fn();
    const { field } = await render({ onChange });
    await input(field, " 期末 ");
    keydown(field, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(" 期末 ");
  });

});

describe("SearchInput · 清除与外部同步", () => {
  it("clear empties the draft, applies \"\" at once and returns focus to the input", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { field, host } = await render({ value: "期末", onChange });
    await input(field, "期末考");
    await click(byTestId(host, "kw-reset"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("");
    expect(field.value).toBe("");
    expect(document.activeElement).toBe(field);
    expect(query(host, "kw-reset")).toBeNull();
    advance(1000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("follows the controlled value when it changes from outside (URL restore, clear-all)", async () => {
    const { field } = await render({ value: "期末", onChange: vi.fn() });
    expect(field.value).toBe("期末");
    await view?.rerender(<SearchInput testId="kw" value="" onChange={vi.fn()} />);
    expect(field.value).toBe("");
    await view?.rerender(<SearchInput testId="kw" value="补考" onChange={vi.fn()} />);
    expect(field.value).toBe("补考");
  });

  it("keeps characters typed while the host is still writing back the emitted value", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { field } = await render({ value: "", onChange });
    await input(field, "期末");
    advance(300);
    expect(onChange).toHaveBeenCalledWith("期末");
    await input(field, "期末考");
    // 宿主异步写回刚报出的值:草稿不得被拉回「期末」。
    await view?.rerender(<SearchInput testId="kw" value="期末" onChange={onChange} />);
    expect(field.value).toBe("期末考");
  });

  it("drops the pending debounce on unmount", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { field } = await render({ onChange });
    await input(field, "期末");
    await view?.unmount();
    view = null;
    advance(1000);
    expect(onChange).not.toHaveBeenCalled();
  });

});

describe("SearchInput · 输入法、非受控、尺寸与文案", () => {
  it("debounceMs=0 applies every change", async () => {
    const onChange = vi.fn();
    const { field } = await render({ onChange, debounceMs: 0 });
    await input(field, "期");
    await input(field, "期末");
    expect(onChange.mock.calls).toEqual([["期"], ["期末"]]);
  });

  it("pauses during IME composition and restarts the debounce on compositionend", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { field } = await render({ onChange });
    composition(field, "compositionstart");
    await input(field, "qi");
    advance(1000);
    expect(onChange).not.toHaveBeenCalled();
    await input(field, "期");
    composition(field, "compositionend");
    advance(299);
    expect(onChange).not.toHaveBeenCalled();
    advance(1);
    expect(onChange).toHaveBeenCalledWith("期");
  });

  it("ignores Enter while composing", async () => {
    const onChange = vi.fn();
    const { field } = await render({ onChange });
    await input(field, "qi");
    keydown(field, { key: "Enter", isComposing: true });
    expect(onChange).not.toHaveBeenCalled();
    composition(field, "compositionstart");
    keydown(field, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("uncontrolled: starts from defaultValue and skips a debounced no-op", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { field } = await render({ defaultValue: "期末", onChange });
    expect(field.value).toBe("期末");
    await input(field, "期");
    await input(field, "期末");
    advance(300);
    expect(onChange).not.toHaveBeenCalled();
    await input(field, "补考");
    advance(300);
    expect(onChange).toHaveBeenCalledWith("补考");
    expect(field.value).toBe("补考");
  });

  it("follows the control size: FilterBar → sm, explicit size wins", async () => {
    view = await mount(
      <FilterBar>
        <SearchInput testId="kw" />
      </FilterBar>,
    );
    expect(byTestId(view.host, "kw-input").getAttribute("data-size")).toBe("sm");
    await view.rerender(
      <ControlSizeProvider size="sm">
        <SearchInput testId="kw" size="lg" />
      </ControlSizeProvider>,
    );
    expect(byTestId(view.host, "kw-input").getAttribute("data-size")).toBe("lg");
  });

  it("uses the locale catalog and lets labels override per key; disabled blocks the buttons", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <SearchInput testId="kw" defaultValue="x" labels={{ clear: "Reset" }} disabled />
      </UiLocaleProvider>,
    );
    expect(byTestId(view.host, "kw-input").getAttribute("aria-label")).toBe("Search");
    expect(byTestId(view.host, "kw-reset").getAttribute("aria-label")).toBe("Reset");
    expect((byTestId(view.host, "kw-submit") as HTMLButtonElement).disabled).toBe(true);
    expect((byTestId(view.host, "kw-input") as HTMLInputElement).disabled).toBe(true);
  });
});

describe("SearchInput · 外部同步与回声", () => {
  it("cancels the pending debounce when the controlled value is changed from outside", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { field } = await render({ value: "期末", onChange });
    await input(field, "期末考");
    // 300ms 内点了条件胶囊的 ×:宿主把 value 改成 ""。
    await view?.rerender(<SearchInput testId="kw" value="" onChange={onChange} />);
    advance(1000);
    expect(onChange).not.toHaveBeenCalled();
    expect(field.value).toBe("");
  });

  it("treats a lagging echo of any in-flight emit as an echo, not an outside change", async () => {
    const onChange = vi.fn();
    const { field } = await render({ value: "", onChange, debounceMs: 0 });
    await input(field, "a");
    await input(field, "ab");
    expect(onChange.mock.calls).toEqual([["a"], ["ab"]]);
    await view?.rerender(<SearchInput testId="kw" value="a" onChange={onChange} debounceMs={0} />);
    expect(field.value).toBe("ab");
    await input(field, "abc");
    await view?.rerender(<SearchInput testId="kw" value="ab" onChange={onChange} debounceMs={0} />);
    expect(field.value).toBe("abc");
    await view?.rerender(<SearchInput testId="kw" value="x" onChange={onChange} debounceMs={0} />);
    expect(field.value).toBe("x");
  });
});

describe("SearchInput · 读屏名与 Safari 输入法回车", () => {
  it("lets a Field label name the input; the submit button keeps its own name", async () => {
    view = await mount(
      <Field label="客户名称">
        <SearchInput testId="kw" />
      </Field>,
    );
    const field = byTestId(view.host, "kw-input");
    expect(field.getAttribute("aria-label")).toBeNull();
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(field.id);
    expect(byTestId(view.host, "kw-submit").getAttribute("aria-label")).toBe("搜索");
  });

  it("outside a labelled Field the input is named by its placeholder, else by 搜索", async () => {
    const { field } = await render();
    expect(field.getAttribute("aria-label")).toBe("考试名称");
    await view?.unmount();
    view = await mount(<SearchInput testId="kw" />);
    expect(byTestId(view.host, "kw-input").getAttribute("aria-label")).toBe("搜索");
  });

  it("ignores Safari's IME-confirming Enter (keyCode 229) and commits the live input value", async () => {
    const onChange = vi.fn();
    const { field } = await render({ onChange, debounceMs: 5000 });
    await input(field, "期末");
    keydown(field, { key: "Enter", keyCode: 229 });
    expect(onChange).not.toHaveBeenCalled();
    // DOM 值先于渲染闭包里的草稿更新时,以 DOM 值为准。
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, "期末考");
    keydown(field, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("期末考");
  });
});
