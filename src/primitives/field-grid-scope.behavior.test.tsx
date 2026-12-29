// @vitest-environment happy-dom
/**
 * 用户风险:「个人客户」勾选与客户名称之间空一条标签带;明细行里带 Field 的列比裸控件低一截(栅格上下文漏进复合控件);
 * 不放进 FormGrid 的抽屉表单字段挤在一起。钉住:整行无标签字段不留带、同行无标签字段仍留带;Field 控件槽 / RepeatableRows 重置栅格上下文,
 * 控件里再嵌 FormGrid 重新打开;栅格外的字段在 `<form>` 里按栅格行距排;`FormGridScope` 从包入口导出。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "../antd/field-adapter-input";
import { FieldCheckbox } from "../antd/field-adapters-check";
import { FormField } from "../antd/form-field";
import { TestForm, type FormRef } from "../antd/form-field-test-support";
import * as entry from "../index";
import { Field, Input } from "./field";
import { FormGrid, FormGridScope, FormSection } from "./form-grid";
import { RepeatableRows } from "./repeatable-rows";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const rootOf = (id: string) => byTestId(document.body, id).closest("[data-part='field']") as HTMLElement;
/** 字段自己(直接子节点)的空标签带;没有为 null。 */
const ownBand = (root: Element) => Array.from(root.children).find((child) => child.getAttribute("data-part") === "field-label-band") ?? null;
const band = (id: string) => ownBand(rootOf(id));

describe("无标签字段的标签带", () => {
  it("整行(span=full)不留带;与带标签字段同行的(1 / 2 列)仍留带", async () => {
    view = await mount(
      <FormGrid>
        <Field label="客户名称" span="full"><Input data-test-id="name" /></Field>
        <Field span="full"><input type="checkbox" aria-label="个人客户" data-test-id="individual" /></Field>
        <Field label="简称"><Input data-test-id="short" /></Field>
        <Field><input type="checkbox" aria-label="主联系人" data-test-id="primary" /></Field>
      </FormGrid>,
    );
    expect(band("individual")).toBeNull();
    expect(band("primary")).not.toBeNull();
  });

  it("空带类:栅格单列(< 30rem)时隐藏、所在行无标签(data-form-row-unlabeled)时隐藏;否则仍在(与同行兄弟对齐)", async () => {
    view = await mount(
      <FormGrid>
        <Field label="日期"><Input data-test-id="date" /></Field>
        <Field><input type="checkbox" aria-label="含税" data-test-id="tax" /></Field>
        <Field span={2}><input type="checkbox" aria-label="长" data-test-id="long" /></Field>
      </FormGrid>,
    );
    expect(band("tax")?.className.split(" ")).toEqual(["h-6", "@max-[30rem]/workspace:hidden", "[[data-form-row-unlabeled]>&]:hidden"]);
    expect(band("long")?.className.split(" ")).toEqual(["h-6", "@max-[30rem]/workspace:hidden", "[[data-form-row-unlabeled]>&]:hidden"]);
  });

  it("FormField 包勾选、span=full 时同样不留带", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormSection title="基本信息">
          <FormField name="name" label="客户名称" span="full" testId="name"><FieldInput /></FormField>
          <FormField name="is_individual" span="full" testId="individual"><FieldCheckbox label="个人客户" /></FormField>
        </FormSection>
      </TestForm>,
    );
    expect(band("individual")).toBeNull();
  });
});

describe("栅格上下文不漏进复合控件", () => {
  it("Field 控件槽里的 Field 不是栅格格子(无带、无跨度);控件里再嵌 FormGrid 重新打开", async () => {
    view = await mount(
      <FormGrid>
        <Field label="费用" span="full">
          <div>
            <Field><Input data-test-id="inner" aria-label="金额" /></Field>
            <FormGrid>
              <Field span={2}><Input data-test-id="regrid" aria-label="计费" /></Field>
            </FormGrid>
          </div>
        </Field>
      </FormGrid>,
    );
    expect(band("inner")).toBeNull();
    expect(rootOf("inner").hasAttribute("data-form-span")).toBe(false);
    expect(rootOf("regrid").getAttribute("data-form-span")).toBe("2");
    expect(band("regrid")).not.toBeNull();
  });

  it("FormSection > 无标签 FormField > RepeatableRows > Field:行内 Field 不留带(产品 / 数量控件同一条顶边)", async () => {
    const formRef: FormRef = { current: null };
    view = await mount(
      <TestForm formRef={formRef}>
        <FormSection title="产品">
          <FormField name="lines" span="full">
            <LinesControl />
          </FormField>
        </FormSection>
      </TestForm>,
    );
    // 外层无标签整行 FormField 自己也不留带(卡片标题下不再多一条空带)。
    expect(ownBand(rootOf("product-a"))).toBeNull();
    expect(band("qty-a")).toBeNull();
    expect(rootOf("qty-a").hasAttribute("data-form-span")).toBe(false);
  });

  it("RepeatableRows 直接放进 FormSection:根重置上下文,行内 Field 不是格子", async () => {
    view = await mount(
      <FormSection title="产品">
        <LinesControl />
      </FormSection>,
    );
    expect(band("qty-a")).toBeNull();
  });

  it("FormGridScope 从包入口导出,宿主复合控件根上用它切断上下文", async () => {
    expect(entry.FormGridScope).toBe(FormGridScope);
    view = await mount(
      <FormGrid>
        <FormGridScope value={false}>
          <Field><Input data-test-id="host" aria-label="宿主控件" /></Field>
        </FormGridScope>
      </FormGrid>,
    );
    expect(band("host")).toBeNull();
  });
});

describe("栅格外的纵向节奏", () => {
  it("栅格外的字段带「紧跟另一个字段时留栅格行距」的类,栅格里的不带", async () => {
    view = await mount(
      <form>
        <Field label="客户"><Input data-test-id="a" /></Field>
        <Field label="类型"><Input data-test-id="b" /></Field>
        <FormGrid>
          <Field label="备注"><Input data-test-id="c" /></Field>
        </FormGrid>
      </form>,
    );
    const stack = "[form:not(.ant-form-inline)>[data-part=field]+&]:mt-[var(--ui-gap-md,16px)]";
    expect(rootOf("b").className.split(" ")).toContain(stack);
    expect(rootOf("c").className.split(" ")).not.toContain(stack);
  });
});

/** 明细控件:两行,第二列是带提示的 Field(宿主的常见写法)。 */
function LinesControl() {
  const items = [{ id: "a" }, { id: "b" }];
  return (
    <RepeatableRows<{ id: string }>
      items={items}
      getKey={(item) => item.id}
      onChange={() => undefined}
      createItem={() => ({ id: "n" })}
      columns="minmax(0,2fr) minmax(0,1fr)"
      columnLabels={["产品", "数量"]}
      labelMode="first"
      renderRow={(row) => (
        <>
          <Input aria-label="产品" data-test-id={`product-${row.key}`} />
          <Field hint="吨">
            <Input aria-label="数量" data-test-id={`qty-${row.key}`} />
          </Field>
        </>
      )}
    />
  );
}
