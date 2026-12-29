// @vitest-environment happy-dom
/**
 * 用户风险:只用键盘录入时到不了下拉底部的「新建」入口 —— rc-select 的 Tab 会选中高亮项(误选)或在没有选项时直接关下拉。
 * `FieldSelect` 与 `EntityPicker` 共用同一条键盘路径,这里用同一组用例守住两者。渲染真实 antd Select。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "../primitives/dialog";
import { EntityPicker } from "./entity-picker";
import { FieldSelect } from "./field-adapter-select";
import type { SelectCreateAction } from "./select-create-footer";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Customer {
  id: string;
  name: string;
}

const CUSTOMER_1: Customer = { id: "c1", name: "上海华东机电" };
const CUSTOMER_2: Customer = { id: "c2", name: "张江精工" };

interface CaseInput {
  /** false:没有选项(EntityPicker 为加载失败,FieldSelect 为空选项)。 */
  withOptions: boolean;
  onChange(): void;
  createAction?: SelectCreateAction;
}

const failing = async (): Promise<Customer[]> => {
  throw new Error("500");
};

const CASES: { name: string; render(input: CaseInput): ReactNode }[] = [
  {
    name: "EntityPicker",
    render: ({ withOptions, onChange, createAction }) => (
      <EntityPicker<Customer>
        load={withOptions ? async () => [CUSTOMER_1, CUSTOMER_2] : failing}
        getLabel={(item) => item.name}
        value={null}
        onChange={onChange}
        createAction={createAction}
      />
    ),
  },
  {
    name: "FieldSelect",
    render: ({ withOptions, onChange, createAction }) => (
      <FieldSelect
        showSearch
        options={withOptions ? [{ value: "c1", label: CUSTOMER_1.name }, { value: "c2", label: CUSTOMER_2.name }] : []}
        onChange={onChange}
        createAction={createAction}
      />
    ),
  },
];

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function root(): HTMLElement {
  // 对话框传送到 body:从 body 找(下拉层的类名是 ant-select-dropdown,不会命中)。
  const el = document.body.querySelector<HTMLElement>(".ant-select");
  if (!el) throw new Error("missing .ant-select");
  return el;
}

function searchInput(): HTMLInputElement {
  const el = root().querySelector<HTMLInputElement>("input");
  if (!el) throw new Error("missing search input");
  return el;
}

function footer(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>("[data-part='select-create']");
}

async function openSelect(): Promise<void> {
  await act(async () => {
    root().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
  searchInput().focus();
}

async function keydown(target: Element, init: KeyboardEventInit): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
  });
}

describe.each(CASES)("$name — createAction 键盘路径", ({ render }) => {
  it("有选项时 Tab 移到入口而不选中高亮项;Shift+Tab 回搜索框;Esc 关下拉并回搜索框", async () => {
    const onChange = vi.fn();
    view = await mount(render({ withOptions: true, onChange, createAction: { label: "新建", onClick: () => undefined } }));
    await openSelect();
    await keydown(searchInput(), { key: "Tab" });
    expect(document.activeElement).toBe(footer());
    expect(onChange).not.toHaveBeenCalled();
    expect(root().classList.contains("ant-select-open")).toBe(true);

    await keydown(footer() as HTMLElement, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(searchInput());

    await keydown(searchInput(), { key: "Tab" });
    await keydown(footer() as HTMLElement, { key: "Escape" });
    expect(root().classList.contains("ant-select-open")).toBe(false);
    expect(document.activeElement).toBe(searchInput());
  });

  it("入口上 Tab:关下拉、焦点回搜索框且不拦默认行为(浏览器随即 Tab 到下一个字段)", async () => {
    view = await mount(
      <>
        {render({ withOptions: true, onChange: () => undefined, createAction: { label: "新建", onClick: () => undefined } })}
        <button type="button">下一个</button>
      </>,
    );
    await openSelect();
    await keydown(searchInput(), { key: "Tab" });
    const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    await act(async () => {
      footer()?.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(searchInput());
    expect(root().classList.contains("ant-select-open")).toBe(false);
  });

  it("对话框里:入口上 Tab 同样回到搜索框,焦点陷阱不拦(后面还有字段)", async () => {
    view = await mount(
      <Dialog open onClose={() => undefined} title="编辑">
        {render({ withOptions: true, onChange: () => undefined, createAction: { label: "新建", onClick: () => undefined } })}
        <button type="button">下一个</button>
      </Dialog>,
    );
    await settle();
    await openSelect();
    await keydown(searchInput(), { key: "Tab" });
    expect(document.activeElement).toBe(footer());
    const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    await act(async () => {
      footer()?.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(searchInput());
  });

  it("没有选项时 Tab 同样到入口,点击触发", async () => {
    const onClick = vi.fn();
    view = await mount(render({ withOptions: false, onChange: () => undefined, createAction: { label: "新建", onClick } }));
    await openSelect();
    await keydown(searchInput(), { key: "Tab" });
    expect(document.activeElement).toBe(footer());
    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenCalledWith("");
  });

  it("组字中的 Tab 不接管", async () => {
    view = await mount(render({ withOptions: true, onChange: () => undefined, createAction: { label: "新建", onClick: () => undefined } }));
    await openSelect();
    await keydown(searchInput(), { key: "Tab", isComposing: true });
    expect(document.activeElement).not.toBe(footer());
  });

  it("没有 createAction 时没有入口,Tab 照旧交给 rc-select", async () => {
    view = await mount(render({ withOptions: true, onChange: () => undefined }));
    await openSelect();
    expect(footer()).toBeNull();
  });
});
