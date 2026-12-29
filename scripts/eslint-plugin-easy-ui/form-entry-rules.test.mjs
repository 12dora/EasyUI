/**
 * easy-ui/no-direct-antd-form 单测(eslint RuleTester,跑在 vitest 里)。
 *
 * 从 antd 具名引入 Form(含别名、只用 Form.Item)、再导出(含 `export *`、form 子路径的 default)、antd/es|lib/form 默认引入、
 * antd 命名空间 / 默认引入后的 `X.Form` 与 `const { Form } = X` 报;
 * EasyUI 表单入口、只引类型、antd 的其它组件、非 antd 的同名成员不报;allow 整文件放行。
 * 接线:宿主 .tsx / .ts 上是 error,EasyUI 自己的 src(表单入口本身)上关掉,已进 recommended。
 */
import { fileURLToPath } from "node:url";

import tsParser from "@typescript-eslint/parser";
import { ESLint, RuleTester } from "eslint";
import { describe, expect, it } from "vitest";

import smells, { FORM_ENTRY_RULES } from "../../eslint.smells.config.mjs";
import { easyUiPlugin } from "./index.mjs";
import { noDirectAntdForm } from "./no-direct-antd-form.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: { ecmaVersion: "latest", sourceType: "module", parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
});

const hit = (source = "antd") => ({ messageId: "directForm", data: { source } });

tester.run("easy-ui/no-direct-antd-form", noDirectAntdForm, {
  valid: [
    `import { Form, FormField } from "@easy-enterprise/ui/antd/form-field";`,
    `import { Form } from "@easy-enterprise/ui/antd"; const a = <Form.Item name="x" />;`,
    `import { Input, Select } from "antd";`,
    `import type { Form } from "antd";`,
    `import { type Form, type FormInstance } from "antd";`,
    `import type { FormInstance } from "antd/es/form";`,
    `export type { FormProps } from "antd";`,
    `import { Form } from "./local-form"; const a = <Form />;`,
    `import * as antd from "antd"; const a = antd.Input;`,
    `const antd = { Form: 1 }; const a = antd.Form;`,
    `import * as antd from "antd"; const a = antd["Form"];`,
    `import * as antd from "antd"; const { Input } = antd;`,
    `const antd = { Form: 1 }; const { Form } = antd;`,
    `export * as antd from "antd";`,
    `export type * from "antd";`,
    `export * from "@easy-enterprise/ui/antd/form-field";`,
    `export { default as Input } from "antd/es/input";`,
    `export type { FormInstance } from "antd/es/form";`,
    { code: `import { Form } from "antd";`, filename: "src/legacy/old.tsx", options: [{ allow: ["src/legacy/**"] }] },
  ],
  invalid: [
    { code: `import { Form } from "antd";`, errors: [hit()] },
    { code: `import { Button, Form as AntForm } from "antd"; const a = <AntForm.Item />;`, errors: [hit()] },
    { code: `import { Form, type FormInstance } from "antd"; const [form] = Form.useForm();`, errors: [hit()] },
    { code: `export { Form } from "antd";`, errors: [hit()] },
    { code: `import Form from "antd/es/form";`, errors: [hit("antd/es/form")] },
    { code: `import Form from "antd/lib/form";`, errors: [hit("antd/lib/form")] },
    { code: `import * as antd from "antd"; const [form] = antd.Form.useForm();`, errors: [hit()] },
    { code: `import antd from "antd"; const a = <antd.Form.Item />;`, errors: [hit()] },
    { code: `export * from "antd";`, errors: [hit()] },
    { code: `export { default as Form } from "antd/es/form";`, errors: [hit("antd/es/form")] },
    { code: `export { default } from "antd/lib/form";`, errors: [hit("antd/lib/form")] },
    { code: `import * as antd from "antd"; const { Form } = antd;`, errors: [hit()] },
    { code: `import antd from "antd"; const { Button, Form: AntForm } = antd;`, errors: [hit()] },
  ],
});

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));

async function severity(rel, overrideConfig) {
  const eslint = overrideConfig ? new ESLint({ cwd: REPO_ROOT, overrideConfigFile: true, overrideConfig }) : new ESLint({ cwd: REPO_ROOT });
  const config = await eslint.calculateConfigForFile(rel);
  return config.rules?.[FORM_ENTRY_RULES[0]]?.[0];
}

describe("easy-ui/no-direct-antd-form 接线", () => {
  it("宿主 .tsx / .ts 上是 error,EasyUI 自己的 src 上关掉,已进 recommended", async () => {
    const block = smells.filter((item) => item.name === "easyui/smells/form-entry");
    expect(block).toHaveLength(1);
    expect(await severity("app/orders/page.tsx", block)).toBe(2);
    expect(await severity("lib/use-order-form.ts", block)).toBe(2);
    expect(await severity("src/antd/form-overlay.tsx")).toBe(0);
    expect(easyUiPlugin.configs.recommended.rules[FORM_ENTRY_RULES[0]]).toBe("error");
  });
});
