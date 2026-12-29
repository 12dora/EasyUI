/**
 * `field-0.34` 转换用例(0.34.0):库 Field / FormField / FormFieldGroup 删除 controlHeight / labelBand;
 * 宿主组件上的同名 prop、FieldLabelBand、标签里的单位标待办;第三方组件不碰;幂等。
 */
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { transformText } from "./codemod-core.mjs";
import { fieldRemovedPropsTransform } from "./codemod-field.mjs";

const LIB = "@easy-enterprise/ui";

function run(text, file = "sample.tsx") {
  const outcome = transformText({ ts, transform: fieldRemovedPropsTransform, file, text });
  return outcome ?? { before: text, after: text, edits: 0, notes: [] };
}

describe("field-0.34", () => {
  it("库组件上的 controlHeight / labelBand 删除(含别名与命名空间)", () => {
    const source = [
      `import { Field } from "${LIB}";`,
      `import { FormField as Item } from "${LIB}/antd/form-field";`,
      `import * as Ui from "${LIB}";`,
      `export const A = () => (`,
      `  <>`,
      `    <Field label="启用" controlHeight="inline"><input type="checkbox" /></Field>`,
      `    <Item name="x" labelBand="auto" label="名称"><input /></Item>`,
      `    <Ui.FormFieldGroup label="区域" controlHeight="control"><input /></Ui.FormFieldGroup>`,
      `  </>`,
      `);`,
      ``,
    ].join("\n");
    const { after, edits, notes } = run(source);
    expect(edits).toBe(3);
    expect(notes).toEqual([]);
    expect(after).toContain('<Field label="启用"><input');
    expect(after).toContain('<Item name="x" label="名称">');
    expect(after).toContain('<Ui.FormFieldGroup label="区域"><input');
    expect(run(after).edits).toBe(0);
  });

  it("宿主组件、FieldLabelBand、标签里的单位标待办,第三方组件不碰", () => {
    const source = [
      `import { Field, type FieldLabelBand } from "${LIB}";`,
      `import { Form } from "antd";`,
      `import { MyField } from "./my-field";`,
      `export const A = () => (`,
      `  <>`,
      `    <MyField controlHeight="inline" />`,
      `    <Form.Item labelBand="x" />`,
      `    <Field label="间隔（毫秒）"><input /></Field>`,
      `  </>`,
      `);`,
      ``,
    ].join("\n");
    const { after, edits, notes } = run(source);
    expect(edits).toBe(0);
    expect(after).toBe(source);
    expect(notes.map((note) => note.kind)).toEqual(["manual", "manual", "manual"]);
    expect(notes.map((note) => note.line)).toEqual([1, 6, 8]);
  });
});
