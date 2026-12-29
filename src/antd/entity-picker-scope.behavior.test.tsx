// @vitest-environment happy-dom
/**
 * 用户风险:依赖父字段的实体选择器以停用态挂载、之后才启用时不加载 / 不自动选;
 * 唯一候选在途时被切成停用 / 只读,结果回来仍改了已锁定的字段;只读多选能被键盘 Backspace 删值、被父值联动清空;
 * StrictMode 下重复加载 / 重复选中;用户清空后因值变化被重新选回。渲染真实 antd Select(不 mock)。
 */
import { StrictMode, act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityPicker } from "./entity-picker";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Site {
  id: string;
  name: string;
}

const S1: Site = { id: "s1", name: "上海仓库" };
const S2: Site = { id: "s2", name: "苏州仓库" };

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

interface HarnessProps {
  load: () => Promise<readonly Site[]>;
  initial?: string | null;
  disabled?: boolean;
  readOnly?: boolean;
  spy: (value: unknown) => void;
}

function Harness({ load, initial = null, disabled, readOnly, spy }: HarnessProps) {
  const [parent, setParent] = useState("a");
  const [value, setValue] = useState<string | null>(initial);
  const [off, setOff] = useState(disabled === true);
  const [lock, setLock] = useState(readOnly === true);
  return (
    <>
      <button type="button" data-test-id="enable" onClick={() => setOff(false)} />
      <button type="button" data-test-id="disable" onClick={() => setOff(true)} />
      <button type="button" data-test-id="lock" onClick={() => setLock(true)} />
      <button type="button" data-test-id="to-b" onClick={() => setParent("b")} />
      <button type="button" data-test-id="user-clear" onClick={() => setValue(null)} />
      <EntityPicker<Site>
        load={load}
        getLabel={(site) => site.name}
        parentValue={parent}
        disabled={off}
        readOnly={lock}
        value={value}
        valueLabel={value ? S1.name : undefined}
        onChange={(next) => {
          setValue(next);
          spy(next);
        }}
      />
    </>
  );
}

describe("EntityPicker 父依赖 — 启用状态变化", () => {
  it("以停用态挂载不加载;之后启用才加载并自动选唯一项", async () => {
    const spy = vi.fn();
    const load = vi.fn(async () => [S2]);
    view = await mount(<Harness load={load} disabled spy={spy} />);
    await settle();
    expect(load).not.toHaveBeenCalled();
    await click(byTestId(view.host, "enable"));
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("s2");
  });

  it("唯一项在途时被停用 / 只读:结果回来不再选中", async () => {
    for (const trigger of ["disable", "lock"]) {
      const spy = vi.fn();
      let release: (items: readonly Site[]) => void = () => undefined;
      const pending = new Promise<readonly Site[]>((resolve) => {
        release = resolve;
      });
      view = await mount(<Harness load={() => pending} spy={spy} />);
      await click(byTestId(view.host, trigger));
      await act(async () => {
        release([S2]);
      });
      await settle();
      expect(spy).not.toHaveBeenCalled();
      await view.unmount();
      view = null;
      document.body.innerHTML = "";
    }
  });

  it("值的普通变化不重新加载:自动选中后用户清空,不会被选回", async () => {
    const spy = vi.fn();
    const load = vi.fn(async () => [S2]);
    view = await mount(<Harness load={load} spy={spy} />);
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "user-clear"));
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("停用后再启用(父值没变):已为这个父值选过 / 放弃过就不重新加载、不重选;在途被取消的则重新加载", async () => {
    const spy = vi.fn();
    const load = vi.fn(async () => [S2]);
    view = await mount(<Harness load={load} spy={spy} />);
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "user-clear"));
    await click(byTestId(view.host, "disable"));
    await click(byTestId(view.host, "enable"));
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledTimes(1);
    await view.unmount();

    const retry = vi.fn();
    const second = vi.fn<() => Promise<readonly Site[]>>().mockImplementationOnce(() => new Promise(() => undefined)).mockImplementation(async () => [S2]);
    view = await mount(<Harness load={second} spy={retry} />);
    await click(byTestId(view.host, "disable"));
    await click(byTestId(view.host, "enable"));
    await settle();
    expect(second).toHaveBeenCalledTimes(2);
    expect(retry).toHaveBeenCalledWith("s2");
  });

  it("StrictMode:只选中一次", async () => {
    const spy = vi.fn();
    view = await mount(
      <StrictMode>
        <Harness load={async () => [S2]} spy={spy} />
      </StrictMode>,
    );
    await settle();
    expect(spy.mock.calls.map((call) => call[0])).toEqual(["s2"]);
  });
});

