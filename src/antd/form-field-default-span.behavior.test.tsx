// @vitest-environment happy-dom
/**
 * 用户风险:短字段被拉长、文本域只占一格、「客户 / 地点 / 公司」在 2xl 侧滑里拆成两行;或者宿主显式写了 `span`
 * 却被适配件的缺省盖掉。缺省跨度(1 / 2 / full)由适配件按控件类型声明,`FormField` 取它,`span` 显式给了以 `span` 为准。
 * 真实 antd Form,不 mock。
 */
import { memo, type ComponentType, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { FormGrid, type FormGridSpan } from "../primitives/form-grid";
import { EntityPicker } from "./entity-picker";
import { FieldDatePicker, FieldRangePicker } from "./field-adapter-date";
import { FieldInput, FieldTextArea } from "./field-adapter-input";
import { FieldInputNumber } from "./field-adapter-number";
import { FieldSelect } from "./field-adapter-select";
import { FieldCheckbox, FieldCheckboxGroup } from "./field-adapters-check";
import { FieldChoiceList, FieldSegmented, FieldSwitch } from "./field-adapters-choice";
import { FieldColorPicker, FieldSlider, FieldTagInput, FieldTimePicker } from "./field-adapters-more";
import { FieldAutoComplete } from "./field-adapter-autocomplete";
import { TreePicker } from "./tree-picker";
import { FieldFilePicker } from "./field-adapter-file";
import { FieldTransfer } from "./field-adapter-transfer";
import { RegionCascader } from "./region-cascader";
import { FormField } from "./form-field";
import { TestForm, type FormRef } from "./form-field-test-support";
import * as traits from "./form-field-traits";

const { formFieldDefaultMinSpanOf, formFieldDefaultSpanOf, withFormFieldDefaultSpan } = traits;

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const SHORT = [
  { value: "a", label: "进口" },
  { value: "b", label: "出口" },
  { value: "c", label: "内销" },
];
const LONG_LABELS = [
  { value: "a", label: "华东区域重点客户季度经营" },
  { value: "b", label: "出口" },
];

const SPANS: ReadonlyArray<readonly [string, ReactElement, FormGridSpan | undefined]> = [
  ["文本框", <FieldInput key="i" />, 1],
  ["带单位后缀的文本框(元/千克、吨、%)", <FieldInput key="is" suffix="元/千克" />, 1],
  ["多行文本", <FieldTextArea key="t" />, "full"],
  ["数字", <FieldInputNumber key="n" />, 1],
  ["带单位的数字", <FieldInputNumber key="nu" unit="毫秒" />, 1],
  ["金额预设", <FieldInputNumber key="nm" kind="money" />, 1],
  // 选择一律 1,不看选项:异步选项加载前后不跳档;选项文字长的由宿主写 span={2}。
  ["选择:没有 options", <FieldSelect key="s0" />, 1],
  ["选择:选项文字长(仍 1)", <FieldSelect key="s2" options={LONG_LABELS} />, 1],
  ["多选", <FieldSelect key="s4" mode="multiple" options={SHORT} />, 1],
  // 分段切换按选项文字估算(静态选项,不跳档),对着列宽:1 列(紧凑 192px)放得下取 1,否则 2 列(392px),再宽整行;离上限不到 10% 取更宽一档。
  ["分段切换:两个单字", <FieldSegmented key="sg" aria-label="方向" options={[{ value: "a", label: "甲" }, { value: "b", label: "乙" }]} />, 1],
  ["分段切换:三个两字(≈ 162px)", <FieldSegmented key="sg2" aria-label="方向" options={[{ value: "a", label: "进口" }, { value: "b", label: "出口" }, { value: "c", label: "内销" }]} />, 1],
  ["分段切换:四个两字(≈ 214px)", <FieldSegmented key="sg2b" aria-label="方向" options={["进口", "出口", "内销", "转口"].map((label) => ({ value: label, label }))} />, 2],
  ["分段切换:三个五字(审批类型 ≈ 288px)", <FieldSegmented key="sg3" aria-label="类型" options={["类型一示例", "类型二示例", "类型三示例"].map((label) => ({ value: label, label }))} />, 2],
  ["分段切换:带计数的选项(≈ 348px)", <FieldSegmented key="sg4" aria-label="状态" options={[{ value: "a", label: "全部待处理", count: 128 }, { value: "b", label: "已完成", count: 12 }, { value: "c", label: "已取消" }, { value: "d", label: "已驳回" }]} />, 2],
  // 尺寸档 lg(16px 字、16px 内边距):四个两字 ≈ 262px > 1 列。
  ["分段切换:lg 四个两字", <FieldSegmented key="sg6" size="lg" aria-label="方式" options={["海运", "空运", "铁路", "快递"].map((label) => ({ value: label, label }))} />, 2],
  ["分段切换:sm 三个两字", <FieldSegmented key="sg8" size="sm" aria-label="方向" options={[{ value: "a", label: "进口" }, { value: "b", label: "出口" }, { value: "c", label: "内销" }]} />, 1],
  ["分段切换:六个四字(整行)", <FieldSegmented key="sg5" aria-label="阶段" options={["初次接触", "需求确认", "方案报价", "商务谈判", "合同签订", "回款完成"].map((label) => ({ value: label, label }))} />, "full"],
  ["实体选择", <EntityPicker key="ep" load={async () => []} onChange={() => undefined} />, 1],
  ["单选行组", <FieldChoiceList key="cl" options={[{ value: "a", title: "甲" }]} />, "full"],
  ["标签输入", <FieldTagInput key="tg" />, 2],
  ["日期", <FieldDatePicker key="d" />, 1],
  ["日期时间", <FieldDatePicker key="dt" showTime />, 2],
  ["日期区间", <FieldRangePicker key="r" />, 2],
  ["日期区间(FieldDatePicker.RangePicker)", <FieldDatePicker.RangePicker key="r2" />, 2],
  ["时间", <FieldTimePicker key="tp" />, 1],
  ["自动补全", <FieldAutoComplete key="ac" />, 1],
  ["树选择", <TreePicker key="tr1" data={[]} getLabel={() => ""} onChange={() => undefined} />, 1],
  ["滑块", <FieldSlider key="sl" />, 1],
  ["颜色", <FieldColorPicker key="c" />, 1],
  ["开关(标签在 FormField 上)", <FieldSwitch key="sw" />, 1],
  ["开关自带文字", <FieldSwitch key="sw2" label="过夜" />, 1],
  ["勾选(标签在 FormField 上)", <FieldCheckbox key="cb" />, 1],
  ["勾选自带文字", <FieldCheckbox key="cb2" label="无合同发货" />, 1],
  ["勾选组", <FieldCheckboxGroup key="cg" options={[{ value: "a", label: "甲" }]} />, "full"],
  ["文件选择", <FieldFilePicker key="f" />, "full"],
  ["穿梭框", <FieldTransfer key="tr" options={[]} />, "full"],
  ["省市区", <RegionCascader key="rc" />, 2],
];

describe("适配件声明的缺省跨度", () => {
  it.each(SPANS)("%s", (_name, element, expected) => {
    expect(formFieldDefaultSpanOf(element)).toBe(expected);
  });

  it("没有偏好档 / 第二种声明方式:withFormFieldDefaultSpan 是宿主声明缺省跨度的唯一办法", () => {
    expect(Object.keys(traits).sort()).toEqual(["formFieldDefaultMinSpanOf", "formFieldDefaultSpanOf", "formFieldValuePropOf", "withFormFieldDefaultSpan", "withFormFieldValueProp"]);
  });

  it("宿主包装件不继承 EntityPicker 的缺省(没标记 → 1,由 Field 兜底);声明 2 后取 2", () => {
    function CustomerPicker() {
      return null;
    }
    expect(formFieldDefaultSpanOf(<CustomerPicker />)).toBeUndefined();
    const Declared = withFormFieldDefaultSpan(function DeclaredCustomerPicker() {
      return null;
    }, 2);
    expect(formFieldDefaultSpanOf(<Declared />)).toBe(2);
    expect(formFieldDefaultMinSpanOf(<Declared />)).toBeUndefined();
  });

  it("弹性下限挂在同一个标记上;库内控件都不带", () => {
    const Flexible = withFormFieldDefaultSpan(function FlexibleCustomerPicker() {
      return null;
    }, 2, { minSpan: 1 });
    expect(formFieldDefaultSpanOf(<Flexible />)).toBe(2);
    expect(formFieldDefaultMinSpanOf(<Flexible />)).toBe(1);
    const Memo = memo(Flexible);
    expect(formFieldDefaultMinSpanOf(<Memo />)).toBe(1);
    for (const [name, element] of SPANS) expect(formFieldDefaultMinSpanOf(element), name).toBeUndefined();
  });

  it("memo / 宿主自己挂标记的控件同样生效", () => {
    const Memoized = memo(FieldTagInput as unknown as ComponentType<object>);
    expect(formFieldDefaultSpanOf(<Memoized />)).toBe(2);
    const Host = withFormFieldDefaultSpan(function Host() {
      return null;
    }, "full");
    expect(formFieldDefaultSpanOf(<Host />)).toBe("full");
    const ByProps = withFormFieldDefaultSpan(function ByProps(_props: { wide?: boolean }) {
      return null;
    }, (props: { wide?: boolean }): FormGridSpan => (props.wide ? 2 : 1));
    expect(formFieldDefaultSpanOf(<ByProps wide />)).toBe(2);
    expect(formFieldDefaultSpanOf(<ByProps />)).toBe(1);
    // 旧档位(JS 宿主 / as any)不认:静态与函数写法都按没声明处理
    const Stale = withFormFieldDefaultSpan(function Stale() {
      return null;
    }, "md" as unknown as FormGridSpan);
    expect(formFieldDefaultSpanOf(<Stale />)).toBeUndefined();
    const StaleFn = withFormFieldDefaultSpan(function StaleFn() {
      return null;
    }, (() => "md") as unknown as () => FormGridSpan);
    expect(formFieldDefaultSpanOf(<StaleFn />)).toBeUndefined();
  });
});

async function mountGrid(children: ReactElement): Promise<HTMLElement> {
  const formRef: FormRef = { current: null };
  view = await mount(
    <TestForm formRef={formRef}>
      <FormGrid>{children}</FormGrid>
    </TestForm>,
  );
  return view.host;
}

describe("FormField 取适配件的缺省跨度", () => {
  it("没写 span:与同一栅格里显式写同样 span 的 Field 跨同样的列;写了 span 以 span 为准", async () => {
    const host = await mountGrid(
      <>
        <FormField name="n" label="数量" testId="number"><FieldInputNumber /></FormField>
        <FormField name="n2" label="数量" span="full" testId="number-full"><FieldInputNumber /></FormField>
        <Field label="数量" testId="ref-1"><input /></Field>
        <Field label="数量" span="full" testId="ref-full"><input /></Field>
      </>,
    );
    // 根节点类名 = 版式类 + 跨度类;同跨度的字段整串相同。
    expect(byTestId(host, "number").className).toBe(byTestId(host, "ref-1").className);
    expect(byTestId(host, "number-full").className).toBe(byTestId(host, "ref-full").className);
    expect(byTestId(host, "number").className).not.toBe(byTestId(host, "number-full").className);
  });

  it("格子带声明的跨度(data-form-span),没有偏好档;宿主写了 span 以 span 为准", async () => {
    const host = await mountGrid(
      <>
        <FormField name="s" label="状态" testId="select"><FieldSelect options={SHORT} /></FormField>
        <FormField name="s2" label="状态" span={2} testId="explicit"><FieldSelect options={SHORT} /></FormField>
        <FormField name="r" label="区间" testId="range"><FieldRangePicker /></FormField>
        <FormField name="r2" label="区间" span={1} testId="range-1"><FieldRangePicker /></FormField>
      </>,
    );
    const attrs = (id: string) => [byTestId(host, id).getAttribute("data-form-span"), byTestId(host, id).getAttribute("data-form-span-pref")];
    expect(attrs("select")).toEqual(["1", null]);
    expect(attrs("explicit")).toEqual(["2", null]);
    expect(attrs("range")).toEqual(["2", null]);
    expect(attrs("range-1")).toEqual(["1", null]);
  });

  it("弹性下限:取控件标记;显式 span 作废标记的下限(除非也写 minSpan);显式 minSpan 优先", async () => {
    const CustomerPicker = withFormFieldDefaultSpan(function CustomerPicker(props: { value?: string; id?: string }) {
      return <input id={props.id} readOnly value={props.value ?? ""} />;
    }, 2, { minSpan: 1 });
    const host = await mountGrid(
      <>
        <FormField name="c1" label="客户" testId="trait"><CustomerPicker /></FormField>
        <FormField name="c2" label="客户" span={2} testId="explicit-span"><CustomerPicker /></FormField>
        <FormField name="c3" label="客户" span={2} minSpan={1} testId="explicit-both"><CustomerPicker /></FormField>
        <FormField name="c4" label="客户" span={1} testId="explicit-1"><CustomerPicker /></FormField>
        <FormField name="r" label="区间" minSpan={1} testId="range"><FieldRangePicker /></FormField>
      </>,
    );
    const attrs = (id: string) => [byTestId(host, id).getAttribute("data-form-span"), byTestId(host, id).getAttribute("data-form-span-min")];
    expect(attrs("trait")).toEqual(["2", "1"]);
    expect(attrs("explicit-span")).toEqual(["2", null]);
    expect(attrs("explicit-both")).toEqual(["2", "1"]);
    expect(attrs("explicit-1")).toEqual(["1", null]);
    // 显式 minSpan 盖得过没有下限的适配件缺省(区间 2 列;UI-RULES 不建议,但机制上显式优先)。
    expect(attrs("range")).toEqual(["2", "1"]);
  });

  it("多选的选择缺省把放不下的标签收成「+N」(控件保持一行高);宿主给了 maxTagCount 以宿主为准", async () => {
    const values = ["a", "b", "c"];
    const host = await mountGrid(
      <>
        <FormField name="m" label="区域" initialValue={values} testId="multi"><FieldSelect mode="multiple" options={SHORT} /></FormField>
        <FormField name="m2" label="区域" initialValue={values} testId="fixed"><FieldSelect mode="multiple" maxTagCount={10} options={SHORT} /></FormField>
      </>,
    );
    // responsive 按宽度收标签(happy-dom 不做布局、宽度为 0,所以全部收成「+N」);给了数量就按数量显示。
    expect(byTestId(host, "multi").textContent).toMatch(/\+\s*\d/);
    expect(byTestId(host, "fixed").textContent).toContain("进口");
    expect(byTestId(host, "fixed").textContent).not.toMatch(/\+\s*\d/);
  });

  it("标签在左:适配件的缺省同样提到整行(字段宽含标签列,设置行)", async () => {
    const host = await mountGrid(
      <>
        <FormField name="a" label="间隔" labelPlacement="start" testId="start"><FieldInputNumber /></FormField>
        <Field label="间隔" span="full" labelPlacement="start" testId="ref-full"><input /></Field>
      </>,
    );
    expect(byTestId(host, "start").className).toBe(byTestId(host, "ref-full").className);
  });
});
