// @vitest-environment happy-dom
/**
 * 用户风险:远程选择器是录入页最常用的控件。防抖失效会把接口打爆;旧请求晚到会把
 * 新关键字的结果覆盖成旧的;换关键字后已选项变成一串 id;多选超额;失败时下拉一片空白
 * 用户以为「没有这个客户」。这里渲染真实的 antd Select(不 mock)逐条守住。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityPicker, type EntityPickerLabels, type EntityPickerProps, type EntityPickerSingleProps } from "./entity-picker";
import type { EntityLoad } from "./use-entity-search";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Customer {
  id: string;
  name: string;
  aliases?: string[];
}

const LABELS: EntityPickerLabels = { placeholder: "选择客户", loading: "搜索中", empty: "无匹配客户", failed: "加载失败", unknown: "已删除或无权限", recent: "最近使用" };
const DEBOUNCE = 120; // 三次击键之间在整仓并行跑时可能各隔几十毫秒:缺省 40ms 会被拖成多次请求,留足余量

const CUSTOMER_1: Customer = { id: "c1", name: "上海华东机电" };
const CUSTOMER_2: Customer = { id: "c2", name: "苏州精工", aliases: ["精工"] };
const CUSTOMER_3: Customer = { id: "c3", name: "杭州精工科技" };

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function fixedLoad(items: readonly Customer[]) {
  return vi.fn<EntityLoad<Customer>>(async () => items);
}

/** 受控外壳:像宿主一样把 onChange 的值回灌。 */
type HarnessProps = Omit<EntityPickerSingleProps<Customer>, "onChange" | "value" | "multiple"> & {
  multiple?: boolean;
  maxCount?: number;
  initial?: string | string[];
  spy?: (value: unknown, items: Customer[]) => void;
};

function Harness(props: HarnessProps) {
  const { initial, spy, ...rest } = props;
  const [value, setValue] = useState<string | string[] | null>(initial ?? (rest.multiple ? [] : null));
  const onChange = (next: string | string[] | null, items: Customer[]) => {
    setValue(next);
    spy?.(next, items);
  };
  const picker = rest.multiple
    ? { ...rest, multiple: true as const, value: Array.isArray(value) ? value : [], onChange }
    : { ...rest, multiple: false as const, value: typeof value === "string" ? value : null, onChange };
  return <EntityPicker<Customer> {...(picker as EntityPickerProps<Customer>)} />;
}

function base(load: EntityLoad<Customer>) {
  return { load, getLabel: (c: Customer) => c.name, labels: LABELS, debounceMs: DEBOUNCE, testId: "customer-picker" };
}

function root(): HTMLElement {
  const el = view?.host.querySelector<HTMLElement>(".ant-select");
  if (!el) throw new Error("missing .ant-select");
  return el;
}

