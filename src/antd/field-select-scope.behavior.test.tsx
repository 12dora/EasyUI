// @vitest-environment happy-dom
/**
 * 用户风险:只读回显露出原始 id / 被键盘改掉 / 被父值联动改掉;清空父值再选回同一父值不再自动选;
 * labelInValue / fieldNames 下自动选中给宿主的值形状不对;非受控选择框的联动只改了回调、界面没变;StrictMode 下联动重复触发。
 */
import { StrictMode, act, useState, type ReactNode } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldSelect } from "./field-adapter-select";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = { value: "a", label: "甲地点" };
const B = { value: "b", label: "乙地点" };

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

describe("FieldSelect readOnly — 只读回显不露取值", () => {
  it("值先于选项到达:明确加载完显示「已删除或无权限」,加载中 / 没给 loading 且无选项显示「加载中」,绝不显示 id", async () => {
    view = await mount(
      <>
        <div data-test-id="unknown">
          <FieldSelect readOnly value="site-123" options={[]} loading={false} />
        </div>
        <div data-test-id="implicit">
          <FieldSelect readOnly value="site-123" options={[]} />
        </div>
        <div data-test-id="loading">
          <FieldSelect readOnly value="site-123" options={[]} loading />
        </div>
      </>,
    );
    expect(byTestId(view.host, "unknown").textContent).toContain("已删除或无权限");
    expect(byTestId(view.host, "loading").textContent).toContain("正在加载");
    expect(byTestId(view.host, "implicit").textContent).toContain("正在加载");
    expect(view.host.textContent).not.toContain("site-123");
  });

  it("停用(disabled)的选项仍用来回显名字", async () => {
    view = await mount(<FieldSelect readOnly value="a" options={[{ ...A, disabled: true }]} />);
    expect(root().textContent).toContain(A.label);
  });

  it("labelInValue 给的 label / 子节点 Option / fieldNames 都能回显", async () => {
    view = await mount(
      <>
        <div data-test-id="liv">
          <FieldSelect readOnly labelInValue value={{ value: "site-1", label: "上海仓库" }} options={[]} />
        </div>
        <div data-test-id="children">
          <FieldSelect readOnly value="a">
            <FieldSelect.Option value="a">甲地点</FieldSelect.Option>
          </FieldSelect>
        </div>
        <div data-test-id="names">
          <FieldSelect readOnly value="x" fieldNames={{ value: "id", label: "name" }} options={[{ id: "x", name: "命名仓库" }]} />
        </div>
      </>,
    );
    expect(byTestId(view.host, "liv").textContent).toContain("上海仓库");
    expect(byTestId(view.host, "children").textContent).toContain("甲地点");
    expect(byTestId(view.host, "names").textContent).toContain("命名仓库");
    expect(view.host.textContent).not.toContain("site-1");
  });

  it("多选只读:每个值回显名字;选项后来被清空仍显示见过的名字", async () => {
    function Swap() {
      const [options, setOptions] = useState([A, B]);
      return (
        <>
          <button type="button" data-test-id="drop" onClick={() => setOptions([])} />
          <FieldSelect readOnly mode="multiple" maxTagCount={5} value={["a", "b"]} options={options} />
        </>
      );
    }
    view = await mount(<Swap />);
    expect(root().textContent).toContain(A.label);
    expect(root().textContent).toContain(B.label);
    await click(byTestId(view.host, "drop"));
    expect(root().textContent).toContain(A.label);
    expect(root().textContent).not.toMatch(/\ba\b|\bb\b/);
  });
});

describe("FieldSelect readOnly — 一切变更入口不生效", () => {
  it("多选只读:Backspace 不删最后一项、不回调;标签删除图标被隐藏", async () => {
    const onChange = vi.fn();
    view = await mount(<FieldSelect readOnly mode="multiple" maxTagCount={5} value={["a", "b"]} options={[A, B]} onChange={onChange} />);
    expect(root().className).toContain("ant-select-selection-item-remove");
    const input = root().querySelector("input") as HTMLInputElement;
    await act(async () => {
      input.focus();
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", keyCode: 8, which: 8, bubbles: true, cancelable: true }));
    });
    await settle();
    expect(onChange).not.toHaveBeenCalled();
    expect(root().textContent).toContain(B.label);
  });

  it("只读 + parentValue:不自动选中、父值变了也不清", async () => {
    const onChange = vi.fn();
    function Harness() {
      const [parent, setParent] = useState("a");
      return (
        <>
          <button type="button" data-test-id="to-b" onClick={() => setParent("b")} />
          <div data-test-id="empty">
            <FieldSelect readOnly parentValue={parent} options={[A]} onChange={onChange} />
          </div>
          <div data-test-id="filled">
            <FieldSelect readOnly parentValue={parent} value="b" options={[A, B]} onChange={onChange} />
          </div>
        </>
      );
    }
    view = await mount(<Harness />);
    await settle();
    await click(byTestId(view.host, "to-b"));
    await settle();
    expect(onChange).not.toHaveBeenCalled();
    expect(byTestId(view.host, "filled").textContent).toContain(B.label);
  });
});

