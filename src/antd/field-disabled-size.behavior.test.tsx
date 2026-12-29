// @vitest-environment happy-dom
/**
 * 用户风险:FormOverlay 保存中 / 只读时(`Form disabled`),下拉类控件因适配件显式下发 `disabled={false}` 而仍可操作,
 * 保存中还能改值;控件尺寸只认 `ControlSize`(`2xs | sm | md | lg`),antd 的 `small | middle | large` 不再是适配件的取值。
 * 渲染真实 antd 控件(不 mock)。
 */
import { Form } from "antd";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { EntityPicker, type EntityPickerLabels } from "./entity-picker";
import { FieldAutoComplete } from "./field-adapter-autocomplete";
import { FieldDatePicker } from "./field-adapter-date";
import { FieldInput } from "./field-adapter-input";
import { FieldInputNumber } from "./field-adapter-number";
import { FieldSelect } from "./field-adapter-select";
import { FieldTimePicker } from "./field-adapters-more";
import { RegionCascader } from "./region-cascader";
import { TreePicker } from "./tree-picker";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: EntityPickerLabels = { placeholder: "选择客户", loading: "搜索中", empty: "无匹配客户", failed: "加载失败", unknown: "已删除或无权限", recent: "最近使用" };

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const selectOf = (testId: string): HTMLElement => {
  const el = view?.host.querySelector<HTMLElement>(`[data-test-id="${testId}"] .ant-select, .ant-select[data-test-id="${testId}"]`);
  if (!el) throw new Error(`missing select ${testId}`);
  return el;
};

function Picker({ disabled }: { disabled?: boolean }) {
  return <EntityPicker<{ id: string }> testId="ep" disabled={disabled} load={vi.fn(async () => [])} getLabel={(item) => item.id} labels={LABELS} onChange={() => undefined} />;
}

describe("Form disabled 到达下拉类控件", () => {
  it("FieldSelect / EntityPicker / RegionCascader:不写 disabled 时跟随 Form disabled", async () => {
    view = await mount(
      <Form disabled>
        <FieldSelect testId="fs" options={[{ value: "a", label: "甲" }]} />
        <Picker />
        <RegionCascader testId="rc" />
      </Form>,
    );
    expect(selectOf("fs").classList.contains("ant-select-disabled")).toBe(true);
    expect(selectOf("ep").classList.contains("ant-select-disabled")).toBe(true);
    expect(view.host.querySelectorAll('[data-test-id="rc"] .ant-select-disabled').length).toBe(2);
  });

  it("没有 Form disabled 时仍可操作;自己写 disabled 即禁用", async () => {
    view = await mount(
      <div>
        <FieldSelect testId="open" options={[]} />
        <FieldSelect testId="own" options={[]} disabled />
        <Picker />
        <RegionCascader testId="rc" />
      </div>,
    );
    expect(selectOf("open").classList.contains("ant-select-disabled")).toBe(false);
    expect(selectOf("own").classList.contains("ant-select-disabled")).toBe(true);
    expect(selectOf("ep").classList.contains("ant-select-disabled")).toBe(false);
    // 市 / 县在未选上级时本来就禁用;省级不受影响。
    const province = view.host.querySelector('[data-test-id="rc"] .ant-select');
    expect(province?.classList.contains("ant-select-disabled")).toBe(false);
  });

  it("显式 disabled={false}(宿主写的)不再盖掉 Form disabled 之外的状态,只是等于没写", async () => {
    view = await mount(
      <Form disabled>
        <FieldSelect testId="fs" options={[]} disabled={false} />
      </Form>,
    );
    expect(selectOf("fs").classList.contains("ant-select-disabled")).toBe(true);
  });
});

describe("适配件的 size 是 ControlSize", () => {
  it("FieldSelect / FieldInput / FieldInputNumber / FieldDatePicker:sm → small,md → 无后缀,lg → large", async () => {
    view = await mount(
      <div>
        <FieldSelect testId="s-sm" size="sm" options={[]} />
        <FieldSelect testId="s-md" size="md" options={[]} />
        <FieldSelect testId="s-lg" size="lg" options={[]} />
        <FieldInput testId="i-sm" size="sm" />
        <FieldInput testId="i-lg" size="lg" />
        <FieldInputNumber testId="n-sm" size="sm" />
        <FieldDatePicker testId="d-sm" size="sm" />
        <FieldDatePicker testId="d-lg" size="lg" />
      </div>,
    );
    expect(selectOf("s-sm").classList.contains("ant-select-sm")).toBe(true);
    expect(selectOf("s-md").className).not.toMatch(/ant-select-(sm|lg)/);
    expect(selectOf("s-lg").classList.contains("ant-select-lg")).toBe(true);
    expect(view.host.querySelector('input[data-test-id="i-sm"]')?.className).toContain("ant-input-sm");
    expect(view.host.querySelector('input[data-test-id="i-lg"]')?.className).toContain("ant-input-lg");
    expect(view.host.querySelector('[data-test-id="n-sm"]')?.closest(".ant-input-number")?.className).toContain("ant-input-number-sm");
    expect(view.host.querySelector('[data-test-id="d-sm"]')?.closest(".ant-picker")?.className).toContain("ant-picker-small");
    expect(view.host.querySelector('[data-test-id="d-lg"]')?.closest(".ant-picker")?.className).toContain("ant-picker-large");
  });

  it("2xs 半高:FieldSelect 按 small 渲染", async () => {
    view = await mount(<FieldSelect testId="half" size="2xs" options={[]} />);
    expect(selectOf("half").classList.contains("ant-select-sm")).toBe(true);
  });

  it("Field 的 size 对 TimePicker / AutoComplete / TreePicker 同样生效;控件自己的 size 优先", async () => {
    view = await mount(
      <div>
        <Field label="时间" size="sm">
          <div data-test-id="tp">
            <FieldTimePicker />
          </div>
        </Field>
        <Field label="树" size="sm">
          <div data-test-id="tr">
            <TreePicker data={[{ id: "a", label: "甲" }]} getLabel={(node: { id: string; label: string }) => node.label} onChange={() => undefined} />
          </div>
        </Field>
        <Field label="补全" size="sm">
          <div data-test-id="ac">
            <FieldAutoComplete options={[]} />
          </div>
        </Field>
        <Field label="覆盖" size="sm">
          <FieldSelect testId="own" size="lg" options={[]} />
        </Field>
      </div>,
    );
    const host = view.host;
    expect(host.querySelector('[data-test-id="tp"] .ant-picker')?.className).toContain("ant-picker-small");
    expect(host.querySelector('[data-test-id="tr"] .ant-select')?.classList.contains("ant-select-sm")).toBe(true);
    expect(host.querySelector('[data-test-id="ac"] .ant-select')?.classList.contains("ant-select-sm")).toBe(true);
    expect(selectOf("own").classList.contains("ant-select-lg")).toBe(true);
  });
});
