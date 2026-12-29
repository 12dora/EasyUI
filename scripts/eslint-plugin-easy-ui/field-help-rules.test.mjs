/**
 * easy-ui 字段说明类规则单测(eslint RuleTester,跑在 vitest 里)。
 *
 * field-help-text:
 *   (a) `<Field hint>` 的静态文字计宽(汉字 2、其余 1)超过 24 报 hintTooLong;动态值量不到放行;hintMax 选项生效;宿主包装组件自动识别(见 field-detection-rules.test.mjs);
 *       超长 hint 的文案指向 description(≤ 40 个汉字)或 help(更长);报错文案带实际配置上限;
 *   (a2) `<Field description>` / 库的 `<FormField description>`(含 `@easy-enterprise/ui/antd` 导入改名)静态文字超过 80(≈ 40 个汉字)报 descriptionTooLong;descriptionMax 选项生效;动态值放行;报错文案带实际配置上限;
 *   (b) 表单里紧跟控件 / Field 的 p / span / div / small,带小字类且只有纯文字,报 textAfterControl;
 *       短单位尾缀、没有小字类、含元素、不在表单里、前一个兄弟不是控件都放行;controls / allow 选项生效。文案提到 description。
 * 另钉住:插件注册、FIELD_RULES 名单与共享片段里的接线(宿主 .tsx 上 error,EasyUI 自己的 src 上 off)。
 */
