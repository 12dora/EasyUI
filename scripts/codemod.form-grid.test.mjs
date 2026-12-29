/**
 * `form-grid` 转换用例(0.34.0):库 FormGrid / FormLayout 的 columns / pack 删除(columns 标「注意」);
 * withFormGridItem(X, span) 拆壳成 X 并标待办,只剩这一处用途的 import 一并删(唯一的导入名连整条 import 删);已删除的栅格导出标待办;
 * 宿主自己的同名组件不碰;幂等。
 */
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { findTransform, transformText } from "./codemod-core.mjs";

const LIB = "@easy-enterprise/ui";

function run(text, file = "sample.tsx") {
  const outcome = transformText({ ts, transform: findTransform("form-grid"), file, text });
  return outcome ?? { before: text, after: text, edits: 0, notes: [] };
}

describe("form-grid", () => {
  it("删掉库 FormGrid / FormLayout 的 columns / pack(含别名、命名空间、表达式),columns 标注意;幂等", () => {
    const source = [
      `import { FormGrid, FormLayout as Layout } from "${LIB}";`,
      `import * as Ui from "${LIB}/primitives";`,
      `export const A = ({ wide }: { wide: boolean }) => (`,
      `  <>`,
      `    <FormGrid columns={2} pack="source" gap="sm"><span /></FormGrid>`,
      `    <Layout columns={wide ? 2 : 1} labelPlacement="start"><span /></Layout>`,
      `    <Ui.FormGrid`,
      `      columns={4}`,
      `      testId="g"`,
      `    />`,
      `  </>`,
      `);`,
      ``,
    ].join("\n");
    const { after, notes } = run(source);
    expect(after).toContain(`<FormGrid gap="sm"><span /></FormGrid>`);
    expect(after).toContain(`<Layout labelPlacement="start"><span /></Layout>`);
    expect(after).toContain(`<Ui.FormGrid\n      testId="g"\n    />`);
    expect(after).not.toMatch(/columns=|pack=/);
    expect(notes.map((note) => [note.line, note.kind])).toEqual([[5, "info"], [6, "info"], [8, "info"]]);
    // 再跑一遍不再改动;剩下的只有「原来单列」的注意(columns 删掉以后它看起来就是原来缺省单列的写法)。
    expect(run(after).edits).toBe(0);
    expect(run(after).notes.map((note) => [note.line, note.kind])).toEqual([[6, "info"]]);
  });

  it("每个库 <FormLayout>(没写 columns)/ <FormSection> 标「原来单列」注意,建议检查宽度 / 写 span=\"full\";不改代码", () => {
    const source = [
      `import { FormLayout, FormSection } from "${LIB}";`,
      `import * as Ui from "${LIB}/primitives";`,
      `export const A = () => (`,
      `  <FormLayout labelPlacement="start">`,
      `    <FormSection title="基本信息"><span /></FormSection>`,
      `    <Ui.FormSection title="高级" />`,
      `  </FormLayout>`,
      `);`,
      ``,
    ].join("\n");
    const { after, edits, notes } = run(source);
    expect(edits).toBe(0);
    expect(after).toBe(source);
    expect(notes.map((note) => [note.line, note.kind])).toEqual([[4, "info"], [5, "info"], [6, "info"]]);
    expect(notes[0]?.message).toContain("<FormLayout> 原来缺省单列");
    expect(notes[1]?.message).toContain("<FormSection> 原来缺省单列");
    for (const note of notes) expect(note.message).toContain(`span="full"`);
  });

  it("写了 columns 的 FormLayout 只标 columns 那一条;宿主自己的 FormSection 不标", () => {
    const source = [
      `import { FormLayout } from "${LIB}";`,
      `import { FormSection } from "./mine";`,
      `export const A = () => <FormLayout columns={2}><FormSection /></FormLayout>;`,
      ``,
    ].join("\n");
    const { notes } = run(source);
    expect(notes).toEqual([expect.objectContaining({ line: 3, kind: "info", message: expect.stringContaining("columns 已删除") })]);
  });

  it("宿主自己的 FormGrid、第三方组件的 columns 不碰", () => {
    const source = [
      `import { FormGrid } from "./my-grid";`,
      `import { Descriptions } from "antd";`,
      `export const A = () => <><FormGrid columns={2} /><Descriptions column={2} /></>;`,
      ``,
    ].join("\n");
    const { after, edits, notes } = run(source);
    expect(edits).toBe(0);
    expect(after).toBe(source);
    expect(notes).toEqual([]);
  });
});