type Spy = (value: unknown, option?: unknown) => void;

interface ScopeProps {
  optionsOf: (parent: string | undefined) => Record<string, unknown>[];
  parent?: string;
  loading?: boolean;
  spy: Spy;
  extra?: Record<string, unknown>;
  children?: ReactNode;
}

function Scope({ optionsOf, parent, loading, spy, extra }: ScopeProps) {
  const [parentNow, setParent] = useState<string | undefined>(parent);
  const [loadingNow, setLoading] = useState(loading === true);
  const [value, setValue] = useState<unknown>(undefined);
  return (
    <>
      <button type="button" data-test-id="to-a" onClick={() => setParent("a")} />
      <button type="button" data-test-id="to-none" onClick={() => setParent(undefined)} />
      <button type="button" data-test-id="load-start" onClick={() => setLoading(true)} />
      <button type="button" data-test-id="load-done" onClick={() => setLoading(false)} />
      <button type="button" data-test-id="user-clear" onClick={() => setValue(undefined)} />
      <FieldSelect
        {...extra}
        parentValue={parentNow}
        options={optionsOf(parentNow)}
        loading={loadingNow}
        value={value}
        onChange={(next: unknown, option: unknown) => {
          setValue(next);
          spy(next, option);
        }}
      />
    </>
  );
}

const ONE = (parent: string | undefined) => (parent === "a" ? [A] : []);

