/**
 * `test-id-props` 转换与 `suggest-test-id-props` 检测器用例:库组件(含别名 / 命名空间 / 子路径)上的
 * data-test-id / dataTestId 改 testId;小写 DOM 元素、宿主自己的组件、已有 testId 的元素不动;幂等。
 */
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { findTransform, transformText } from "./codemod-core.mjs";
import { REMOVED_ALIAS } from "./codemod-test-id-props.mjs";
import { ROOT, memoryFs, withChanges } from "./__fixtures__/doctor-host.mjs";
import { scopedFs } from "./doctor-core.mjs";
import { runSuggest } from "./doctor-suggest.mjs";

const LIB = "@easy-enterprise/ui";

function run(text) {
  const outcome = transformText({ ts, transform: findTransform("test-id-props"), file: "sample.tsx", text });
  return outcome ?? { before: text, after: text, edits: 0, notes: [] };
}

describe("test-id-props", () => {
  it("0.12 移除旧属性的组件改 testId,值与其余属性原样保留(含别名、命名空间、子路径)", () => {
    const source = [
      `import { Form, SegmentedToggle as Toggle } from "${LIB}";`,
      `import { UserAvatar } from "${LIB}/primitives/avatar";`,
      `import * as Ui from "${LIB}";`,
      `export const A = () => (`,
      `  <Form data-test-id="login" onSubmit={go}>`,
      `    <Toggle dataTestId={\`range-\${id}\`} value={v} />`,
      `    <UserAvatar data-test-id />`,
      `    <Ui.EmptyState data-test-id="empty" />`,
      `  </Form>`,
      `);`,
      ``,
    ].join("\n");
    const { after, edits } = run(source);
    expect(edits).toBe(4);
    expect(after).toBe(source.replace('data-test-id="login"', 'testId="login"').replace("dataTestId=", "testId=").replace("<UserAvatar data-test-id />", "<UserAvatar testId />").replace('data-test-id="empty"', 'testId="empty"'));
  });

  it("名单里的组件逐个改写(含 Button / GuardedButton),且只认各自被移除的那个属性名", () => {
    expect(Object.keys(REMOVED_ALIAS)).toEqual(expect.arrayContaining(["Button", "GuardedButton"]));
    for (const [name, prop] of Object.entries(REMOVED_ALIAS)) {
      const other = prop === "data-test-id" ? "dataTestId" : "data-test-id";
      const source = `import { ${name} } from "${LIB}";\nexport const A = () => <${name} ${prop}="a" />;\nexport const B = () => <${name} ${other}="b" />;\n`;
      expect(run(source).after, name).toBe(source.replace(`${prop}=`, "testId="));
    }
  });

  it("透传到 DOM 的库组件(Switch / Checkbox / PopoverSurface / Link)不动", () => {
    const source = [
      `import { Switch, Checkbox, PopoverSurface, Link } from "${LIB}";`,
      `export const A = () => (`,
      `  <>`,
      `    <Switch data-test-id="s" /><Checkbox data-test-id="c" />`,
      `    <PopoverSurface data-test-id="p" /><Link data-test-id="l" />`,
      `  </>`,
      `);`,
      ``,
    ].join("\n");
    const outcome = run(source);
    expect(outcome.edits).toBe(0);
    expect(outcome.after).toBe(source);
  });

  it("嵌套在名单组件属性里的透传组件(Switch)也不动;宿主自己的组件、小写 DOM 元素、同名本地组件不动", () => {
    const source = [
      `import { Switch } from "${LIB}";`,
      `import { Form } from "./form";`,
      `import { DesktopPage } from "./common";`,
      `function Local() { return null; }`,
      `export const A = () => (`,
      `  <div data-test-id="box">`,
      `    <DesktopPage actions={<Switch data-test-id="add" />} data-test-id="p" />`,
      `    <Form data-test-id="f" />`,
      `    <Local data-test-id="l" />`,
      `  </div>`,
      `);`,
      ``,
    ].join("\n");
    const outcome = run(source);
    expect(outcome.edits).toBe(0);
    expect(outcome.after).toBe(source);
    expect(outcome.notes).toEqual([]);
  });

  it("同一元素已有 testId,或旧属性重复:不动并说明", () => {
    const source = `import { Form } from "${LIB}";\nexport const A = () => <Form testId="a" data-test-id="b" />;\nexport const B = () => <Form data-test-id="a" data-test-id="b" />;\n`;
    const outcome = run(source);
    expect(outcome.after).toBe(source);
    expect(outcome.notes.map((note) => [note.kind, note.line])).toEqual([["skip", 2], ["skip", 3]]);
    expect(outcome.notes[0].message).toContain("已经有 testId");
  });

  it("幂等", () => {
    const first = run(`import { Form } from "${LIB}";\nexport const A = () => <Form data-test-id="a" />;\n`);
    expect(run(first.after).edits).toBe(0);
  });
});

describe("suggest-test-id-props", () => {
  const files = withChanges({
    "apps/web/node_modules/@easy-enterprise/ui/package.json": JSON.stringify({ name: LIB, version: "0.12.0" }),
    "apps/web/a.tsx": `import { Form } from "${LIB}";\nexport const A = () => (\n  <div data-test-id="x">\n    <Form data-test-id="login" />\n  </div>\n);\n`,
    "apps/web/b.tsx": `import { Form, Button, Switch } from "${LIB}";\nexport const B = () => <Form testId="a" data-test-id="b" />;\nexport const C = () => <Button data-test-id="c" />;\nexport const D = () => <Switch data-test-id="d" />;\n`,
  });
  const checks = runSuggest({ fs: scopedFs(memoryFs(files), ROOT), apps: [{ dir: "apps/web" }] });

  it("库组件上每处一条:文件、行号、替换(含 Button);DOM 元素、已有 testId 的元素、不在名单里的库组件(Switch)不报", () => {
    const found = checks.filter((check) => check.id === "suggest-test-id-props" && check.status === "warn");
    expect(found.map((check) => [check.file, check.line, check.replacement])).toEqual([
      ["apps/web/a.tsx", 4, 'testId="login"'],
      ["apps/web/b.tsx", 3, 'testId="c"'],
    ]);
    expect(found[0]?.fix).toContain("easyui-codemod test-id-props");
  });
});