async function openPicker(): Promise<void> {
  await act(async () => {
    root().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
}

async function type(text: string): Promise<void> {
  const input = root().querySelector<HTMLInputElement>("input");
  if (!input) throw new Error("missing search input");
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, text);
  await act(async () => {
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function optionEls(): HTMLElement[] {
  return Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option"));
}

function optionTitles(): (string | null)[] {
  return optionEls().map((el) => el.getAttribute("title"));
}

async function pick(title: string): Promise<void> {
  const el = optionEls().find((o) => o.getAttribute("title") === title);
  if (!el) throw new Error(`missing option ${title}; have ${optionTitles().join(",")}`);
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await settle();
}

function statusEl(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>(".ant-select-dropdown [data-part='status']");
}

describe("EntityPicker — search", () => {
  it("searches the empty query on open by default and lists the results", async () => {
    const load = fixedLoad([CUSTOMER_1, CUSTOMER_2]);
    view = await mount(<Harness {...base(load)} />);
    expect(load).not.toHaveBeenCalled();
    await openPicker();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0]?.[0]).toBe("");
    expect(optionTitles()).toEqual([CUSTOMER_1.name, CUSTOMER_2.name]);
    expect(view.host.querySelector("[data-test-id='customer-picker']")?.getAttribute("data-part")).toBe("entity-picker");
  });

  it("does not search on open when searchOnOpen is false", async () => {
    const load = fixedLoad([CUSTOMER_1]);
    view = await mount(<Harness {...base(load)} searchOnOpen={false} />);
    await openPicker();
    expect(load).not.toHaveBeenCalled();
    expect(statusEl()?.textContent).toBe(LABELS.empty);
  });

  it("debounces typing into one request for the last keyword", async () => {
    const load = fixedLoad([CUSTOMER_2]);
    view = await mount(<Harness {...base(load)} />);
    await openPicker();
    load.mockClear();
    await type("j");
    await type("ji");
    await type("jing");
    await settle(DEBOUNCE / 4);
    expect(load).not.toHaveBeenCalled();
    await settle(DEBOUNCE * 2);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0]?.[0]).toBe("jing");
  });

  it("aborts the previous request and ignores its late result", async () => {
    const signals: AbortSignal[] = [];
    const resolvers: ((items: Customer[]) => void)[] = [];
    const load = vi.fn<EntityLoad<Customer>>(
      (_query, { signal }) =>
        new Promise((resolve) => {
          signals.push(signal);
          resolvers.push(resolve);
        }),
    );
    view = await mount(<Harness {...base(load)} />);
    await openPicker();
    await type("old");
    await settle(DEBOUNCE * 2);
    await type("new");
    await settle(DEBOUNCE * 2);
    // 打开时一次 + "old" + "new"
    expect(load).toHaveBeenCalledTimes(3);
    expect(signals[1]?.aborted).toBe(true);
    expect(signals[2]?.aborted).toBe(false);
    await act(async () => resolvers[2]?.([CUSTOMER_3]));
    await act(async () => resolvers[1]?.([CUSTOMER_1]));
    await settle();
    expect(optionTitles()).toEqual([CUSTOMER_3.name]);
  });

  it("shows the loading label while a request is pending", async () => {
    const load = vi.fn<EntityLoad<Customer>>(() => new Promise(() => undefined));
    view = await mount(<Harness {...base(load)} />);
    await openPicker();
    expect(statusEl()?.textContent).toBe(LABELS.loading);
    expect(statusEl()?.getAttribute("data-status")).toBe("loading");
  });

  it("shows the empty label when nothing matches", async () => {
    view = await mount(<Harness {...base(fixedLoad([]))} />);
    await openPicker();
    expect(statusEl()?.textContent).toBe(LABELS.empty);
  });

  it("shows the failed label in the dropdown when load rejects", async () => {
    const load = vi.fn<EntityLoad<Customer>>(async () => {
      throw new Error("500");
    });
    view = await mount(<Harness {...base(load)} />);
    await openPicker();
    expect(statusEl()?.textContent).toBe(LABELS.failed);
    expect(statusEl()?.getAttribute("data-status")).toBe("failed");
  });

  it("re-ranks the page alias-first when getSubject is given, keeping non-hits", async () => {
    const other: Customer = { id: "c9", name: "无关公司" };
    const load = fixedLoad([CUSTOMER_3, other, CUSTOMER_2]);
    view = await mount(<Harness {...base(load)} getSubject={(c) => ({ name: c.name, aliases: c.aliases })} />);
    await openPicker();
    await type("精工");
    await settle(DEBOUNCE * 2);
    // CUSTOMER_2 别名完全相同 → 最前;CUSTOMER_3 名称命中;未命中的服务端结果保留在后。
    expect(optionTitles()).toEqual([CUSTOMER_2.name, CUSTOMER_3.name, other.name]);
  });

  it("hides excluded ids but keeps an excluded id that is already selected", async () => {
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_1, CUSTOMER_2, CUSTOMER_3]))} excludeIds={["c2", "c3"]} initial="c3" />);
    await openPicker();
    expect(optionTitles()).toEqual([CUSTOMER_1.name, CUSTOMER_3.name]);
  });
});

