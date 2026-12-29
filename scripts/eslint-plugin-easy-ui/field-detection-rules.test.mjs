/**
 * 字段组件自动识别(field-detection)单测:取代 `field-help-text` 的 `components` 与 `no-adhoc-form-spacing` 的 `fields` 手工登记。
 *
 * 识别:本文件里根元素是 Field 的组件(函数声明 / 箭头 / forwardRef / memo / 别名 / 包装的包装 / 条件返回)、
 * 声明前 JSDoc `@easyui-field`(含 export / export default / 整条 import 语句);
 * 跨文件:相对路径、index 转发(`export *` / `export { A as B } from`)、tsconfig `paths` 别名、默认导出、环形导入不死循环。
 * 不识别:根是 div / Fragment 的包装、没有标记的 HOC、普通 JSDoc、解析不到的包。
 * 两条规则共用同一份识别,下面各验一遍;并钉住旧选项已从 schema 里删除。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import tsParser from "@typescript-eslint/parser";
import { ESLint, RuleTester } from "eslint";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { fieldHelpText } from "./field-help-text.mjs";
import { hasFieldTag } from "./field-module-info.mjs";
import { easyUiPlugin } from "./index.mjs";
import { noAdhocFormSpacing } from "./no-adhoc-form-spacing.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const languageOptions = {
  ecmaVersion: "latest",
  sourceType: "module",
  parserOptions: { ecmaFeatures: { jsx: true } },
};
const tester = new RuleTester({ languageOptions });

const LONG = "用于对外展示的名称，修改后次日生效"; // 计宽 34 > 24
const hintTooLong = { messageId: "hintTooLong" };
const spacing = (messageId, tokens) => ({ messageId, data: { tokens } });
const FIELD_DEF = `const MoneyField = (p) => <Field {...p}><Input /></Field>;`;

/** 本文件里的各种定义写法:每个都应当被识别成字段组件。 */
const DETECTED_DEFINITIONS = {
  函数声明: `function MoneyField(p) { return <Field {...p} />; }`,
  箭头函数表达式体: `const MoneyField = (p) => <Field {...p} />;`,
  块体与提前返回: `const MoneyField = (p) => { if (!p.show) return null; return <Field {...p} />; };`,
  条件返回两个都是Field: `const MoneyField = (p) => (p.a ? <Field {...p} /> : <Field {...p} label="b" />);`,
  与条件: `const MoneyField = (p) => p.show && <Field {...p} />;`,
  forwardRef: `const MoneyField = forwardRef((p, ref) => <Field {...p} />);`,
  "React.memo": `const MoneyField = React.memo((p) => <Field {...p} />);`,
  别名: `function Base(p) { return <Field {...p} />; }\nconst MoneyField = Base;`,
  memo包别名: `function Base(p) { return <Field {...p} />; }\nconst MoneyField = memo(Base);`,
  包装的包装: `const Base = (p) => <Field {...p} />;\nconst MoneyField = (p) => <Base {...p} />;`,
  命名空间的Field: `const MoneyField = (p) => <Ui.Field {...p} />;`,
  声明顺序倒过来: `const MoneyField = (p) => <Base {...p} />;\nconst Base = (p) => <Field {...p} />;`,
  JSDoc标记HOC: `/** @easyui-field */\nconst MoneyField = withUnit(Field);`,
  JSDoc标记函数声明: `/**\n * 金额字段。\n * @easyui-field\n */\nfunction MoneyField() { return <div />; }`,
  JSDoc标记导出: `/** @easyui-field */\nexport const MoneyField = styled(Field);`,
  JSDoc标记默认导出: `/** @easyui-field */\nexport default function MoneyField() { return <Wrapper />; }`,
  JSDoc标记与声明之间夹着eslint注释: `/** @easyui-field */\n// eslint-disable-next-line no-undef -- 动态包装\nconst MoneyField = withUnit(Field);`,
  JSDoc标记import: `/** @easyui-field */\nimport { MoneyField } from "@acme/form-fields";`,
  基础名从包改名导入: `import { Field as MoneyField } from "some-package";`,
  本地别名指向基础名: `const MoneyField = Field;`,
};

