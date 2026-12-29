/**
 * `form-span` 转换用例(0.44.0,等宽列栅格):库 Field / FormField / FormFieldGroup 的 span 档位 xs / sm / md 删除、lg → span={2},
 * FormGridItem 的 xs / sm / md → span={1}(它缺省整行);FormField 包的控件缺省不是 1(多行文本 / 区间 / 分段 / 看不出控件)时写明 span;
 * spanPrefer 删除;withFormFieldDefaultSpan 档位换算;withFormFieldPreferredSpan(X) → X(连同 import);FORM_COLUMN_UNIT 改名;
 * formGridSpanClass / useFormGridCellProps 的字面量档位换算;原 span="md" 的文本输入标待办;未写 span 的 FieldInput 与
 * 没声明跨度的 EntityPicker 包装件列注意;表达式跳过;宿主组件上的旧档位、props 类型、已删除的导出与字符串标待办;第三方组件不碰;幂等。
 */
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { findTransform, transformText } from "./codemod-core.mjs";

const LIB = "@easy-enterprise/ui";

function run(text, file = "sample.tsx") {
  const outcome = transformText({ ts, transform: findTransform("form-span"), file, text });
  return outcome ?? { before: text, after: text, edits: 0, notes: [] };
}

const lines = (...rows) => [...rows, ""].join("\n");
const noteKinds = (notes) => notes.map((note) => [note.line, note.kind]);

const LIBRARY_SPANS = lines(
  `import { Field, FormGrid, FormGridItem } from "${LIB}";`,
  `import { FormField as Item } from "${LIB}/antd/form-field";`,
  `import * as Ui from "${LIB}";`,
  `export const A = () => (`,
  `  <FormGrid>`,
  `    <Field label="数量" span="xs"><input /></Field>`,
  `    <Item name="site" label="收货地点" span="sm" spanPrefer="md"><select /></Item>`,
  `    <Ui.FormFieldGroup label="区域" span="lg" columns={2}><input /></Ui.FormFieldGroup>`,
  `    <Field label="备注" span="full"><textarea /></Field>`,
  `    <FormGridItem span="md"><p /></FormGridItem>`,
  `  </FormGrid>`,
  `);`,
);

describe("form-span:库组件上的档位", () => {
  it("xs / sm / md 删除、lg → span={2}、full 不动;FormGridItem 写明 span={1};spanPrefer 删除(含别名、命名空间、子路径);幂等", () => {
    const { after, edits, notes } = run(LIBRARY_SPANS);
    expect(edits).toBe(5);
    expect(notes).toEqual([]);
    expect(after).toBe(
      LIBRARY_SPANS.replace('<Field label="数量" span="xs">', '<Field label="数量">')
        .replace('label="收货地点" span="sm" spanPrefer="md">', 'label="收货地点">')
        .replace('label="区域" span="lg" columns={2}', 'label="区域" span={2} columns={2}')
        .replace('<FormGridItem span="md">', "<FormGridItem span={1}>"),
    );
    expect(run(after).edits).toBe(0);
    expect(run(after).notes).toEqual([]);
  });
});

const NON_ONE_CONTROLS = lines(
  `import { Field } from "${LIB}";`,
  `import { FieldChoiceList, FieldDatePicker, FieldRangePicker, FieldSegmented, FieldTextArea, FormField } from "${LIB}/antd";`,
  `export const A = () => (`,
  `  <>`,
  `    <FormField name="topic" label="议题" span="md"><FieldTextArea /></FormField>`,
  `    <FormField name="result" label="结论" span="md"><FieldTextArea /></FormField>`,
  `    <FormField name="kind" label="类型" span="sm"><FieldChoiceList options={KINDS} /></FormField>`,
  `    <FormField name="mode" label="方式" span="md"><FieldSegmented options={MODES} /></FormField>`,
  `    <FormField name="range" label="区间" span="xs"><FieldRangePicker /></FormField>`,
  `    <FormField name="at" label="时间" span="sm"><FieldDatePicker showTime /></FormField>`,
  `    <FormField name="day" label="日期" span="sm"><FieldDatePicker /></FormField>`,
  `    <Field label="备注" span="md"><FieldTextArea /></Field>`,
  `  </>`,
  `);`,
);

describe("form-span:FormField 包的控件缺省不是 1", () => {
  it("并排的两个 md 多行文本写 span={2}(不会都变整行),其余写 span={1};md 标待办;缺省 1 的控件与 Field 直接删", () => {
    const { after, notes } = run(NON_ONE_CONTROLS);
    const out = after.split("\n");
    expect(out[4]).toContain('label="议题" span={2}>');
    expect(out[5]).toContain('label="结论" span={2}>');
    expect(out[6]).toContain('label="类型" span={1}>');
    expect(out[7]).toContain('label="方式" span={1}>');
    expect(out[8]).toContain('label="区间" span={1}>');
    expect(out[9]).toContain('label="时间" span={1}>');
    expect(out[10]).toContain('label="日期">');
    expect(out[11]).toContain('<Field label="备注">');
    expect(noteKinds(notes)).toEqual([
      [5, "manual"],
      [6, "manual"],
      [8, "manual"],
    ]);
    expect(notes[0].message).toContain("span={2}");
    expect(run(after).edits).toBe(0);
  });
});