describe("EntityPicker — selection", () => {
  it("reports the id and item, and keeps the label after the results change", async () => {
    const spy = vi.fn();
    let calls = 0;
    const load = vi.fn<EntityLoad<Customer>>(async () => ((calls += 1) === 1 ? [CUSTOMER_1, CUSTOMER_2] : [CUSTOMER_3]));
    view = await mount(<Harness {...base(load)} spy={spy} />);
    await openPicker();
    await pick(CUSTOMER_2.name);
    expect(spy).toHaveBeenLastCalledWith("c2", [CUSTOMER_2]);
    await openPicker();
    // c2 已不在本页:不被钉进选项,但输入框里仍显示名字而不是 id。
    expect(optionTitles()).toEqual([CUSTOMER_3.name]);
    expect(root().textContent).toContain(CUSTOMER_2.name);
    expect(root().textContent).not.toContain("c2");
  });

  it("does not pin selected ids that are missing from the results above the matches", async () => {
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_1]))} multiple maxTagCount={10} initial={["c2", "c3"]} selectedItems={[CUSTOMER_2, CUSTOMER_3]} />);
    await openPicker();
    await type("sh");
    await settle(DEBOUNCE * 2);
    expect(optionTitles()).toEqual([CUSTOMER_1.name]);
    expect(root().textContent).toContain(CUSTOMER_2.name);
  });

  it("shows valueLabel / selectedItems for ids not in the current page", async () => {
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_1]))} initial="c2" valueLabel="苏州精工(旧)" />);
    expect(root().textContent).toContain("苏州精工(旧)");
    await view.unmount();
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_1]))} multiple maxTagCount={10} initial={["c2", "c3"]} selectedItems={[CUSTOMER_2, CUSTOMER_3]} />);
    expect(root().textContent).toContain(CUSTOMER_2.name);
    expect(root().textContent).toContain(CUSTOMER_3.name);
  });

  it("clears to null with allowClear by default", async () => {
    const spy = vi.fn();
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_1]))} initial="c1" selectedItems={[CUSTOMER_1]} spy={spy} />);
    const clear = root().querySelector<HTMLElement>(".ant-select-clear");
    expect(clear).not.toBeNull();
    await act(async () => {
      clear?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      clear?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(spy).toHaveBeenLastCalledWith(null, []);
  });

  it("multiple: reports all ids and items and disables options past maxCount", async () => {
    const spy = vi.fn();
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_1, CUSTOMER_2, CUSTOMER_3]))} multiple maxCount={2} spy={spy} />);
    await openPicker();
    await pick(CUSTOMER_1.name);
    await pick(CUSTOMER_2.name);
    expect(spy).toHaveBeenLastCalledWith(["c1", "c2"], [CUSTOMER_1, CUSTOMER_2]);
    const third = optionEls().find((o) => o.getAttribute("title") === CUSTOMER_3.name);
    expect(third?.getAttribute("aria-disabled")).toBe("true");
    await pick(CUSTOMER_3.name);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("marks the control invalid and renders a string error under it", async () => {
    view = await mount(<Harness {...base(fixedLoad([]))} error="请选择客户" />);
    expect(root().className).toContain("ant-select-status-error");
    const message = view.host.querySelector<HTMLElement>("[data-part='error']");
    expect(message?.textContent).toBe("请选择客户");
    expect(root().querySelector("input")?.getAttribute("aria-describedby")).toBe(message?.id);
    expect(message?.getAttribute("data-test-id")).toBe("customer-picker-error");
    expect(message?.className).toContain("text-caption");
  });
});

