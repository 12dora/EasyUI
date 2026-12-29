// @vitest-environment happy-dom
/**
 * 用户风险:依赖父字段的远程选择器(客户 → 合同 / 地点)换了父级还留着旧值、父级没选就让人搜全库、
 * 旧父级的慢请求晚到把新父级的列表覆盖、候选只有一个还要手点、锁定的值被渲染成灰掉的禁用控件。
 * 渲染真实 antd Select(不 mock)逐条守住。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityPicker, type EntityPickerLabels } from "./entity-picker";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Site {
  id: string;
  name: string;
}

const S1: Site = { id: "s1", name: "上海仓库" };
const S2: Site = { id: "s2", name: "苏州仓库" };
const S3: Site = { id: "s3", name: "杭州仓库" };

const LABELS: Partial<EntityPickerLabels> = { placeholder: "选择地点", empty: "无匹配地点" };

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

async function openPicker(): Promise<void> {
  await act(async () => {
    root().dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle();
}

type Data = Record<string, readonly Site[]>;

interface HarnessProps {
  data: Data;
  parent?: string;
  initial?: string | null;
  multiple?: boolean;
  readOnly?: boolean;
  labels?: Partial<EntityPickerLabels>;
  load?: (parent: string | undefined) => Promise<readonly Site[]>;
  spy?: (value: unknown) => void;
}

function Harness({ data, parent, initial, multiple, readOnly, labels, load, spy }: HarnessProps) {
  const [parentNow, setParent] = useState<string | undefined>(parent);
  const [value, setValue] = useState<string | string[] | null>(initial ?? (multiple ? [] : null));
  const onChange = (next: string | string[] | null) => {
    setValue(next);
    spy?.(next);
  };
  const common = {
    load: () => (load ? load(parentNow) : Promise.resolve(data[parentNow ?? ""] ?? [])),
    getLabel: (site: Site) => site.name,
    parentValue: parentNow,
    readOnly,
    labels: labels ?? LABELS,
    testId: "site-picker",
  };
  return (
    <>
      <button type="button" data-test-id="to-b" onClick={() => setParent("b")} />
      <button type="button" data-test-id="to-none" onClick={() => setParent(undefined)} />
      {multiple ? (
        <EntityPicker<Site> {...common} multiple value={Array.isArray(value) ? value : []} onChange={onChange} />
      ) : (
        <EntityPicker<Site> {...common} value={typeof value === "string" ? value : null} valueLabel={typeof value === "string" ? S1.name : undefined} onChange={onChange} />
      )}
    </>
  );
}

const DATA: Data = { a: [S1, S2, S3], b: [S2], c: [S1] };

describe("EntityPicker — parentValue", () => {
  it("父值为空:禁用、占位「请先选择…」、不加载(打开也不搜)", async () => {
    const load = vi.fn(async () => [S1]);
    view = await mount(<Harness data={DATA} load={load} />);
    await settle();
    expect(root().classList.contains("ant-select-disabled")).toBe(true);
    expect(root().textContent).toContain("请先选择…");
    await openPicker();
    expect(load).not.toHaveBeenCalled();
  });

  it("labels.parentPlaceholder 覆盖占位", async () => {
    view = await mount(<Harness data={DATA} labels={{ ...LABELS, parentPlaceholder: "请先选择客户" }} />);
    expect(root().textContent).toContain("请先选择客户");
  });

  it("不给 parentValue:行为不变(不禁用、不主动加载)", async () => {
    const load = vi.fn(async () => [S1]);
    view = await mount(<EntityPicker<Site> load={load} getLabel={(site) => site.name} value={null} onChange={() => undefined} labels={LABELS} />);
    await settle();
    expect(root().classList.contains("ant-select-disabled")).toBe(false);
    expect(load).not.toHaveBeenCalled();
  });

  it("父值有效、空关键字加载回来恰好一项且值为空:自动选中", async () => {
    const spy = vi.fn();
    view = await mount(<Harness data={DATA} parent="b" spy={spy} />);
    await settle();
    expect(spy).toHaveBeenCalledWith("s2");
    expect(root().textContent).toContain(S2.name);
  });

  it("多项候选:加载了但不自动选", async () => {
    const spy = vi.fn();
    const load = vi.fn(async () => [S1, S2, S3]);
    view = await mount(<Harness data={DATA} parent="a" load={load} spy={spy} />);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(spy).not.toHaveBeenCalled();
  });

  it("多选:恰好一项且为空 → [id]", async () => {
    const spy = vi.fn();
    view = await mount(<Harness data={DATA} parent="b" multiple spy={spy} />);
    await settle();
    expect(spy).toHaveBeenCalledWith(["s2"]);
  });

  it("换父级:清空旧值,并按新父级加载、自动选唯一一项", async () => {
    const spy = vi.fn();
    view = await mount(<Harness data={DATA} parent="a" initial="s1" spy={spy} />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
    await click(byTestId(view.host, "to-b"));
    await settle();
    expect(spy.mock.calls.map((call) => call[0])).toEqual([null, "s2"]);
  });

  it("换父级后多项候选:值清空,不自动选", async () => {
    const spy = vi.fn();
    function Swap() {
      const [parent, setParent] = useState("c");
      const [value, setValue] = useState<string | null>("s1");
      return (
        <>
          <button type="button" data-test-id="to-a" onClick={() => setParent("a")} />
          <EntityPicker<Site>
            load={async () => DATA[parent] ?? []}
            getLabel={(site) => site.name}
            parentValue={parent}
            value={value}
            valueLabel={S1.name}
            onChange={(next) => {
              setValue(next);
              spy(next);
            }}
            labels={LABELS}
          />
        </>
      );
    }
    view = await mount(<Swap />);
    await settle();
    await click(byTestId(view.host, "to-a"));
    await settle();
    expect(spy.mock.calls.map((call) => call[0])).toEqual([null]);
  });

  it("换父级作废进行中的加载:旧父级晚到的结果不进列表", async () => {
    let releaseOld: (items: readonly Site[]) => void = () => undefined;
    const old = new Promise<readonly Site[]>((resolve) => {
      releaseOld = resolve;
    });
    const spy = vi.fn();
    view = await mount(<Harness data={DATA} parent="a" load={(parent) => (parent === "a" ? old : Promise.resolve(DATA.b ?? []))} spy={spy} />);
    await click(byTestId(view.host, "to-b"));
    await settle();
    expect(spy.mock.calls.map((call) => call[0])).toEqual(["s2"]);
    await act(async () => {
      releaseOld([S1, S3]);
    });
    await settle();
    expect(spy.mock.calls.map((call) => call[0])).toEqual(["s2"]);
  });

  it("父值变空:禁用并清空当前值,不加载", async () => {
    const spy = vi.fn();
    view = await mount(<Harness data={DATA} parent="a" initial="s1" spy={spy} />);
    await settle();
    await click(byTestId(view.host, "to-none"));
    await settle();
    expect(spy.mock.calls.map((call) => call[0])).toEqual([null]);
    expect(root().classList.contains("ant-select-disabled")).toBe(true);
  });
});

describe("EntityPicker — parentValue 编辑回填", () => {
  it("编辑回填:父字段后到(从空变成有值)不清子字段已有的值,也不重新加载", async () => {
    const spy = vi.fn();
    const load = vi.fn(async () => [S2]);
    view = await mount(<Harness data={DATA} initial="s1" load={load} spy={spy} />);
    await settle();
    await click(byTestId(view.host, "to-b"));
    await settle();
    expect(spy).not.toHaveBeenCalled();
    expect(root().textContent).toContain(S1.name);
    expect(load).not.toHaveBeenCalled();
  });

  it("编辑回填:父值与子值同时给出,保留子值", async () => {
    const spy = vi.fn();
    view = await mount(<Harness data={DATA} parent="b" initial="s1" spy={spy} />);
    await settle();
    expect(spy).not.toHaveBeenCalled();
    expect(root().textContent).toContain(S1.name);
  });
});

describe("EntityPicker — 占位与只读", () => {
  it("给 labels.noun 且没有自定义占位:「搜索客户」;自定义占位优先", async () => {
    view = await mount(
      <>
        <EntityPicker<Site> load={async () => []} getLabel={(site) => site.name} value={null} onChange={() => undefined} labels={{ noun: "客户" }} />
        <EntityPicker<Site> load={async () => []} getLabel={(site) => site.name} value={null} onChange={() => undefined} labels={{ noun: "客户", placeholder: "按名称搜索" }} />
      </>,
    );
    const [first, second] = Array.from(view.host.querySelectorAll<HTMLElement>(".ant-select"));
    expect(first?.textContent).toContain("搜索客户");
    expect(second?.textContent).toContain("按名称搜索");
  });

  it("readOnly:显示名字(不露编码)、正文色、点不开、不加载", async () => {
    const load = vi.fn(async () => [S1]);
    view = await mount(
      <EntityPicker<Site> load={load} getLabel={(site) => site.name} value="s1" selectedItems={[S1]} readOnly onChange={() => undefined} labels={LABELS} />,
    );
    await settle();
    expect(root().textContent).toContain(S1.name);
    expect(root().textContent).not.toContain("s1");
    expect(root().classList.contains("ant-select-disabled")).toBe(false);
    expect(root().querySelector(".ant-select-clear")).toBeNull();
    await openPicker();
    expect(root().classList.contains("ant-select-open")).toBe(false);
    expect(load).not.toHaveBeenCalled();
  });

  it("readOnly 没有值时显示「—」", async () => {
    view = await mount(<EntityPicker<Site> load={async () => []} getLabel={(site) => site.name} value={null} readOnly onChange={() => undefined} labels={LABELS} />);
    expect(root().textContent).toContain("—");
  });
});