const TEXT_INPUTS = lines(
  `import { Field, Input as UiInput } from "${LIB}";`,
  `import { FieldInput, FieldSelect, FormField } from "${LIB}/antd";`,
  `import { Input } from "antd";`,
  `export const A = ({ secret }: { secret: boolean }) => (`,
  `  <>`,
  `    <FormField name="name" label="客户名称" span="md"><FieldInput /></FormField>`,
  `    <FormField name="pwd" label="口令" span="md"><FieldInput.Password /></FormField>`,
  `    <FormField name="kind" label="类型" span="md"><FieldSelect /></FormField>`,
  `    <Field label="编号" span="md"><Input /></Field>`,
  `    <Field label="简称" span="md"><UiInput /></Field>`,
  `    <FormField name="code" label="编码" span="md">{secret ? <FieldInput.Password /> : <FieldInput />}</FormField>`,
  `    <FormField name="extra" label="附加" span="md">{renderInput()}</FormField>`,
  `  </>`,
  `);`,
);

describe("form-span:原 span=\"md\" 的文本输入标待办", () => {
  it("FieldInput(含静态成员)、antd / 库 Input、条件分支里的输入都标;看不出控件的写明 span={1} 并标;选择不报", () => {
    const { after, notes } = run(TEXT_INPUTS);
    expect(after).not.toContain('span="md"');
    expect(after).toContain('label="附加" span={1}>');
    expect(noteKinds(notes)).toEqual([
      [6, "manual"],
      [7, "manual"],
      [9, "manual"],
      [10, "manual"],
      [11, "manual"],
      [12, "manual"],
    ]);
    expect(notes[0].message).toContain("span={2}");
  });
});

const UNSPANNED = lines(
  `import { Field } from "${LIB}";`,
  `import { EntityPicker, FieldInput, FormField, withFormFieldDefaultSpan } from "${LIB}/antd";`,
  `function CustomerPicker() { return <EntityPicker load={load} />; }`,
  `function DeclaredPicker() { return <EntityPicker load={load} />; }`,
  `export const Wide = withFormFieldDefaultSpan(DeclaredPicker, 2);`,
  `export const Inline = withFormFieldDefaultSpan(function Inline() { return <EntityPicker load={load} />; }, 2);`,
  `export const A = () => (`,
  `  <>`,
  `    <FormField name="name" label="名称"><FieldInput /></FormField>`,
  `    <Field label="编号"><FieldInput /></Field>`,
  `    <FormField name="full" label="地址" span="full"><FieldInput /></FormField>`,
  `  </>`,
  `);`,
);

describe("form-span:注意清单(不改代码)", () => {
  it("每个文件一条:未写 span 的 FieldInput 字段的行号;每个没声明缺省跨度的 EntityPicker 包装件一条", () => {
    const { after, edits, notes } = run(UNSPANNED);
    expect(edits).toBe(0);
    expect(after).toBe(UNSPANNED);
    expect(noteKinds(notes)).toEqual([
      [3, "info"],
      [9, "info"],
    ]);
    expect(notes[0].message).toContain("withFormFieldDefaultSpan(CustomerPicker, 2)");
    expect(notes[1].message).toContain("第 9、10 行");
  });
});