/** 不应被识别成字段组件的写法。 */
const NOT_DETECTED_DEFINITIONS = {
  根是div: `const MoneyField = (p) => <div><Field {...p} /></div>;`,
  根是Fragment: `const MoneyField = (p) => <><Field {...p} /></>;`,
  一个返回是Field另一个不是: `const MoneyField = (p) => (p.a ? <Field {...p} /> : <span />);`,
  没有标记的HOC: `const MoneyField = withUnit(Field);`,
  普通JSDoc: `/** 金额字段 */\nconst MoneyField = withUnit(Field);`,
  标记隔了一条语句: `/** @easyui-field */\nconst other = 1;\nconst MoneyField = withUnit(Field);`,
  没有标记的import: `import { MoneyField } from "@acme/form-fields";`,
  环形别名: `const A = B;\nconst B = A;\nconst MoneyField = A;`,
  只返回null: `const MoneyField = () => null;`,
  小写名字不是组件: `const moneyField = (p) => <Field {...p} />;\nconst MoneyField = moneyField;`,
};

const hintUse = `\nconst a = <MoneyField label="x" hint="${LONG}" />;`;
const spaceUse = `\nconst a = <MoneyField className="mb-2" />;`;

tester.run("field-detection × easy-ui/field-help-text", fieldHelpText, {
  valid: [
    ...Object.values(NOT_DETECTED_DEFINITIONS).map((definition) => definition + hintUse),
    // 识别只影响「谁是 Field」:被识别的组件上短 hint 照样放行
    `${FIELD_DEF}\nconst a = <MoneyField label="x" hint="kg" />;`,
  ],
  invalid: [
    ...Object.values(DETECTED_DEFINITIONS).map((definition) => ({ code: definition + hintUse, errors: [hintTooLong] })),
    // 被识别的包装也算「控件」:紧跟其后的小字说明报 textAfterControl
    {
      code: `${FIELD_DEF}\nconst a = <form><MoneyField label="x" /><p className="text-xs text-ink-soft">${LONG}</p></form>;`,
      errors: [{ messageId: "textAfterControl" }],
    },
  ],
});

tester.run("field-detection × easy-ui/no-adhoc-form-spacing", noAdhocFormSpacing, {
  valid: [...Object.values(NOT_DETECTED_DEFINITIONS).map((definition) => definition + spaceUse)],
  invalid: [
    ...Object.values(DETECTED_DEFINITIONS).map((definition) => ({ code: definition + spaceUse, errors: [spacing("field", "mb-2")] })),
    {
      code: `${FIELD_DEF}\nconst a = <div className="space-y-3"><MoneyField label="a" /></div>;`,
      errors: [spacing("fieldWrapper", "space-y-3")],
    },
    // 包装组件当表单容器的子元素:外边距按「表单容器的子元素」报
    { code: `${FIELD_DEF}\nconst a = <FormGrid><MoneyField className="mt-2" /></FormGrid>;`, errors: [spacing("field", "mt-2")] },
    // 包装组件自己的子元素同样按 Field 的子元素算
    { code: `${FIELD_DEF}\nconst a = <MoneyField><Input className="mt-1" /></MoneyField>;`, errors: [spacing("formChild", "mt-1")] },
  ],
});

describe("旧的手工登记选项已删除", () => {
  it("field-help-text 没有 components,no-adhoc-form-spacing 没有 fields", () => {
    expect(Object.keys(fieldHelpText.meta.schema[0].properties)).not.toContain("components");
    expect(Object.keys(noAdhocFormSpacing.meta.schema[0].properties)).not.toContain("fields");
  });
});

describe("hasFieldTag", () => {
  it("只认紧挨声明的块注释里的标记", () => {
    expect(hasFieldTag("/** @easyui-field */\nconst A = 1;", 21)).toBe(true);
    expect(hasFieldTag("/** @easyui-field */ const A = 1;", 20)).toBe(true);
    expect(hasFieldTag("// @easyui-field\nconst A = 1;", 17)).toBe(false);
    expect(hasFieldTag("/* @easyui-field */\nconst A = 1;", 20)).toBe(false);
    expect(hasFieldTag("/** a */\n/** b */\nconst A = 1;", 18)).toBe(false);
    expect(hasFieldTag("const A = 1;", 0)).toBe(false);
  });
});

// ---- 跨文件:用真实文件 + ESLint 类(解析被导入文件要用宿主 parser,RuleTester 的 <input> 没有路径) ----
let dir = "";

