/**
 * easy-ui/no-adhoc-form-spacing 单测(eslint RuleTester,跑在 vitest 里)+ 共用判定 formSpacingIssue 的直接用例
 * + 接线(共享片段在宿主 .tsx 上开启、EasyUI 自己的 src 上关掉)。
 *
 * 必报:Field 上的 mt / mb / my / py;Form / FormGrid / FormLayout / FormSection 上的 space-y / gap;
 * 表单容器直接子元素上的 mt / mb / my(Field / FormGrid / FormLayout 的子元素连 py);
 * 装 Field 的包裹层上的 space-y / 纵向 gap;模板里区块上的 mt / mb / my、装两个以上区块的包裹层上的 space-y / gap。
 * 放行:横向间距、0 / auto、刻度变量写法、非表单自定义布局、属性槽里的 JSX、allow 选项;宿主包装组件自动识别(见 field-detection-rules.test.mjs)。
 */
import { fileURLToPath } from "node:url";
import tsParser from "@typescript-eslint/parser";
import { ESLint, RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import smells, { FORM_SPACING_RULES } from "../../eslint.smells.config.mjs";
import { formSpacingIssue, normalizeName } from "./form-spacing-match.mjs";
import { PLUGIN_NAME, easyUiPlugin } from "./index.mjs";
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
const tsTester = new RuleTester({ languageOptions: { ...languageOptions, parser: tsParser } });

const err = (messageId, tokens) => ({ messageId, data: { tokens } });

tester.run("easy-ui/no-adhoc-form-spacing", noAdhocFormSpacing, {
  valid: [
    // 正确写法:间距全由容器给出
    `const a = <Form onSubmit={save}><FormGrid><Field label="a"><Input /></Field></FormGrid></Form>;`,
    // 刻度变量写法、0 / auto 复位
    `const a = <div className="flex flex-col gap-[var(--ui-gap-md,16px)]"><Field label="a" /><Field label="b" /></div>;`,
    `const a = <div className="space-y-(--ui-gap-sm)"><Field label="a" /></div>;`,
    `const a = <FormGrid><Field label="a" className="mt-0" /><div className="mt-auto" /></FormGrid>;`,
    // 横向间距:gap-x、横向 flex 的 gap(行内一组控件)
    `const a = <div className="flex items-center gap-2"><Field label="a" /><Field label="b" /></div>;`,
    `const a = <div className="grid gap-x-4"><Field label="a" /></div>;`,
    // ui-stack 是刻度类
    `const a = <div className="ui-stack"><Field label="a" /><Field label="b" /></div>;`,
    // 非表单自定义布局:随便排
    `const a = <div className="space-y-4"><p className="mb-2">说明</p><Chart /></div>;`,
    `const a = <Card className="mt-4"><p>x</p></Card>;`,
    // 表单容器子元素「内部」的排版(标题 + 说明的小簇)不归它管
    `const a = <Form onSubmit={s}><div className="space-y-1"><h3>标题</h3><p>说明</p></div></Form>;`,
    // Form 的子元素可以有内边距(对话框正文常这样包)
    `const a = <Form onSubmit={s}><div className="px-6 py-5"><FormGrid /></div></Form>;`,
    // 属性槽里的 JSX 没有父元素
    `const a = <FormSection title="a" actions={<Button className="mt-1">编辑</Button>}><Field label="a" /></FormSection>;`,
    // 模板外的区块间距不管;模板里只有一个区块的包裹层不管
    `const a = <div className="space-y-6"><Section title="a">x</Section><Section title="b">y</Section></div>;`,
    `const a = <ListPageTemplate header={h}><div className="space-y-2"><Card>x</Card><p>y</p></div></ListPageTemplate>;`,
    // 模板里区块之间不写间距
    `const a = <DetailPageTemplate header={h}><Card>x</Card><Section title="a" flush>y</Section></DetailPageTemplate>;`,
    // 变体前缀里的 0 也是复位
    `const a = <Field label="a" className="md:mt-0" />;`,
    // Field 的子元素是控件:控件自己的内边距是尺寸,不是间距(只查外边距)
    `const a = <Field label="备注"><textarea className="py-2 px-3" /></Field>;`,
    `const a = <Field label="a"><Input className="py-1" /></Field>;`,
    `const a = <Form.Item label="a"><Input className="py-1.5" /></Form.Item>;`,
  ],
  invalid: [
    { code: `const a = <FormGrid><Field label="a" className="mt-4" /></FormGrid>;`, errors: [err("field", "mt-4")] },
    { code: `const a = <Field label="a" className="py-2 md:mb-3" />;`, errors: [err("field", "py-2 md:mb-3")] },
    { code: `const a = <Ui.Field label="a" className="-mt-1" />;`, errors: [err("field", "-mt-1")] },
    { code: `const a = <Form className="space-y-4" onSubmit={s} />;`, errors: [err("container", "space-y-4")] },
    { code: `const a = <FormGrid className="gap-6" />;`, errors: [err("container", "gap-6")] },
    { code: `const a = <FormSection className="gap-y-2" title="a" />;`, errors: [err("container", "gap-y-2")] },
    { code: `const a = <Form onSubmit={s}><FormGrid className="mt-4" /></Form>;`, errors: [err("formChild", "mt-4")] },
    { code: `const a = <Form onSubmit={s}><div className="mb-3">x</div></Form>;`, errors: [err("formChild", "mb-3")] },
    { code: `const a = <FormGrid><div className="py-2">x</div></FormGrid>;`, errors: [err("formChild", "py-2")] },
    { code: `const a = <Field label="a"><Input className="mt-1" /></Field>;`, errors: [err("formChild", "mt-1")] },
    // 穿透 Fragment / 条件 / map
    { code: `const a = <FormGrid>{ok && <><div className="my-2" /></>}</FormGrid>;`, errors: [err("formChild", "my-2")] },
    { code: `const a = <Form onSubmit={s}>{rows.map((r) => <div key={r} className="mt-3" />)}</Form>;`, errors: [err("formChild", "mt-3")] },
    // 装 Field 的包裹层
    { code: `const a = <div className="flex flex-col gap-3"><Field label="a" /><Field label="b" /></div>;`, errors: [err("fieldWrapper", "gap-3")] },
    { code: `const a = <div className="space-y-4">{show ? <Field label="a" /> : null}</div>;`, errors: [err("fieldWrapper", "space-y-4")] },
    { code: `const a = <div className="grid grid-cols-2 gap-4"><Field label="a" /></div>;`, errors: [err("fieldWrapper", "gap-4")] },
    { code: `const a = <Form.List><div className="space-y-2"><Form.Item label="a" /></div></Form.List>;`, errors: [err("fieldWrapper", "space-y-2")] },
    // 模板区块
    { code: `const a = <ListPageTemplate header={h}><Card className="mt-4">x</Card></ListPageTemplate>;`, errors: [err("templateBlock", "mt-4")] },
    { code: `const a = <DetailPageTemplate header={h} side={<Section title="a" className="mb-6">x</Section>} />;`, errors: [err("templateBlock", "mb-6")] },
    { code: `const a = <WorkbenchTemplate header={h}><div className="mb-2">x</div></WorkbenchTemplate>;`, errors: [err("templateBlock", "mb-2")] },
    {
      code: `const a = <SettingsPageTemplate header={h}><div className="space-y-6"><Card>a</Card><Card>b</Card></div></SettingsPageTemplate>;`,
      errors: [err("templateStack", "space-y-6")],
    },
  ],
});

tester.run("easy-ui/no-adhoc-form-spacing 选项", noAdhocFormSpacing, {
  valid: [{ code: `const a = <Field className="mt-4" />;`, filename: "app/legacy/form.tsx", options: [{ allow: ["app/legacy/**"] }] }],
  invalid: [
    {
      code: `const MoneyField = (p) => <Field {...p}><Input /></Field>;\nconst a = <div className="space-y-3"><MoneyField label="a" /></div>;`,
      errors: [err("fieldWrapper", "space-y-3")],
    },
    { code: `const MoneyField = (p) => <Field {...p}><Input /></Field>;\nconst a = <MoneyField className="mb-2" />;`, errors: [err("field", "mb-2")] },
  ],
});

tsTester.run("easy-ui/no-adhoc-form-spacing(TypeScript)", noAdhocFormSpacing, {
  valid: [`const a = <FormGrid>{(items as string[]).map((i) => <Field key={i} label={i} />)}</FormGrid>;`],
  invalid: [{ code: `const a = <div className={cn("space-y-4", x as string)}><Field label="a" /></div>;`, errors: [err("fieldWrapper", "space-y-4")] }],
});

describe("formSpacingIssue(与 doctor 共用的判定)", () => {
  it("第二个参数换掉「什么算 Field」的判定", () => {
    const isMoney = (name) => name === "MoneyField";
    expect(formSpacingIssue({ name: "MoneyField", tokens: ["mb-2"] }, isMoney)).toEqual({ reason: "field", tokens: ["mb-2"] });
    expect(formSpacingIssue({ name: "Field", tokens: ["mb-2"] }, isMoney)).toBeNull();
  });

  it("没有类名、或只有排版类时不报", () => {
    expect(formSpacingIssue({ name: "Field", tokens: [] })).toBeNull();
    expect(formSpacingIssue({ name: "Field", tokens: ["text-ink"], parentName: "FormGrid" })).toBeNull();
  });

  it("Form.Item 与带命名空间的 Field 归一", () => {
    expect(normalizeName("Antd.Form.Item")).toBe("Form.Item");
    expect(normalizeName("Ui.Field")).toBe("Field");
    expect(formSpacingIssue({ name: "Form.Item", tokens: ["mb-6"] })).toEqual({ reason: "field", tokens: ["mb-6"] });
  });

  it("每个元素只报优先级最高的一条", () => {
    const found = formSpacingIssue({ name: "FormGrid", tokens: ["gap-6", "mt-2"], parentName: "Form", childNames: ["Field"] });
    expect(found).toEqual({ reason: "container", tokens: ["gap-6"] });
  });
});

describe("接线", () => {
  const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));

  it("插件注册了规则,共享片段在宿主 .tsx 上开启为 error", async () => {
    expect(FORM_SPACING_RULES).toEqual([`${PLUGIN_NAME}/no-adhoc-form-spacing`]);
    expect(easyUiPlugin.rules["no-adhoc-form-spacing"]).toBe(noAdhocFormSpacing);
    const block = smells.filter((item) => item.name === "easyui/smells/form-spacing");
    expect(block).toHaveLength(1);
    const eslint = new ESLint({ cwd: REPO_ROOT, overrideConfigFile: true, overrideConfig: block });
    const config = await eslint.calculateConfigForFile("app/page.tsx");
    expect(config.rules?.["easy-ui/no-adhoc-form-spacing"]?.[0]).toBe(2);
  });

  it("EasyUI 自己的 src 上关掉(原语本来就要定义间距)", async () => {
    const eslint = new ESLint({ cwd: REPO_ROOT });
    const config = await eslint.calculateConfigForFile("src/primitives/form-grid.tsx");
    expect(config.rules?.["easy-ui/no-adhoc-form-spacing"]?.[0]).toBe(0);
  });
});