describe("EntityPicker — recent", () => {
  function storage(initial: Customer[] = []) {
    const data: Record<string, string> = initial.length ? { k: JSON.stringify(initial) } : {};
    return { data, getItem: (key: string) => data[key] ?? null, setItem: (key: string, value: string) => void (data[key] = value) };
  }

  it("does not touch storage by default", async () => {
    const store = storage([CUSTOMER_3]);
    const getItem = vi.spyOn(store, "getItem");
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_1]))} />);
    await openPicker();
    expect(getItem).not.toHaveBeenCalled();
    expect(optionTitles()).toEqual([CUSTOMER_1.name]);
  });

  it("lists recent items first under the group label on an empty query and records picks", async () => {
    const store = storage([CUSTOMER_3]);
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_1, CUSTOMER_3]))} recent={{ storageKey: "k", storage: store }} />);
    await openPicker();
    expect(optionTitles()).toEqual([CUSTOMER_3.name, CUSTOMER_1.name]);
    expect(document.body.querySelector(".ant-select-item-group")?.textContent).toBe(LABELS.recent);
    await pick(CUSTOMER_1.name);
    expect(JSON.parse(store.data.k ?? "[]").map((c: Customer) => c.id)).toEqual(["c1", "c3"]);
  });

  it("single: after a pick the search text resets, so reopening lists the empty query with recents", async () => {
    const store = storage();
    const load = vi.fn<EntityLoad<Customer>>(async (query) => (query ? [CUSTOMER_3] : [CUSTOMER_1, CUSTOMER_2]));
    view = await mount(<Harness {...base(load)} recent={{ storageKey: "k", storage: store }} />);
    await openPicker();
    await type("hz");
    await settle(DEBOUNCE * 2);
    await pick(CUSTOMER_3.name);
    expect(root().querySelector("input")?.value).toBe("");
    await openPicker();
    expect(load.mock.calls.at(-1)?.[0]).toBe("");
    expect(document.body.querySelector(".ant-select-item-group")?.textContent).toBe(LABELS.recent);
    expect(optionTitles()).toEqual([CUSTOMER_3.name, CUSTOMER_1.name, CUSTOMER_2.name]);
  });

  it("multiple: a pick clears the keyword and immediately reloads the empty query", async () => {
    const store = storage();
    const load = vi.fn<EntityLoad<Customer>>(async (query) => (query ? [CUSTOMER_3] : [CUSTOMER_1, CUSTOMER_2]));
    view = await mount(<Harness {...base(load)} multiple recent={{ storageKey: "k", storage: store }} />);
    await openPicker();
    await type("hz");
    await settle(DEBOUNCE * 2);
    await pick(CUSTOMER_3.name);
    expect(root().querySelector("input")?.value).toBe("");
    expect(load.mock.calls.at(-1)?.[0]).toBe("");
    expect(document.body.querySelector(".ant-select-item-group")?.textContent).toBe(LABELS.recent);
    expect(optionTitles()).toEqual([CUSTOMER_3.name, CUSTOMER_1.name, CUSTOMER_2.name]);
  });

  it("drops stored items rejected by parse and skips items whose getLabel throws", async () => {
    const legacy = { id: "old" };
    const broken = { id: "b1", name: "坏数据" };
    const store = storage([CUSTOMER_3, legacy as Customer, broken]);
    const getLabel = (c: Customer) => {
      if (c.id === "b1") throw new TypeError("shape changed");
      return c.name;
    };
    const parse = (raw: unknown) => (typeof (raw as Customer).name === "string" ? (raw as Customer) : null);
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_1]))} getLabel={getLabel} recent={{ storageKey: "k", storage: store, parse }} />);
    await openPicker();
    expect(optionTitles()).toEqual([CUSTOMER_3.name, CUSTOMER_1.name]);
  });

  it("hides the recent group once the user types", async () => {
    const store = storage([CUSTOMER_3]);
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_1]))} recent={{ storageKey: "k", storage: store }} />);
    await openPicker();
    await type("sh");
    await settle(DEBOUNCE * 2);
    expect(optionTitles()).toEqual([CUSTOMER_1.name]);
    expect(document.body.querySelector(".ant-select-item-group")).toBeNull();
  });
});