const FILES = {
  "tsconfig.json": `{\n  // 注释与尾逗号都要能读\n  "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["./*"], }, },\n}`,
  "fields/money-field.tsx": `import { Field } from "@easy-enterprise/ui";\nexport function MoneyField(p) { return <Field {...p} />; }\nexport default function DefaultMoney(p) { return <Field {...p} />; }`,
  "fields/plain.tsx": `export function PlainBox(p) { return <div {...p} />; }`,
  "fields/tagged.tsx": `/** @easyui-field */\nexport const TaggedField = withUnit(Field);`,
  "fields/wrapped.tsx": `import { MoneyField } from "./money-field";\nexport const WrappedField = (p) => <MoneyField {...p} />;`,
  "fields/aliased.tsx": `import Money from "./money-field";\nexport const AliasedField = Money;`,
  "fields/index.ts": `export * from "./money-field";\nexport { TaggedField as RenamedField } from "./tagged";\nexport * from "./plain";`,
  "fields/cycle-a.tsx": `import { CycleB } from "./cycle-b";\nexport const CycleA = (p) => <CycleB {...p} />;`,
  "fields/cycle-b.tsx": `import { CycleA } from "./cycle-a";\nexport const CycleB = (p) => <CycleA {...p} />;`,
  "fields/anon-default.tsx": `export default (p) => <Field {...p} />;`,
  "fields/anon-function-default.tsx": `export default function (p) { return <Field {...p} />; }`,
  "fields/memo-default.tsx": `import { memo } from "react";\nexport default memo((p) => <Field {...p} />);`,
  "fields/forward-default.tsx": `import { forwardRef } from "react";\nexport default forwardRef((p, ref) => <Field {...p} />);`,
  "fields/plain-default.tsx": `export default function (p) { return <div {...p} />; }`,
  "ext/base/tsconfig.base.json": `{ "compilerOptions": { "baseUrl": "..", "paths": { "@kit/*": ["./components/*"] } } }`,
  "ext/tsconfig.json": `{ "extends": "./base/tsconfig.base.json" }`,
  "ext/components/boxed.tsx": `export const Boxed = (p) => <Field {...p} />;`,
  "fields/broken.tsx": `export const Broken = (p) => <Field {...p} `,
};

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "easyui-field-detection-"));
  for (const [name, content] of Object.entries(FILES)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function makeEslint(rule) {
  return new ESLint({
    cwd: dir,
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ["**/*.{ts,tsx}"],
        languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
        plugins: { "easy-ui": easyUiPlugin },
        rules: { [`easy-ui/${rule}`]: "error" },
      },
    ],
  });
}

async function messageIds(rule, code, file = "page.tsx") {
  const [result] = await makeEslint(rule).lintText(code, { filePath: path.join(dir, file) });
  return result.messages.map((message) => message.messageId ?? message.message);
}

const useHint = (name) => `\nexport const a = <${name} label="x" hint="${LONG}" />;`;