describe("form-span:函数与导入", () => {
  it("withFormFieldDefaultSpan 档位换算;withFormFieldPreferredSpan(X) 拆壳并删掉 import;span 函数的字面量档位换算、偏好参数删除", () => {
    const source = lines(
      `import { withFormFieldDefaultSpan, withFormFieldPreferredSpan } from "${LIB}/antd";`,
      `import { formGridSpanClass, useFormGridCellProps } from "${LIB}";`,
      `export const CustomerPicker = withFormFieldPreferredSpan(withFormFieldDefaultSpan(Picker, "sm"), "md");`,
      `export const WidePicker = withFormFieldDefaultSpan(Picker, "lg");`,
      `const cls = formGridSpanClass("xs");`,
      `export function Cell() { const props = useFormGridCellProps("lg", "full"); return <div {...props} className={cls} />; }`,
    );
    const { after, notes } = run(source);
    expect(notes).toEqual([]);
    expect(after).toBe(
      lines(
        `import { withFormFieldDefaultSpan } from "${LIB}/antd";`,
        `import { formGridSpanClass, useFormGridCellProps } from "${LIB}";`,
        `export const CustomerPicker = withFormFieldDefaultSpan(Picker, 1);`,
        `export const WidePicker = withFormFieldDefaultSpan(Picker, 2);`,
        `const cls = formGridSpanClass(1);`,
        `export function Cell() { const props = useFormGridCellProps(2); return <div {...props} className={cls} />; }`,
      ),
    );
    expect(run(after).edits).toBe(0);
  });

  it("FORM_COLUMN_UNIT → FORM_COLUMN_MIN:导入、引用、对象简写、命名空间;别名导入只改导入名;标注意", () => {
    const source = lines(
      `import { FORM_COLUMN_UNIT } from "${LIB}";`,
      `import { FORM_COLUMN_UNIT as COL } from "${LIB}/primitives";`,
      `import * as Ui from "${LIB}";`,
      `const vars = { "--form-col": FORM_COLUMN_UNIT, FORM_COLUMN_UNIT, other: COL, ns: Ui.FORM_COLUMN_UNIT };`,
    );
    const { after, notes } = run(source);
    expect(after).toBe(
      lines(
        `import { FORM_COLUMN_MIN } from "${LIB}";`,
        `import { FORM_COLUMN_MIN as COL } from "${LIB}/primitives";`,
        `import * as Ui from "${LIB}";`,
        `const vars = { "--form-col": FORM_COLUMN_MIN, FORM_COLUMN_UNIT: FORM_COLUMN_MIN, other: COL, ns: Ui.FORM_COLUMN_MIN };`,
      ),
    );
    expect(noteKinds(notes)).toEqual([
      [1, "info"],
      [2, "info"],
    ]);
  });
});

describe("form-span:跳过", () => {
  it("表达式跳过;已是新写法不报;按 props 算的 withFormFieldDefaultSpan 标待办", () => {
    const source = lines(
      `import { Field } from "${LIB}";`,
      `import { withFormFieldDefaultSpan } from "${LIB}/antd";`,
      `export const A = ({ wide }: { wide: boolean }) => (`,
      `  <>`,
      `    <Field label="名称" span={wide ? "md" : "xs"}><input /></Field>`,
      `    <Field label="备注" span="full"><input /></Field>`,
      `    <Field label="客户" span={2}><input /></Field>`,
      `  </>`,
      `);`,
      `export const B = withFormFieldDefaultSpan(Picker, (props: { wide?: boolean }) => (props.wide ? "md" : "sm"));`,
    );
    const { after, edits, notes } = run(source);
    expect(edits).toBe(0);
    expect(after).toBe(source);
    expect(noteKinds(notes)).toEqual([
      [5, "skip"],
      [10, "manual"],
    ]);
  });
});

const TODOS = lines(
  `import { FORM_GRID_SPAN_TRACKS } from "${LIB}";`,
  `import { captionedBooleanSpan } from "${LIB}/antd/field-adapters-choice";`,
  `import { DocCustomerPicker } from "./doc-customer-picker";`,
  `interface Props { span?: "sm" | "md" | "full"; label: string }`,
  `export const A = () => (`,
  `  <>`,
  `    <DocCustomerPicker span="lg" />`,
  `    <div data-align-ignore="form-row-waste" data-x={FORM_GRID_SPAN_TRACKS.md + captionedBooleanSpan({})} />`,
  `    <div data-form-span-pref="md" />`,
  `  </>`,
  `);`,
  `expect(cell.className).toContain("@min-[30rem]/workspace:[[data-form-grid-body]>&]:col-span-2");`,
  `expect(cell.className).toContain("@min-[32rem]/workspace:[[data-form-grid-body]>&]:col-span-4");`,
);

describe("form-span:待办", () => {
  it("宿主组件上的旧档位、props 类型、已删除的导出(含 captionedBooleanSpan)、字符串里的旧属性 / 巡检名 / 写死的跨度类 / 32rem 档标待办", () => {
    const { after, edits, notes } = run(TODOS);
    expect(edits).toBe(0);
    expect(after).toBe(TODOS);
    expect(noteKinds(notes)).toEqual([
      [1, "manual"],
      [2, "manual"],
      [4, "manual"],
      [7, "manual"],
      [8, "manual"],
      [9, "manual"],
      [12, "manual"],
      [13, "manual"],
      [13, "manual"],
    ]);
    expect(notes.find((note) => note.line === 7)?.message).toContain("span={2}");
  });
});

describe("form-span:不碰的写法", () => {
  it("第三方组件(antd Col / Descriptions.Item)、DOM 元素与 DescriptionList 条目对象不碰", () => {
    const source = lines(
      `import { Col, Descriptions } from "antd";`,
      `import { DescriptionList } from "${LIB}";`,
      `const items = [{ key: "address", label: "地址", value: "示例路 1 号", span: "md" }];`,
      `export const A = () => (`,
      `  <>`,
      `    <Col span={2} />`,
      `    <Descriptions.Item span={2} />`,
      `    <td colSpan={2} />`,
      `    <DescriptionList items={items} />`,
      `  </>`,
      `);`,
    );
    const outcome = run(source);
    expect(outcome.edits).toBe(0);
    expect(outcome.notes).toEqual([]);
  });
});