describe("form-grid 待办", () => {
  it("withFormGridItem(X, span) → X,只剩这一处用途时删 import,并标待办(带原缺省占宽)", () => {
    const source = [
      `import { FormField, withFormGridItem } from "${LIB}";`,
      `const DatePick = withFormGridItem(function DatePick() {`,
      `  return <FormField name="d" label="日期" />;`,
      `}, "xs");`,
      `export { DatePick, FormField };`,
      ``,
    ].join("\n");
    const { after, notes } = run(source);
    expect(after).toBe(
      [
        `import { FormField } from "${LIB}";`,
        `const DatePick = function DatePick() {`,
        `  return <FormField name="d" label="日期" />;`,
        `};`,
        `export { DatePick, FormField };`,
        ``,
      ].join("\n"),
    );
    expect(notes).toEqual([expect.objectContaining({ line: 2, kind: "manual", message: expect.stringContaining("原缺省占宽 xs") })]);
  });

  it("唯一的导入名:整条 import 一并删(含子路径),不留空 import;幂等", () => {
    const source = [
      `import { Other } from "./other";`,
      `import { withFormGridItem } from "${LIB}/primitives/form-grid";`,
      `export const Wrapped = withFormGridItem(Plain, "sm");`,
      ``,
    ].join("\n");
    const { after, notes } = run(source);
    expect(after).toBe([`import { Other } from "./other";`, `export const Wrapped = Plain;`, ``].join("\n"));
    expect(notes).toEqual([expect.objectContaining({ line: 3, kind: "manual", message: expect.stringContaining("原缺省占宽 sm") })]);
    expect(run(after).edits).toBe(0);
  });

  it("唯一的具名导入但有默认导入:只删 { … } 部分;文件首行的 import 删后不留空行", () => {
    const withDefault = run([`import Ui, { withFormGridItem as Item } from "${LIB}";`, `export const A = Item(Plain);`, `export { Ui };`, ``].join("\n"));
    expect(withDefault.after).toBe([`import Ui from "${LIB}";`, `export const A = Plain;`, `export { Ui };`, ``].join("\n"));
    const first = run([`import { withFormGridItem } from "${LIB}";`, `export const A = withFormGridItem(Plain);`, ``].join("\n"));
    expect(first.after).toBe(`export const A = Plain;\n`);
  });
});

describe("form-grid 待办(保留 import、展开参数、已删除导出)", () => {
  it("还有别的引用(不只是被拆掉的调用)时保留 import 并标待办", () => {
    const source = [`import { withFormGridItem } from "${LIB}";`, `export const A = withFormGridItem(Plain);`, `export { withFormGridItem };`, ``].join("\n");
    const { after, notes } = run(source);
    expect(after).toContain(`import { withFormGridItem } from "${LIB}";`);
    expect(notes.some((note) => note.line === 1 && note.kind === "manual")).toBe(true);
  });

  it("丢掉缺省占宽的待办指向 withFormFieldDefaultSpan", () => {
    const { notes } = run([`import { withFormGridItem } from "${LIB}";`, `export const A = withFormGridItem(Plain, "xs");`, ``].join("\n"));
    const message = notes[0]?.message ?? "";
    expect(message).toContain("withFormFieldDefaultSpan(Plain, 1)");
    expect(message).toContain("原缺省占宽 xs");
    expect(message).toContain("@easy-enterprise/ui/antd");
  });

  it("展开参数的 withFormGridItem(...args) 不拆壳,标待办;import 保留", () => {
    const source = [`import { withFormGridItem } from "${LIB}";`, `const args = [Plain, "xs"] as const;`, `export const A = withFormGridItem(...args);`, ``].join("\n");
    const { after, edits, notes } = run(source);
    expect(edits).toBe(0);
    expect(after).toBe(source);
    expect(notes.map((note) => [note.line, note.kind])).toEqual([[1, "manual"], [3, "manual"]]);
    expect(notes[1]?.message).toContain("展开参数");
  });

  it("两个参数的 formGridSpanClass(span, columns) 标待办;一个参数的不标;宿主同名函数不碰", () => {
    const source = [
      `import { formGridSpanClass } from "${LIB}";`,
      `import * as Ui from "${LIB}";`,
      `export const a = formGridSpanClass("sm", 2);`,
      `export const b = Ui.formGridSpanClass("md", columns);`,
      `export const c = formGridSpanClass("xs");`,
      ``,
    ].join("\n");
    const { edits, notes } = run(source);
    expect(edits).toBe(0);
    expect(notes.map((note) => [note.line, note.kind])).toEqual([[3, "manual"], [4, "manual"]]);
    expect(notes[0]?.message).toContain("formGridSpanClass 只收一个参数");
    const host = run([`import { formGridSpanClass } from "./mine";`, `export const a = formGridSpanClass("sm", 2);`, ``].join("\n"));
    expect(host.notes).toEqual([]);
  });

  it("已删除的导出逐个标待办", () => {
    const source = [
      `import { FORM_GRID_GAP_CLASS, type FormGridColumns, useFormColumns } from "${LIB}/primitives/form-grid";`,
      ``,
    ].join("\n");
    const { notes } = run(source);
    const manual = notes.filter((note) => note.kind === "manual").map((note) => [note.line, note.message.split(" ")[0]]);
    expect(manual).toEqual([
      [1, "FORM_GRID_GAP_CLASS"],
      [1, "类型"],
      [1, "useFormColumns"],
    ]);
  });
});