describe("跨文件自动识别", () => {
  it.each([
    ["相对路径具名导入", `import { MoneyField } from "./fields/money-field";`, "MoneyField"],
    ["默认导出", `import DefaultMoney from "./fields/money-field";`, "DefaultMoney"],
    ["导入时改名", `import { MoneyField as Amount } from "./fields/money-field";`, "Amount"],
    ["被导入文件里的 JSDoc 标记", `import { TaggedField } from "./fields/tagged";`, "TaggedField"],
    ["包装别的导入字段", `import { WrappedField } from "./fields/wrapped";`, "WrappedField"],
    ["别名指向默认导入", `import { AliasedField } from "./fields/aliased";`, "AliasedField"],
    ["index 里 export *", `import { MoneyField } from "./fields";`, "MoneyField"],
    ["index 里 export { A as B } from", `import { RenamedField } from "./fields";`, "RenamedField"],
    ["tsconfig paths 别名", `import { MoneyField } from "@/fields/money-field";`, "MoneyField"],
    ["tsconfig paths 别名 + index", `import { RenamedField } from "@/fields";`, "RenamedField"],
    ["匿名默认导出(箭头函数)", `import Anon from "./fields/anon-default";`, "Anon"],
    ["匿名默认导出(function)", `import Anon from "./fields/anon-function-default";`, "Anon"],
    ["默认导出 memo(…)", `import Anon from "./fields/memo-default";`, "Anon"],
    ["默认导出 forwardRef(…)", `import Anon from "./fields/forward-default";`, "Anon"],
    ["命名空间导入 <Ns.Item>", `import * as Ui from "./fields/money-field";`, "Ui.MoneyField"],
    ["命名空间导入经 index 转发", `import * as Ui from "./fields";`, "Ui.RenamedField"],
    ["命名空间导入整条标记", `/** @easyui-field */\nimport * as Ui from "@acme/form-fields";`, "Ui.Whatever"],
    ["整条 import 前的 JSDoc 标记(解析不到的包)", `/** @easyui-field */\nimport { PackField } from "@acme/form-fields";`, "PackField"],
    ["node_modules 包里的基础名改名", `import { Field as PackField } from "some-package";`, "PackField"],
  ])("%s", async (_title, importLine, name) => {
    expect(await messageIds("field-help-text", importLine + useHint(name))).toEqual(["hintTooLong"]);
    const spacingCode = `${importLine}\nexport const a = <${name} className="mb-2" />;`;
    expect(await messageIds("no-adhoc-form-spacing", spacingCode)).toEqual(["field"]);
  });

  it.each([
    ["被导入的组件根不是 Field", `import { PlainBox } from "./fields/plain";`, "PlainBox"],
    ["index 转发过来的非字段组件", `import { PlainBox } from "./fields";`, "PlainBox"],
    ["匿名默认导出但根不是 Field", `import Anon from "./fields/plain-default";`, "Anon"],
    ["命名空间导入里的非字段组件", `import * as Ui from "./fields/plain";`, "Ui.PlainBox"],
    ["命名空间导入里不存在的导出", `import * as Ui from "./fields/money-field";`, "Ui.Nope"],
    ["不是命名空间导入的成员写法", `import { MoneyField } from "./fields/money-field";`, "MoneyField.Item"],
    ["不存在的文件", `import { MoneyField } from "./fields/missing";`, "MoneyField"],
    ["语法错误的文件", `import { Broken } from "./fields/broken";`, "Broken"],
    ["没有声明的别名", `import { MoneyField } from "~/fields/money-field";`, "MoneyField"],
    ["node_modules 里的包", `import { MoneyField } from "some-package";`, "MoneyField"],
    ["被导入文件里不存在的导出名", `import { Nope } from "./fields/money-field";`, "Nope"],
    ["环形导入不死循环也不误判", `import { CycleA } from "./fields/cycle-a";`, "CycleA"],
  ])("不识别:%s", async (_title, importLine, name) => {
    expect(await messageIds("field-help-text", importLine + useHint(name))).toEqual([]);
    const spacingCode = `${importLine}\nexport const a = <${name} className="mb-2" />;`;
    expect(await messageIds("no-adhoc-form-spacing", spacingCode)).toEqual([]);
  });

  it("tsconfig 的 extends:别名与 baseUrl 沿相对路径的 extends 合并", async () => {
    const code = `import { Boxed } from "@kit/boxed";${useHint("Boxed")}`;
    expect(await messageIds("field-help-text", code, "ext/page.tsx")).toEqual(["hintTooLong"]);
  });

  it("被导入文件修改后按修改时间重新读取", async () => {
    const file = path.join(dir, "fields/mutable.tsx");
    fs.writeFileSync(file, `export const Mutable = (p) => <div {...p} />;`);
    const code = `import { Mutable } from "./fields/mutable";${useHint("Mutable")}`;
    expect(await messageIds("field-help-text", code)).toEqual([]);

    fs.writeFileSync(file, `export const Mutable = (p) => <Field {...p} />;`);
    fs.utimesSync(file, new Date(Date.now() + 5000), new Date(Date.now() + 5000));
    expect(await messageIds("field-help-text", code)).toEqual(["hintTooLong"]);
  });

  it("本文件的定义与导入并存时各走各的", async () => {
    const code = `import { PlainBox } from "./fields/plain";\nconst Local = (p) => <Field {...p} />;\nexport const a = <><Local hint="${LONG}" /><PlainBox hint="${LONG}" /></>;`;
    expect(await messageIds("field-help-text", code)).toEqual(["hintTooLong"]);
  });
});
