// @vitest-environment happy-dom
/**
 * 用户风险:录入页一张表单十几个远程选择器,任何一个字段变化都让整张表单重渲染;选择器每次都给 antd Select
 * 新的选项数组 / 渲染函数 / 回调,antd 就整表重建选项与已选值,打字发涩。这里在边界上记下 Select 收到的 props:
 * 输入不变时身份不变,输入真的变了才换(memo 键不缺,不会显示旧数据)。
 */
import type { SelectProps } from "antd";
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityPicker } from "./entity-picker";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const seen = vi.hoisted(() => ({ props: [] as SelectProps[] }));

vi.mock("antd", async (importOriginal) => {
  const actual = await importOriginal<typeof import("antd")>();
  const Select = (props: SelectProps) => {
    seen.props.push(props);
    return null;
  };
  return { ...actual, Select };
});

interface Customer {
  id: string;
  name: string;
}

const CUSTOMER_1: Customer = { id: "c1", name: "上海华东机电" };
const CUSTOMER_2: Customer = { id: "c2", name: "苏州精工" };
const getLabel = (item: Customer) => item.name;
const load = async () => [CUSTOMER_1, CUSTOMER_2];

let view: MountedView | null = null;
let bump: () => void = () => undefined;

afterEach(async () => {
  await view?.unmount();
  view = null;
  seen.props = [];
});

interface ParentProps {
  value?: string | null;
  excludeIds?: readonly string[];
}

/** 像宿主表单一样:内联 labels / selectedItems / onChange / createAction,另有一个与选择器无关的状态。 */
function Parent({ value = "c1", excludeIds }: ParentProps) {
  const [tick, setTick] = useState(0);
  bump = () => setTick((n) => n + 1);
  return (
    <div data-tick={tick}>
      <EntityPicker<Customer>
        load={load}
        getLabel={getLabel}
        value={value}
        selectedItems={[CUSTOMER_1]}
        excludeIds={excludeIds ? [...excludeIds] : undefined}
        onChange={() => undefined}
        labels={{ placeholder: "选择客户", noun: "客户" }}
        createAction={{ label: "新建客户", onClick: () => undefined }}
      />
    </div>
  );
}

function last(): SelectProps {
  const props = seen.props[seen.props.length - 1];
  if (!props) throw new Error("Select not rendered");
  return props;
}

async function openWithResults(): Promise<void> {
  await act(async () => last().onOpenChange?.(true));
  await settle();
}

const STABLE_KEYS = ["options", "optionRender", "labelRender", "popupRender", "notFoundContent", "showSearch", "classNames", "onChange", "onOpenChange", "value"] as const;

describe("EntityPicker — 传给 antd Select 的 props 身份", () => {
  it("与选择器无关的重渲染:选项、渲染函数、回调、配置对象都是同一个", async () => {
    view = await mount(<Parent />);
    await openWithResults();
    const before = last();
    expect(before.options?.map((option) => option.value)).toEqual(["c1", "c2"]);
    await act(async () => bump());
    const after = last();
    expect(after).not.toBe(before);
    for (const key of STABLE_KEYS) expect(after[key], key).toBe(before[key]);
    expect(after.placeholder).toBe("选择客户");
  });

  it("输入真的变了才换:excludeIds 变 → 新选项;value 变 → 新 labelRender", async () => {
    view = await mount(<Parent excludeIds={[]} />);
    await openWithResults();
    const before = last();
    await view.rerender(<Parent excludeIds={["c2"]} />);
    const excluded = last();
    expect(excluded.options).not.toBe(before.options);
    expect(excluded.options?.map((option) => option.value)).toEqual(["c1"]);
    expect(excluded.labelRender).toBe(before.labelRender);
    await view.rerender(<Parent excludeIds={["c2"]} value="c2" />);
    expect(last().labelRender).not.toBe(excluded.labelRender);
  });
});
