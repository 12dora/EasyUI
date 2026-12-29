// @vitest-environment happy-dom
/**
 * 用户风险:已选值的名字还没回来时露出一串 id(含读屏播报);查无记录时占位一直闪;自由文本无法提交。
 * 渲染真实的 antd Select(不 mock)。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityPicker, type EntityPickerLabels, type EntityPickerProps } from "./entity-picker";
import type { EntityLoad } from "./use-entity-search";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Customer {
  id: string;
  name: string;
}

const LABELS: EntityPickerLabels = { placeholder: "选择客户", loading: "搜索中", empty: "无匹配客户", failed: "加载失败", unknown: "已删除或无权限" };
const DEBOUNCE = 40;
const CUSTOMER_1: Customer = { id: "c1", name: "上海华东机电" };
const CUSTOMER_2: Customer = { id: "c2", name: "苏州精工" };

let view: MountedView | null = null;
beforeEach(() => installReducedMotion());
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

type Extra = Partial<Pick<EntityPickerProps<Customer>, "selectedItems" | "resolveLabels" | "allowText">> & {
  initial?: string;
  valueLabel?: string;
  multiple?: boolean;
  spy?: (value: unknown, items: Customer[]) => void;
};

function Harness({ initial, spy, multiple, valueLabel, ...rest }: Extra) {
  const [value, setValue] = useState<string | null>(initial ?? null);
  const [many, setMany] = useState<string[]>(initial ? [initial] : []);
  const base = { load: vi.fn<EntityLoad<Customer>>(async () => [CUSTOMER_1]), getLabel: (c: Customer) => c.name, labels: LABELS, debounceMs: DEBOUNCE, ...rest };
  if (multiple) return <EntityPicker<Customer> {...base} multiple value={many} onChange={(next) => setMany(next)} />;
  const onChange = (next: string | null, items: Customer[]) => {
    setValue(next);
    spy?.(next, items);
  };
  return <EntityPicker<Customer> {...base} value={value} valueLabel={valueLabel} onChange={onChange} />;
}

function root(): HTMLElement {
  const el = view?.host.querySelector<HTMLElement>(".ant-select");
  if (!el) throw new Error("missing .ant-select");
  return el;
}

/** 已选值名字的状态(EntityPicker 根节点的 `data-label-state`)。 */
const state = () => view?.host.querySelector("[data-part='entity-picker']")?.getAttribute("data-label-state") ?? null;

async function openAndType(text: string): Promise<void> {
  await act(async () => {
    root().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
  const input = root().querySelector<HTMLInputElement>("input");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  await act(async () => {
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle(DEBOUNCE * 2);
}

function optionTitles(): (string | null)[] {
  return Array.from(document.body.querySelectorAll(".ant-select-item-option")).map((el) => el.getAttribute("title"));
}

describe("EntityPicker — value label", () => {
  it("shows the loading text while resolveLabels is in flight, then the name", async () => {
    let finish: (items: Customer[]) => void = () => undefined;
    const resolveLabels = vi.fn(() => new Promise<Customer[]>((resolve) => (finish = resolve)));
    view = await mount(<Harness initial="c2" resolveLabels={resolveLabels} />);
    expect(state()).toBe("pending");
    expect(root().textContent).toContain(LABELS.loading);
    expect(root().textContent).not.toContain("c2");
    expect(resolveLabels).toHaveBeenCalledWith(["c2"], expect.any(AbortSignal));
    await act(async () => finish([CUSTOMER_2]));
    await settle();
    expect(state()).toBeNull();
    expect(root().textContent).toContain(CUSTOMER_2.name);
  });

  it("never leaks the id into rc-select's screen-reader announcement (focused, dropdown closed)", async () => {
    view = await mount(<Harness initial="c2" resolveLabels={() => new Promise<Customer[]>(() => undefined)} />);
    const input = root().querySelector<HTMLInputElement>("input");
    await act(async () => {
      input?.focus();
    });
    await settle();
    // 播报区挂在 .ant-select 外面(宿主包装层里),所以查整个宿主。
    expect(view.host.textContent).not.toContain("c2");
    expect(view.host.textContent).toContain(LABELS.loading);
  });

  it("shows the unknown label once resolving settles without a record, never the id", async () => {
    view = await mount(<Harness initial="c2" resolveLabels={async () => []} />);
    await settle();
    expect(state()).toBe("unknown");
    expect(root().textContent).toContain("已删除或无权限");
    expect(root().textContent).not.toContain("c2");
    expect(root().textContent).not.toContain("搜索中");
  });

  it("shows the unknown label right away without a resolver; selectedItems wins", async () => {
    view = await mount(<Harness initial="c2" />);
    expect(state()).toBe("unknown");
    await view.unmount();
    view = await mount(<Harness initial="c2" selectedItems={[CUSTOMER_2]} />);
    expect(state()).toBeNull();
    expect(root().textContent).toContain(CUSTOMER_2.name);
  });

  it("shows the raw code only when the host passes it as valueLabel", async () => {
    view = await mount(<Harness initial="c2" valueLabel="c2" />);
    expect(root().textContent).toContain("c2");
    expect(state()).toBeNull();
  });
});

describe("EntityPicker — allowText", () => {
  it("offers the typed text and commits it with no items", async () => {
    const spy = vi.fn();
    view = await mount(<Harness allowText spy={spy} />);
    await openAndType("  临时客户 ");
    expect(optionTitles()).toContain("临时客户");
    const el = Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).find((o) => o.getAttribute("title") === "临时客户");
    await act(async () => {
      el?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
    expect(spy).toHaveBeenLastCalledWith("临时客户", []);
    expect(root().textContent).toContain("临时客户");
    expect(state()).toBeNull();
  });

  it("adds no option when the text equals an existing name", async () => {
    view = await mount(<Harness allowText />);
    await openAndType(CUSTOMER_1.name);
    expect(optionTitles()).toEqual([CUSTOMER_1.name]);
  });

  it("is ignored in multiple mode", async () => {
    view = await mount(<Harness allowText multiple />);
    await openAndType("临时客户");
    expect(optionTitles()).not.toContain("临时客户");
  });
});
