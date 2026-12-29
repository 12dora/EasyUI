// @vitest-environment happy-dom
/**
 * 用户风险:选择器里「新建收货地点」只能靠宿主手写 popupRender(点了还会选中选项、不关下拉、没选项时看不到);
 * 依赖父字段的选择(客户 → 地点 / 合同)换了父级还留着旧值、父级没选就让人去选、只有一个候选还要手点;
 * 锁定的值被渲染成灰掉的禁用控件;选择框什么提示都没有。渲染真实 antd Select(不 mock)逐条守住。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { FieldSelect } from "./field-adapter-select";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = { value: "a", label: "甲地点" };
const B = { value: "b", label: "乙地点" };
const C = { value: "c", label: "丙地点" };

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function root(): HTMLElement {
  const el = view?.host.querySelector<HTMLElement>(".ant-select");
  if (!el) throw new Error("missing .ant-select");
  return el;
}

async function openSelect(): Promise<void> {
  await act(async () => {
    root().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
}

function optionTitles(): (string | null)[] {
  return Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).map((el) => el.getAttribute("title"));
}

function footer(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>("[data-part='select-create']");
}

describe("FieldSelect — createAction(下拉底部新建入口)", () => {
  it("打开后底部有入口;点击回调、关下拉,不选中任何选项", async () => {
    const onClick = vi.fn();
    const onChange = vi.fn();
    view = await mount(<FieldSelect options={[A, B]} onChange={onChange} createAction={{ label: "新建收货地点", onClick }} testId="site" />);
    await openSelect();
    expect(optionTitles()).toEqual([A.label, B.label]);
    expect(footer()?.textContent).toBe("新建收货地点");
    expect(footer()?.getAttribute("data-test-id")).toBe("site-create");
    expect(root().classList.contains("ant-select-open")).toBe(true);

    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
    expect(root().classList.contains("ant-select-open")).toBe(false);
  });

  it("没有选项时入口与空态同屏", async () => {
    const onClick = vi.fn();
    view = await mount(<FieldSelect options={[]} notFoundContent="没有收货地点" createAction={{ label: "新建收货地点", onClick }} />);
    await openSelect();
    expect(document.body.textContent).toContain("没有收货地点");
    expect(footer()).not.toBeNull();
    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("宿主自己的 onSearch 照常收到输入", async () => {
    const onSearch = vi.fn();
    view = await mount(<FieldSelect showSearch={{ onSearch }} options={[A]} createAction={{ label: "新建", onClick: () => undefined }} />);
    await openSelect();
    const input = root().querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("missing search input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "甲");
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onSearch).toHaveBeenLastCalledWith("甲");
  });

  it("不给 createAction 时没有入口", async () => {
    view = await mount(<FieldSelect options={[A]} />);
    await openSelect();
    expect(footer()).toBeNull();
  });

  it("宿主受控 open 时只回调 onOpenChange(false),不抢开合", async () => {
    const onOpenChange = vi.fn();
    view = await mount(<FieldSelect open options={[A]} onOpenChange={onOpenChange} createAction={{ label: "新建", onClick: () => undefined }} />);
    await settle();
    await click(footer() as HTMLElement);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("FieldSelect — createAction 关键字(onClick(query))", () => {
  it("点击时把搜索框文字交给 onClick;没输入时为空串", async () => {
    const onClick = vi.fn();
    view = await mount(<FieldSelect showSearch options={[A, B]} createAction={{ label: "新建收货地点", onClick }} />);
    await openSelect();
    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenLastCalledWith("");
    await openSelect();
    const input = root().querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("missing search input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "丁地");
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenLastCalledWith("丁地");
  });

  it("多选里搜后选中一项(缺省按取值过滤,搜 a):rc-select 自己清空搜索框,入口拿到的也是空串", async () => {
    const onClick = vi.fn();
    view = await mount(<FieldSelect mode="multiple" options={[A, B]} createAction={{ label: "新建收货地点", onClick }} />);
    await openSelect();
    const input = root().querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("missing search input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "a");
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    const option = Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).find((el) => el.getAttribute("title") === A.label);
    if (!option) throw new Error("missing option");
    await click(option);
    await settle();
    expect(input.value).toBe("");
    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenLastCalledWith("");
  });

  it("多选 autoClearSearchValue={false}:选中后关键字保留,入口拿到它", async () => {
    const onClick = vi.fn();
    view = await mount(<FieldSelect mode="multiple" autoClearSearchValue={false} options={[A, B]} createAction={{ label: "新建收货地点", onClick }} />);
    await openSelect();
    const input = root().querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("missing search input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "a");
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    const option = Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).find((el) => el.getAttribute("title") === A.label);
    if (!option) throw new Error("missing option");
    await click(option);
    await settle();
    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenLastCalledWith("a");
  });

  it("多选关下拉(Esc)后记下的关键字清空,再开时入口拿到空串", async () => {
    const onClick = vi.fn();
    view = await mount(<FieldSelect mode="multiple" options={[A, B]} createAction={{ label: "新建收货地点", onClick }} />);
    await openSelect();
    const input = root().querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("missing search input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "a");
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true } as KeyboardEventInit));
    });
    await settle();
    expect(root().classList.contains("ant-select-open")).toBe(false);
    await openSelect();
    expect(input.value).toBe("");
    await click(footer() as HTMLElement);
    expect(onClick).toHaveBeenLastCalledWith("");
  });
});

describe("FieldSelect — 缺省占位与只读", () => {
  it("宿主没给 placeholder 时显示「请选择」;给了以宿主为准", async () => {
    view = await mount(
      <>
        <FieldSelect options={[A]} testId="plain" />
        <FieldSelect options={[A]} placeholder="选择公司" testId="own" />
      </>,
    );
    const [plain, own] = Array.from(view.host.querySelectorAll<HTMLElement>(".ant-select"));
    expect(plain?.textContent).toContain("请选择");
    expect(own?.textContent).toContain("选择公司");
    expect(own?.textContent).not.toContain("请选择");
  });

  it("readOnly:显示选项名字、正文色(不是禁用态)、点不开下拉", async () => {
    view = await mount(<FieldSelect options={[A, B]} value="b" readOnly />);
    expect(root().textContent).toContain(B.label);
    expect(root().classList.contains("ant-select-disabled")).toBe(false);
    expect(root().querySelector(".ant-select-clear")).toBeNull();
    await openSelect();
    expect(root().classList.contains("ant-select-open")).toBe(false);
    expect(optionTitles()).toEqual([]);
  });

  it("readOnly 没有值时显示「—」", async () => {
    view = await mount(<FieldSelect options={[A]} readOnly />);
    expect(root().textContent).toContain("—");
  });

  it("labels 逐键覆盖缺省文案,没覆盖的键保持缺省", async () => {
    view = await mount(<FieldSelect options={[A]} labels={{ placeholder: "挑一个" }} />);
    expect(root().textContent).toContain("挑一个");
    expect(root().textContent).not.toContain("请选择");
  });
});

type Spy = (value: string | undefined) => void;

interface HarnessProps {
  optionsOf: (parent: string | undefined) => { value: string; label: string }[];
  parent?: string;
  value?: string;
  loading?: boolean;
  spy?: Spy;
  parentPlaceholder?: string;
}

function Harness({ optionsOf, parent, value, loading, spy, parentPlaceholder }: HarnessProps) {
  const [parentNow, setParent] = useState<string | undefined>(parent);
  const [valueNow, setValue] = useState<string | undefined>(value);
  return (
    <>
      <button type="button" data-test-id="to-b" onClick={() => setParent("b")} />
      <button type="button" data-test-id="to-none" onClick={() => setParent(undefined)} />
      <button type="button" data-test-id="user-clear" onClick={() => setValue(undefined)} />
      <FieldSelect
        parentValue={parentNow}
        parentPlaceholder={parentPlaceholder}
        options={optionsOf(parentNow)}
        loading={loading}
        value={valueNow}
        onChange={(next: string | undefined) => {
          setValue(next);
          spy?.(next);
        }}
      />
    </>
  );
}

const ONE = (parent: string | undefined) => (parent === "a" ? [A] : parent === "b" ? [B] : []);
const MANY = (parent: string | undefined) => (parent ? [A, B, C] : []);

describe("FieldSelect — parentValue 编辑回填", () => {
  it("编辑回填:父字段后到(从空变成有值)不清已有的值", async () => {
    const spy = vi.fn();
    view = await mount(<Harness optionsOf={MANY} value="c" spy={spy} />);
    await click(byTestId(view.host, "to-b"));
    await settle();
    expect(spy).not.toHaveBeenCalled();
    expect(root().textContent).toContain(C.label);
  });

  it("编辑回填:父值与子值同时给出,保留子值", async () => {
    const spy = vi.fn();
    view = await mount(<Harness optionsOf={MANY} parent="a" value="c" spy={spy} />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
    expect(root().textContent).toContain(C.label);
  });
});

describe("FieldSelect — parentValue", () => {
  it("父值为空:禁用并显示「请先选择…」;宿主可覆盖占位", async () => {
    view = await mount(<Harness optionsOf={ONE} />);
    expect(root().classList.contains("ant-select-disabled")).toBe(true);
    expect(root().textContent).toContain("请先选择…");
    await view.unmount();
    view = await mount(<Harness optionsOf={ONE} parent="" parentPlaceholder="请先选择客户" />);
    expect(root().classList.contains("ant-select-disabled")).toBe(true);
    expect(root().textContent).toContain("请先选择客户");
  });

  it("空数组也算父值为空", async () => {
    view = await mount(<FieldSelect parentValue={[]} options={[A]} />);
    expect(root().classList.contains("ant-select-disabled")).toBe(true);
  });

  it("不给 parentValue:没有依赖,不禁用", async () => {
    view = await mount(<FieldSelect options={[A]} />);
    expect(root().classList.contains("ant-select-disabled")).toBe(false);
  });

  it("父值变了清空当前值;首次渲染不清", async () => {
    const spy = vi.fn();
    view = await mount(<Harness optionsOf={MANY} parent="a" value="c" spy={spy} />);
    expect(spy).not.toHaveBeenCalled();
    await click(byTestId(view.host, "to-b"));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(undefined);
  });

  it("父值变空:禁用并清空当前值", async () => {
    const spy = vi.fn();
    view = await mount(<Harness optionsOf={MANY} parent="a" value="c" spy={spy} />);
    await click(byTestId(view.host, "to-none"));
    expect(spy).toHaveBeenCalledWith(undefined);
    expect(root().classList.contains("ant-select-disabled")).toBe(true);
  });

  it("父值有效、选项恰好一项且值为空:自动选中", async () => {
    const spy = vi.fn();
    view = await mount(<Harness optionsOf={ONE} parent="a" spy={spy} />);
    await settle();
    expect(spy).toHaveBeenCalledWith("a");
    expect(root().textContent).toContain(A.label);
  });

  it("换父级后:先清旧值,再自动选新父级下唯一的一项", async () => {
    const spy = vi.fn();
    view = await mount(<Harness optionsOf={ONE} parent="a" spy={spy} />);
    await settle();
    spy.mockClear();
    await click(byTestId(view.host, "to-b"));
    await settle();
    expect(spy.mock.calls.map((call) => call[0])).toEqual([undefined, "b"]);
  });

  it("选项有多项:不自动选", async () => {
    const spy = vi.fn();
    view = await mount(<Harness optionsOf={MANY} parent="a" spy={spy} />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
  });

  it("加载中不自动选;加载完成后再判断", async () => {
    const spy = vi.fn();
    view = await mount(<Harness optionsOf={ONE} parent="a" loading spy={spy} />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
    await view.unmount();
    view = await mount(<Harness optionsOf={ONE} parent="a" spy={spy} />);
    await settle();
    expect(spy).toHaveBeenCalledWith("a");
  });

  it("用户清空后不再自动选回(同一组父值 + 选项只判断一次)", async () => {
    const spy = vi.fn();
    view = await mount(<Harness optionsOf={ONE} parent="a" spy={spy} />);
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "user-clear"));
    await settle();
    expect(root().textContent).not.toContain(A.label);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("编辑既有值:选项恰好一项也不覆盖已有值,之后清空也不自动选回", async () => {
    const spy = vi.fn();
    view = await mount(<Harness optionsOf={ONE} parent="a" value="a" spy={spy} />);
    await settle();
    await click(byTestId(view.host, "user-clear"));
    await settle();
    expect(spy).not.toHaveBeenCalled();
  });

  it("多选:恰好一项且为空 → 选中数组;换父级清成 []", async () => {
    const onChange = vi.fn();
    function Multi() {
      const [parent, setParent] = useState("a");
      const [value, setValue] = useState<string[]>([]);
      return (
        <>
          <button type="button" data-test-id="swap" onClick={() => setParent("z")} />
          <FieldSelect
            mode="multiple"
            parentValue={parent}
            options={parent === "a" ? [A] : [A, B]}
            value={value}
            onChange={(next: string[]) => {
              setValue(next);
              onChange(next);
            }}
          />
        </>
      );
    }
    view = await mount(<Multi />);
    await settle();
    expect(onChange).toHaveBeenLastCalledWith(["a"]);
    await click(byTestId(view.host, "swap"));
    await settle();
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("在 Field 里:id / label 关联照常", async () => {
    view = await mount(
      <Field label="地点">
        <FieldSelect parentValue="a" options={MANY("a")} testId="s" />
      </Field>,
    );
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(view.host.querySelector("input")?.id);
  });
});