describe("FieldSelect parentValue — 自动选中的代次", () => {
  it("A → 空 → A:再次进入同一父值仍自动选唯一项", async () => {
    const spy = vi.fn();
    view = await mount(<Scope optionsOf={ONE} parent="a" spy={spy} />);
    await settle();
    expect(spy.mock.calls.map((call) => call[0])).toEqual(["a"]);
    await click(byTestId(view.host, "to-none"));
    await settle();
    await click(byTestId(view.host, "to-a"));
    await settle();
    expect(spy.mock.calls.map((call) => call[0])).toEqual(["a", undefined, "a"]);
  });

  it("同一实例 loading 先 true 后 false:加载结束再判断;用户清空后再次加载不重新自动选(只在父范围变化时重置)", async () => {
    const spy = vi.fn();
    view = await mount(<Scope optionsOf={ONE} parent="a" loading spy={spy} />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
    await click(byTestId(view.host, "load-done"));
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "user-clear"));
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "load-start"));
    await click(byTestId(view.host, "load-done"));
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("多选:A → 空 → A 同样重新自动选", async () => {
    const spy = vi.fn();
    view = await mount(<Scope optionsOf={ONE} parent="a" spy={spy} extra={{ mode: "multiple" }} />);
    await settle();
    await click(byTestId(view.host, "to-none"));
    await settle();
    await click(byTestId(view.host, "to-a"));
    await settle();
    expect(spy.mock.calls.map((call) => call[0])).toEqual([["a"], [], ["a"]]);
  });

  it("StrictMode:自动选中只触发一次", async () => {
    const spy = vi.fn();
    view = await mount(
      <StrictMode>
        <Scope optionsOf={ONE} parent="a" spy={spy} />
      </StrictMode>,
    );
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("FieldSelect parentValue — 自动选中的值形状", () => {
  it("labelInValue:{ value, label };多选 labelInValue:数组", async () => {
    const spy = vi.fn();
    view = await mount(<Scope optionsOf={ONE} parent="a" spy={spy} extra={{ labelInValue: true }} />);
    await settle();
    expect(spy).toHaveBeenCalledWith({ value: "a", label: "甲地点" }, expect.anything());
    await view.unmount();
    const multi = vi.fn();
    view = await mount(<Scope optionsOf={ONE} parent="a" spy={multi} extra={{ labelInValue: true, mode: "multiple" }} />);
    await settle();
    expect(multi.mock.calls[0]?.[0]).toEqual([{ value: "a", label: "甲地点" }]);
  });

  it("fieldNames:按自定义字段取值,option 参数是原对象", async () => {
    const spy = vi.fn();
    const raw = { id: "x", name: "命名仓库" };
    view = await mount(<Scope optionsOf={(parent) => (parent ? [raw] : [])} parent="a" spy={spy} extra={{ fieldNames: { value: "id", label: "name" } }} />);
    await settle();
    expect(spy).toHaveBeenCalledWith("x", raw);
  });

  it("停用的唯一选项不算候选", async () => {
    const spy = vi.fn();
    view = await mount(<Scope optionsOf={() => [{ ...A, disabled: true }]} parent="a" spy={spy} />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("FieldSelect parentValue — 非受控", () => {
  function Uncontrolled({ defaultValue, spy }: { defaultValue?: string; spy: Spy }) {
    const [parent, setParent] = useState<string | undefined>("a");
    return (
      <>
        <button type="button" data-test-id="to-b" onClick={() => setParent("b")} />
        <FieldSelect parentValue={parent} defaultValue={defaultValue} options={parent === "a" ? [A] : [A, B]} onChange={spy} />
      </>
    );
  }

  it("不给 value:唯一项自动选中后界面真的显示它", async () => {
    const spy = vi.fn();
    view = await mount(<Uncontrolled spy={spy} />);
    await settle();
    expect(spy).toHaveBeenCalledWith("a", expect.anything(), { source: "auto" });
    expect(root().textContent).toContain(A.label);
  });

  it("defaultValue:换父级后界面里的旧值被清掉", async () => {
    const spy = vi.fn();
    view = await mount(<Uncontrolled defaultValue="a" spy={spy} />);
    await settle();
    expect(root().textContent).toContain(A.label);
    await click(byTestId(view.host, "to-b"));
    await settle();
    expect(spy).toHaveBeenCalledWith(undefined, expect.anything(), { source: "auto" });
    expect(root().textContent).not.toContain(A.label);
  });
});

describe("FieldSelect parentValue — onChange 来源与 autoSelect", () => {
  function Source({ spy, autoSelect }: { spy: (value: unknown, meta: unknown) => void; autoSelect?: boolean }) {
    const [parent, setParent] = useState("a");
    const [value, setValue] = useState<string | undefined>(undefined);
    return (
      <>
        <button type="button" data-test-id="to-b" onClick={() => setParent("b")} />
        <FieldSelect
          parentValue={parent}
          autoSelect={autoSelect}
          options={parent === "a" ? [A] : [A, B]}
          value={value}
          onChange={(next: string | undefined, _option, meta) => {
            setValue(next);
            spy(next, meta);
          }}
        />
      </>
    );
  }

  it("自动选中与父值联动清空的 meta.source 是 auto;用户选择是 user", async () => {
    const spy = vi.fn();
    view = await mount(<Source spy={spy} />);
    await settle();
    expect(spy).toHaveBeenLastCalledWith("a", { source: "auto" });
    await click(byTestId(view.host, "to-b"));
    await settle();
    expect(spy).toHaveBeenLastCalledWith(undefined, { source: "auto" });
    await act(async () => {
      root().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    });
    await settle();
    const option = Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).find((el) => el.getAttribute("title") === B.label);
    await act(async () => {
      option?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
    expect(spy).toHaveBeenLastCalledWith("b", { source: "user" });
  });

  it("autoSelect={false}:唯一选项也不自动选", async () => {
    const spy = vi.fn();
    view = await mount(<Source spy={spy} autoSelect={false} />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("FieldSelect — tags 只读回显与搜索中不自动选", () => {
  it("readOnly + mode=tags:自由输入的值没有对应选项,也显示它本身,不是「已删除或无权限」", async () => {
    view = await mount(<FieldSelect readOnly mode="tags" maxTagCount={5} value={["自由标签"]} options={[]} />);
    expect(root().textContent).toContain("自由标签");
    expect(root().textContent).not.toContain("已删除或无权限");
  });

  it("搜索框有关键字时(宿主远程收窄到一项)不自动选;没有关键字的唯一项仍自动选", async () => {
    const spy = vi.fn();
    function Remote() {
      const [query, setQuery] = useState("");
      const [value, setValue] = useState<string | undefined>(undefined);
      return (
        <FieldSelect
          parentValue="a"
          showSearch={{ onSearch: setQuery, filterOption: false }}
          options={query ? [A] : [A, B]}
          value={value}
          onChange={(next: string | undefined) => {
            setValue(next);
            spy(next);
          }}
        />
      );
    }
    view = await mount(<Remote />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
    const input = root().querySelector("input") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "甲");
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    expect(spy).not.toHaveBeenCalled();
  });
});