describe("EntityPicker readOnly — 一切变更入口不生效", () => {
  it("多选只读:Backspace 不删值、不回调;标签删除图标被隐藏", async () => {
    const onChange = vi.fn();
    view = await mount(
      <EntityPicker<Site>
        multiple
        maxTagCount={5}
        readOnly
        load={async () => [S1, S2]}
        getLabel={(site) => site.name}
        selectedItems={[S1, S2]}
        value={["s1", "s2"]}
        onChange={onChange}
      />,
    );
    expect(root().className).toContain("ant-select-selection-item-remove");
    const input = root().querySelector("input") as HTMLInputElement;
    await act(async () => {
      input.focus();
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", keyCode: 8, which: 8, bubbles: true, cancelable: true }));
    });
    await settle();
    expect(onChange).not.toHaveBeenCalled();
    expect(root().textContent).toContain(S2.name);
  });

  it("只读:父值变了不清已有的值", async () => {
    const spy = vi.fn();
    view = await mount(<Harness load={async () => [S1]} initial="s1" readOnly spy={spy} />);
    await settle();
    await click(byTestId(view.host, "to-b"));
    await settle();
    expect(spy).not.toHaveBeenCalled();
    expect(root().textContent).toContain(S1.name);
  });
});

describe("EntityPicker parentValue — onChange 来源与 autoSelect", () => {
  function Source({ load, autoSelect, spy }: { load: () => Promise<readonly Site[]>; autoSelect?: boolean; spy: (value: unknown, meta: unknown) => void }) {
    const [parent, setParent] = useState("a");
    const [value, setValue] = useState<string | null>(null);
    return (
      <>
        <button type="button" data-test-id="to-b" onClick={() => setParent("b")} />
        <EntityPicker<Site>
          load={load}
          getLabel={(site) => site.name}
          parentValue={parent}
          autoSelect={autoSelect}
          selectedItems={[S1, S2]}
          value={value}
          onChange={(next, _items, meta) => {
            setValue(next);
            spy(next, meta);
          }}
        />
      </>
    );
  }

  it("自动选中与父值联动清空的 meta.source 是 auto", async () => {
    const spy = vi.fn();
    view = await mount(<Source load={async () => [S2]} spy={spy} />);
    await settle();
    expect(spy).toHaveBeenLastCalledWith("s2", { source: "auto" });
    await click(byTestId(view.host, "to-b"));
    await settle();
    expect(spy.mock.calls.slice(0, 2).map((call) => call[1])).toEqual([{ source: "auto" }, { source: "auto" }]);
  });

  it("用户在下拉里选的是 user", async () => {
    const spy = vi.fn();
    view = await mount(<Source load={async () => [S1, S2]} spy={spy} />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
    await act(async () => {
      root().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    });
    await settle();
    const option = Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).find((el) => el.getAttribute("title") === S2.name);
    await act(async () => {
      option?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
    expect(spy).toHaveBeenLastCalledWith("s2", { source: "user" });
  });

  it("autoSelect={false}:不自动选,也不主动加载;打开下拉才搜", async () => {
    const spy = vi.fn();
    const load = vi.fn(async () => [S2]);
    view = await mount(<Source load={load} autoSelect={false} spy={spy} />);
    await settle();
    expect(load).not.toHaveBeenCalled();
    await act(async () => {
      root().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    });
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(spy).not.toHaveBeenCalled();
  });
});
