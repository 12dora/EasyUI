// @vitest-environment happy-dom
/**
 * 用户风险:搜不到客户时只能关掉表单去别处新建(「新建」入口缺失或点了没关下拉、误选中一项);
 * 用中文输入法打「zhang」时每个拼音字母都打一次接口,结果还按拼音串搜。渲染真实 antd Select。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityPicker, type EntityPickerSingleProps } from "./entity-picker";
import type { EntityLoad } from "./use-entity-search";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Customer {
  id: string;
  name: string;
}

const CUSTOMER_1: Customer = { id: "c1", name: "上海华东机电" };
const CUSTOMER_2: Customer = { id: "c2", name: "张江精工" };
const DEBOUNCE = 60;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

type HarnessProps = Omit<EntityPickerSingleProps<Customer>, "onChange" | "value" | "getLabel"> & { spy?: (value: string | null) => void };

function Harness({ spy, ...rest }: HarnessProps) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <EntityPicker<Customer>
      {...rest}
      getLabel={(item) => item.name}
      value={value}
      onChange={(next) => {
        setValue(next);
        spy?.(next);
      }}
    />
  );
}

function root(): HTMLElement {
  const el = view?.host.querySelector<HTMLElement>(".ant-select");
  if (!el) throw new Error("missing .ant-select");
  return el;
}

function searchInput(): HTMLInputElement {
  const el = root().querySelector<HTMLInputElement>("input");
  if (!el) throw new Error("missing search input");
  return el;
}

async function openPicker(): Promise<void> {
  await act(async () => {
    root().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
}

async function type(text: string): Promise<void> {
  const input = searchInput();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  await act(async () => {
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function compose(type: "compositionstart" | "compositionend"): Promise<void> {
  await act(async () => {
    searchInput().dispatchEvent(new Event(type, { bubbles: true }));
  });
}

function footer(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>("[data-part='select-create']");
}

function optionTitles(): (string | null)[] {
  return Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).map((el) => el.getAttribute("title"));
}

describe("EntityPicker — createAction(下拉底部新建入口)", () => {
  it("打开后底部有入口;点击回调、关下拉,不选中任何选项", async () => {
    const onClick = vi.fn();
    const spy = vi.fn();
    view = await mount(<Harness load={async () => [CUSTOMER_1, CUSTOMER_2]} spy={spy} createAction={{ label: "新建客户", onClick }} testId="customer" />);
    await openPicker();
    expect(optionTitles()).toEqual([CUSTOMER_1.name, CUSTOMER_2.name]);
    expect(footer()?.textContent).toBe("新建客户");
    expect(footer()?.getAttribute("data-test-id")).toBe("customer-create");
    expect(root().classList.contains("ant-select-open")).toBe(true);

    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenCalledWith("");
    expect(spy).not.toHaveBeenCalled();
    expect(root().classList.contains("ant-select-open")).toBe(false);
  });

  it("无匹配时入口与空态同屏;加载失败时与失败提示同屏", async () => {
    view = await mount(<Harness load={async () => []} createAction={{ label: "新建客户", onClick: () => undefined }} />);
    await openPicker();
    expect(document.body.querySelector("[data-part='status']")?.getAttribute("data-status")).toBe("ready");
    expect(footer()).not.toBeNull();
    await view.unmount();
    document.body.innerHTML = "";

    const failing: EntityLoad<Customer> = async () => {
      throw new Error("500");
    };
    view = await mount(<Harness load={failing} createAction={{ label: "新建客户", onClick: () => undefined }} />);
    await openPicker();
    expect(document.body.querySelector("[data-part='status']")?.getAttribute("data-status")).toBe("failed");
    expect(footer()).not.toBeNull();
  });

  it("点击时把搜索框文字交给 onClick(宿主据此预填)", async () => {
    const onClick = vi.fn();
    view = await mount(<Harness load={async () => []} debounceMs={DEBOUNCE} createAction={{ label: "新建客户", onClick }} />);
    await openPicker();
    await type("无锡新厂");
    await settle(DEBOUNCE * 2);
    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenCalledWith("无锡新厂");
    await openPicker();
    expect(searchInput().value).toBe("");
    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenLastCalledWith("");
  });

  it("关下拉后再打开仍能用,入口重新出现", async () => {
    const onClick = vi.fn();
    view = await mount(<Harness load={async () => [CUSTOMER_1]} createAction={{ label: "新建客户", onClick }} />);
    await openPicker();
    await click(footer() as HTMLElement);
    await openPicker();
    expect(root().classList.contains("ant-select-open")).toBe(true);
    expect(optionTitles()).toEqual([CUSTOMER_1.name]);
  });

  it("不给 createAction 时没有入口", async () => {
    view = await mount(<Harness load={async () => [CUSTOMER_1]} />);
    await openPicker();
    expect(footer()).toBeNull();
  });
});

describe("EntityPicker — 输入法组字", () => {
  it("下拉关着时组字打开下拉:不搜草稿、不按 searchOnOpen 搜空关键字;上屏后搜一次", async () => {
    const load = vi.fn<EntityLoad<Customer>>(async () => [CUSTOMER_2]);
    view = await mount(<Harness load={load} debounceMs={DEBOUNCE} />);
    await compose("compositionstart");
    await type("zh");
    await settle(DEBOUNCE * 2);
    expect(root().classList.contains("ant-select-open")).toBe(true);
    expect(load).not.toHaveBeenCalled();
    await type("张");
    await compose("compositionend");
    await settle(DEBOUNCE * 2);
    expect(load.mock.calls.map(([query]) => query)).toEqual(["张"]);
  });

  it("开始组字时撤下组字前还在防抖的查询", async () => {
    // 防抖取长:「敲 s」与「开始组字」之间的间隔在整仓并行跑时也远小于它,防抖不会抢在 compositionstart 之前到点。
    const slow = 1000;
    const load = vi.fn<EntityLoad<Customer>>(async () => [CUSTOMER_1]);
    view = await mount(<Harness load={load} debounceMs={slow} />);
    await openPicker();
    load.mockClear();
    await type("s");
    await compose("compositionstart");
    await type("sh");
    await settle(slow + 100);
    expect(load).not.toHaveBeenCalled();
    expect(document.body.querySelector("[data-part='status']")?.getAttribute("data-status")).not.toBe("loading");
    await type("上");
    await compose("compositionend");
    await settle(slow + 100);
    expect(load.mock.calls.map(([query]) => query)).toEqual(["上"]);
  });

  it("组字中不搜;上屏后按上屏的文字搜一次", async () => {
    const load = vi.fn<EntityLoad<Customer>>(async (query) => (query ? [CUSTOMER_2] : [CUSTOMER_1, CUSTOMER_2]));
    view = await mount(<Harness load={load} debounceMs={DEBOUNCE} />);
    await openPicker();
    load.mockClear();

    await compose("compositionstart");
    await type("z");
    await type("zhang");
    await settle(DEBOUNCE * 2);
    expect(load).not.toHaveBeenCalled();

    await type("张");
    await compose("compositionend");
    await settle(DEBOUNCE * 2);
    expect(load.mock.calls.map(([query]) => query)).toEqual(["张"]);
    expect(optionTitles()).toEqual([CUSTOMER_2.name]);
  });

  it("组字结束后照常按输入防抖搜索", async () => {
    const load = vi.fn<EntityLoad<Customer>>(async () => [CUSTOMER_1]);
    view = await mount(<Harness load={load} debounceMs={DEBOUNCE} />);
    await openPicker();
    await compose("compositionstart");
    await type("上");
    await compose("compositionend");
    await settle(DEBOUNCE * 2);
    load.mockClear();
    await type("上海");
    await settle(DEBOUNCE * 2);
    expect(load.mock.calls.map(([query]) => query)).toEqual(["上海"]);
  });
});