import { fileURLToPath } from "node:url";
import tsParser from "@typescript-eslint/parser";
import { ESLint, RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import smells from "../../eslint.smells.config.mjs";
import { DEFAULT_DESCRIPTION_MAX, DEFAULT_HINT_MAX, FIELD_BASE_NAMES, fieldHelpText, textWidth } from "./field-help-text.mjs";
import { FIELD_RULES, easyUiPlugin } from "./index.mjs";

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

const limitData = (width, max, descriptionMax = DEFAULT_DESCRIPTION_MAX) => ({
  width: String(width),
  han: String(Math.floor(max / 2)),
  max: String(max),
  descriptionHan: String(Math.floor(descriptionMax / 2)),
});
const hintTooLong = (width, { max = DEFAULT_HINT_MAX, descriptionMax = DEFAULT_DESCRIPTION_MAX } = {}) => ({
  messageId: "hintTooLong",
  data: limitData(width, max, descriptionMax),
});
const descriptionTooLong = (width, { max = DEFAULT_DESCRIPTION_MAX } = {}) => ({
  messageId: "descriptionTooLong",
  data: limitData(width, max, max),
});
const textAfter = { messageId: "textAfterControl" };
const LONG_ZH = "用于对外展示的名称\uff0c修改后次日生效"; // 17 个全角字符 → 34
const LONG_EN = "Shown to customers on every invoice"; // 35
const DESC_40 = "一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十"; // 40 汉字 → 80
const DESC_41 = `${DESC_40}一`; // 41 汉字 → 82
const DESC_21 = "一二三四五六七八九十一二三四五六七八九十一"; // 21 汉字 → 42

tester.run("easy-ui/field-help-text", fieldHelpText, {
  valid: [
    // 短格式 / 单位提示
    `const a = <Field label="月份" hint="YYYY-MM"><Input /></Field>;`,
    `const a = <Field label="重量" hint="单位:kg,保留两位"><Input /></Field>;`,
    // 恰好 12 个汉字 = 24
    `const a = <Field label="x" hint="一二三四五六七八九十一二"><Input /></Field>;`,
    // 24 个拉丁字符
    `const a = <Field label="x" hint="abcdefghijklmnopqrstuvwx"><Input /></Field>;`,
    // 动态值量不到
    `const a = <Field label="x" hint={t("form.qty.hint")}><Input /></Field>;`,
    `const a = <Field label="x" hint={hintText}><Input /></Field>;`,
    // 解释放 help:多长都行
    `const a = <Field label="x" help="${LONG_ZH}"><Input /></Field>;`,
    // description 解释性短句:≤ 40 个汉字
    `const a = <Field label="x" description="${LONG_ZH}"><Input /></Field>;`,
    `const a = <Field label="x" description="${DESC_40}"><Input /></Field>;`,
    `const a = <Field label="x" description={t("form.tip")}><Input /></Field>;`,
    { code: `const a = <Field label="x" description="${DESC_41}"><Input /></Field>;`, options: [{ descriptionMax: 82 }] },
    // 库的 FormField:真实导入形式,短 description / hint 放行
    `import { FormField } from "@easy-enterprise/ui/antd";\nconst a = <FormField label="x" description="${DESC_40}"><Input /></FormField>;`,
    `import { FormField as HostField } from "@easy-enterprise/ui/antd";\nconst a = <HostField label="x" hint="YYYY-MM"><Input /></HostField>;`,
    `import * as Antd from "@easy-enterprise/ui/antd";\nconst a = <Antd.FormField label="x" description="${LONG_ZH}"><Input /></Antd.FormField>;`,
    // 不是 Field 的 hint / description 不管
    `const a = <Tooltip hint="${LONG_ZH}" />;`,
    `const a = <Tooltip description="${DESC_41}" />;`,
    // (b) 单位尾缀:短
    `const a = <Field label="x"><Input /><span className="text-xs text-ink-soft">kg</span></Field>;`,
    // (b) 没有小字类
    `const a = <Field label="x"><Input /><p>${LONG_ZH}</p></Field>;`,
    // (b) 含元素(链接 / 按钮),不是纯文字
    `const a = <Field label="x"><Input /><p className="text-xs">${LONG_ZH}<a href="/doc">详情</a></p></Field>;`,
    // (b) 前一个兄弟不是控件
    `const a = <form><h3>标题</h3><p className="text-xs text-ink-soft">${LONG_ZH}</p></form>;`,
    // (b) 不在表单里
    `const a = <div><Input /><p className="text-xs text-ink-soft">${LONG_ZH}</p></div>;`,
    // (b) 动态数字(字数计数)不算说明
    `const a = <Field label="x"><Textarea /><span className="text-xs text-ink-faint">{count}</span></Field>;`,
    // (b) 横排 flex 里的行内尾缀(控件 + 「自动生成」同一行)
    `const a = <Field label="x"><div className="flex items-center gap-2"><Input /><span className="shrink-0 text-caption text-ink-faint">自动生成</span></div></Field>;`,
    // (b) 文字在前、控件在后
    `const a = <FormGrid><p className="text-xs text-ink-soft">${LONG_ZH}</p><Field label="x"><Input /></Field></FormGrid>;`,
    // (b) 手写的错误文字:role="alert" / aria-live / signal、danger 颜色类,是校验反馈不是解释
    `const a = <Field label="x"><Input /><p role="alert" className="text-xs">${LONG_ZH}</p></Field>;`,
    `const a = <Field label="x"><Input /><p aria-live="polite" className="text-caption text-ink-soft">${LONG_ZH}</p></Field>;`,
    `const a = <Field label="x"><Input /><p className="text-xs text-signal">${LONG_ZH}</p></Field>;`,
    `const a = <Field label="x"><Input /><span className="text-caption text-danger">{t("form.qty.error")}</span></Field>;`,
    // allow 整文件放行
    {
      code: `const a = <Field label="x" hint="${LONG_ZH}"><Input /></Field>;`,
      filename: "app/legacy/form.tsx",
      options: [{ allow: ["app/legacy/**"] }],
    },
    // hintMax 放宽
    { code: `const a = <Field label="x" hint="${LONG_EN}"><Input /></Field>;`, options: [{ hintMax: 40 }] },
  ],
  invalid: [
    { code: `const a = <Field label="x" hint="${LONG_ZH}"><Input /></Field>;`, errors: [hintTooLong(34)] },
    { code: `const a = <Field label="x" description="${DESC_41}"><Input /></Field>;`, errors: [descriptionTooLong(82)] },
    // 库的 FormField:真实导入、改名导入、命名空间导入都走同一套识别
    {
      code: `import { FormField } from "@easy-enterprise/ui/antd";\nconst a = <FormField label="x" description="${DESC_41}"><Input /></FormField>;`,
      errors: [descriptionTooLong(82)],
    },
    {
      code: `import { FormField as HostField } from "@easy-enterprise/ui/antd";\nconst a = <HostField label="x" hint="${LONG_ZH}"><Input /></HostField>;`,
      errors: [hintTooLong(34)],
    },
    {
      code: `import * as Antd from "@easy-enterprise/ui/antd";\nconst a = <Antd.FormField label="x" description="${DESC_41}"><Input /></Antd.FormField>;`,
      errors: [descriptionTooLong(82)],
    },
    // 自定义上限写进报错文案(计宽 40 → 20 个汉字;21 个汉字计宽 42)
    {
      code: `const a = <Field label="x" description="${DESC_21}"><Input /></Field>;`,
      options: [{ descriptionMax: 40 }],
      errors: [
        {
          message:
            "description 只放解释性句子（≤ 20 个汉字 / 约 40 个拉丁字符，这里计宽 42）；更长的说明请改用 Field 的 help（标签后的 ?）。",
        },
      ],
    },
    {
      code: `const a = <Field label="x" hint="${LONG_ZH}"><Input /></Field>;`,
      options: [{ hintMax: 20, descriptionMax: 40 }],
      errors: [
        {
          message:
            "hint 只放格式 / 单位短提示（≤ 10 个汉字 / 约 20 个拉丁字符，这里计宽 34）；解释性句子（≤ 20 个汉字）请改用 Field 的 description，更长的说明改用 help（标签后的 ?）。",
        },
      ],
    },
    { code: `const a = <Field label="x" hint="${LONG_EN}"><Input /></Field>;`, errors: [hintTooLong(35)] },
    { code: `const a = <Field label="x" hint={"${LONG_ZH}"}><Input /></Field>;`, errors: [hintTooLong(34)] },
    { code: `const a = <Field label="x" hint={\`${LONG_ZH}\`}><Input /></Field>;`, errors: [hintTooLong(34)] },
    // JSX 里的文字也量
    { code: `const a = <Field label="x" hint={<>用于对外展示的名称，<b>修改后次日生效</b></>}><Input /></Field>;`, errors: [hintTooLong(34)] },
    // 命名空间写法 + 本文件里根元素是 Field 的包装组件(自动识别,不用登记)
    { code: `const a = <Ui.Field label="x" hint="${LONG_ZH}"><Input /></Ui.Field>;`, errors: [hintTooLong(34)] },
    {
      code: `const MoneyField = (p) => <Field {...p}><Input /></Field>;\nconst a = <MoneyField label="x" hint="${LONG_ZH}" />;`,
      errors: [hintTooLong(34)],
    },
    // (b) Field 内控件后的小字说明
    { code: `const a = <Field label="x"><Input /><p className="text-xs text-ink-soft">${LONG_ZH}</p></Field>;`, errors: [textAfter] },
    // (b) 栅格里 Field 后的小字说明,任意像素小字类 + 变体前缀
    { code: `const a = <FormGrid><Field label="x"><Input /></Field><div className="md:text-[12px]">${LONG_EN}</div></FormGrid>;`, errors: [textAfter] },
    // (b) antd Form.Item 内控件后,t() 文案
    { code: `const a = <Form.Item label="x"><Select /><small className="text-ink-faint">{t("form.tip")}</small></Form.Item>;`, errors: [textAfter] },
    // (b) 原生 form 里原生 input 后,中间隔着注释与空白
    {
      code: `const a = <form><input />{/* 说明 */}\n  <span className="text-caption">${LONG_ZH}</span></form>;`,
      errors: [textAfter],
    },
    // (b) 纵向 flex 不算行内:控件下方仍多出一行
    {
      code: `const a = <Field label="x"><div className="flex flex-col gap-1"><Input /><span className="text-xs">${LONG_ZH}</span></div></Field>;`,
      errors: [textAfter],
    },
    // (b) controls 追加
    {
      code: `const a = <Field label="x"><MyPicker /><p className="text-xs">${LONG_ZH}</p></Field>;`,
      options: [{ controls: ["MyPicker"] }],
      errors: [textAfter],
    },
  ],
});

tsTester.run("easy-ui/field-help-text (typescript)", fieldHelpText, {
  valid: [`const a = <Field<string> label="x" hint="YYYY-MM"><Input /></Field>;`],
  invalid: [{ code: `const a = <Field label="x" hint="${LONG_ZH}"><Input value={v as string} /></Field>;`, errors: [hintTooLong(34)] }],
});

describe("field-help-text 计宽与注册", () => {
  it("汉字 / 全角标点按 2,拉丁按 1,空白折叠", () => {
    expect(textWidth("一二三")).toBe(6);
    expect(textWidth("单位\uff1akg")).toBe(8);
    expect(textWidth("单位:kg")).toBe(7);
    expect(textWidth("  a   b  ")).toBe(3);
    expect(DEFAULT_HINT_MAX).toBe(24);
    expect(DEFAULT_DESCRIPTION_MAX).toBe(80);
    expect(textWidth(DESC_40)).toBe(80);
    expect(textWidth(DESC_41)).toBe(82);
  });

  it("hintTooLong 指向 description / help,textAfterControl 提到 description", () => {
    expect(fieldHelpText.meta.messages.hintTooLong).toContain("description");
    expect(fieldHelpText.meta.messages.hintTooLong).toContain("help");
    expect(fieldHelpText.meta.messages.descriptionTooLong).toContain("help");
    expect(fieldHelpText.meta.messages.textAfterControl).toContain("description");
    expect(fieldHelpText.meta.messages.hintTooLong).toContain("{{han}}");
    expect(fieldHelpText.meta.messages.hintTooLong).toContain("{{max}}");
    expect(fieldHelpText.meta.messages.hintTooLong).toContain("{{descriptionHan}}");
    expect(fieldHelpText.meta.messages.descriptionTooLong).toContain("{{han}}");
    expect(fieldHelpText.meta.messages.descriptionTooLong).toContain("{{max}}");
    expect(FIELD_BASE_NAMES).toEqual(["Field", "FormField"]);
  });

  it("插件注册 + FIELD_RULES 名单", () => {
    expect(easyUiPlugin.rules["field-help-text"]).toBe(fieldHelpText);
    expect(FIELD_RULES).toEqual(["easy-ui/field-help-text"]);
  });
});

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));

async function severity(rel, overrideConfig) {
  const eslint = overrideConfig
    ? new ESLint({ cwd: REPO_ROOT, overrideConfigFile: true, overrideConfig })
    : new ESLint({ cwd: REPO_ROOT });
  const config = await eslint.calculateConfigForFile(rel);
  return config.rules?.["easy-ui/field-help-text"]?.[0];
}

describe("field-help-text 接线", () => {
  it("共享片段在宿主 .tsx / .jsx 上开 error", async () => {
    const fieldOnly = smells.filter((block) => block.name === "easyui/smells/field");
    expect(fieldOnly).toHaveLength(1);
    expect(await severity("app/orders/order-form.tsx", fieldOnly)).toBe(2);
    expect(await severity("app/orders/order-form.jsx", fieldOnly)).toBe(2);
  });

  it("EasyUI 自己的 src 上关掉", async () => {
    expect(await severity("src/primitives/field.tsx")).toBe(0);
  });
});