describe("EntityPicker — keyword highlight", () => {
  it("marks the typed keyword in the default option label, pinyin included via getSubject", async () => {
    const people = [
      { id: "p1", name: "王小明", pinyin: "wangxiaoming", initials: "wxm" },
      { id: "p2", name: "李明", pinyin: "liming", initials: "lm" },
    ];
    const load = vi.fn(async () => people);
    view = await mount(
      <EntityPicker<(typeof people)[number]>
        load={load}
        getLabel={(p) => p.name}
        getSubject={(p) => ({ name: p.name, namePinyin: p.pinyin, namePinyinInitials: p.initials })}
        labels={LABELS}
        debounceMs={DEBOUNCE}
        value={null}
        onChange={() => {}}
      />,
    );
    await openPicker();
    await type("ming");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, DEBOUNCE + 10));
    });
    await settle();
    const marks = Array.from(document.body.querySelectorAll(".ant-select-item-option mark[data-part='hit']")).map((el) => el.textContent);
    expect(marks).toEqual(["明", "明"]);
    // 选项的 title 仍是纯文字(读屏 / 截断提示不受影响)
    expect(optionTitles()).toEqual(["王小明", "李明"]);
  });

  it("leaves a host renderOption untouched and hands it the keyword", async () => {
    const seen: string[] = [];
    const renderOption = (c: Customer, { query }: { query: string }) => {
      seen.push(query);
      return <b data-part="own">{c.name}</b>;
    };
    view = await mount(<Harness {...base(fixedLoad([CUSTOMER_2]))} renderOption={renderOption} />);
    await openPicker();
    await type("精工");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, DEBOUNCE + 10));
    });
    await settle();
    expect(document.body.querySelector(".ant-select-item-option [data-part='own']")).not.toBeNull();
    expect(document.body.querySelector(".ant-select-item-option mark")).toBeNull();
    expect(seen.at(-1)).toBe("精工");
  });
});

describe("EntityPicker — groupOf", () => {
  const HEAD: Customer = { id: "g1", name: "远山（天津）" };
  const MEMBER: Customer = { id: "g2", name: "Contoso India" };
  const SOLO: Customer = { id: "s1", name: "苏州精工" };
  const groupOf = (c: Customer) => (c.id.startsWith("g") ? "远山" : null);

  it("collects one group's members under its title at the first member's place and keeps ungrouped rows flat", async () => {
    view = await mount(<Harness {...base(fixedLoad([SOLO, HEAD, CUSTOMER_1, MEMBER]))} groupOf={groupOf} />);
    await openPicker();
    expect(optionTitles()).toEqual([SOLO.name, HEAD.name, MEMBER.name, CUSTOMER_1.name]);
    const groups = [...document.body.querySelectorAll(".ant-select-item-group")].map((el) => el.textContent);
    expect(groups).toEqual(["远山"]);
    await pick(MEMBER.name);
    expect(root().textContent).toContain(MEMBER.name);
  });

  it("treats a throwing groupOf as ungrouped", async () => {
    const throwing = () => {
      throw new Error("old record");
    };
    view = await mount(<Harness {...base(fixedLoad([HEAD, SOLO]))} groupOf={throwing} />);
    await openPicker();
    expect(optionTitles()).toEqual([HEAD.name, SOLO.name]);
    expect(document.body.querySelector(".ant-select-item-group")).toBeNull();
  });
});

describe("EntityPicker — groupOf keeps the host's order inside a group", () => {
  it("a keyword that ranks a member above its head still lists the head first inside the group", async () => {
    const head: Customer = { id: "g1", name: "远山（天津）" };
    const member: Customer = { id: "g2", name: "Contoso India", aliases: ["远山"] };
    const subject = (c: Customer) => ({ name: c.name, aliases: c.aliases });
    const load = vi.fn<EntityLoad<Customer>>(async () => [head, member]);
    view = await mount(<Harness {...base(load)} getSubject={subject} groupOf={() => "远山"} />);
    await openPicker();
    await type("远山");
    await settle(DEBOUNCE * 2);
    expect(optionTitles()).toEqual([head.name, member.name]);
  });
});
