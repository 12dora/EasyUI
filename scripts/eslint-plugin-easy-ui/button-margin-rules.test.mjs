/**
 * easy-ui/no-button-negative-margin 单测(eslint RuleTester,跑在 vitest 里)。
 *
 * Button / GuardedButton(及 components 选项登记的包装)的 className 写负外边距(含变体前缀、`!`、任意值、同文件 const)报;
 * 上下单边 `-mt` / `-mb`、正外边距、零值(`-m-0`)、非按钮元素(含 `<Radio.Button>`)、行内链接写法不报;allow 整文件放行。
 * 同文件 const 在 cn() / 模板串 / 三元里也解析;任意值 `ml-[-8px]` 报;只有 EasyUI 命名空间导入的 `<UI.Button>` 算按钮。
 */
import { RuleTester } from "eslint";
import { describe, it } from "vitest";

import { noButtonNegativeMargin } from "./no-button-negative-margin.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: { ecmaVersion: "latest", sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } } },
});

const hit = (token, name = "Button") => ({ messageId: "negativeMargin", data: { name, token } });

tester.run("easy-ui/no-button-negative-margin", noButtonNegativeMargin, {
  valid: [
    `const a = <Button variant="link" inline size="xs">名称</Button>;`,
    `const a = <Button className="ml-2 w-full">x</Button>;`,
    `const a = <Button className="-mt-2 w-full">x</Button>;`,
    `const a = <div className="-mx-4">x</div>;`,
    `const a = <span className="-ml-2"><Button>x</Button></span>;`,
    `let pad = "-ml-2"; const a = <Button className={pad}>x</Button>;`,
    `const a = <Button className={\`-ml-\${n}\`}>x</Button>;`,
    `const a = <Button className="-m-0">x</Button>;`,
    `const a = <Button className="-ml-0 md:-mx-0">x</Button>;`,
    `const a = <Button className="-ml-[0] -mr-[0px] ml-[-0px]">x</Button>;`,
    `const a = <Button className="ml-[8px] m-[4px] -m-[-4px]">x</Button>;`,
    `const ZERO = "-ml-0"; const a = <Button className={cn(ZERO)}>x</Button>;`,
    `import { Radio } from "antd"; const a = <Radio.Button className="-ml-1">x</Radio.Button>;`,
    `import * as Radio from "antd"; const a = <Radio.Button className="-ml-1">x</Radio.Button>;`,
    `const a = <UI.Button className="-ml-1">x</UI.Button>;`,
    `import * as UI from "@easy-enterprise/ui"; const a = <UI.Card className="-ml-1">x</UI.Card>;`,
    `const A = B; const B = A; const a = <Button className={cn(A)}>x</Button>;`,
    `const a = <Button className={cn(missing)}>x</Button>;`,
    { code: `const a = <Button className="-ml-2">x</Button>;`, filename: "src/legacy/old.jsx", options: [{ allow: ["src/legacy/**"] }] },
  ],
  invalid: [
    { code: `const a = <Button variant="link" size="xs" className="-ml-2">x</Button>;`, errors: [hit("-ml-2")] },
    { code: `const a = <Button className="md:-mx-1">x</Button>;`, errors: [hit("md:-mx-1")] },
    { code: `const a = <Button className="!-mr-[3px]">x</Button>;`, errors: [hit("!-mr-[3px]")] },
    { code: `const a = <Button className={cn("w-full", open && "-ms-1")}>x</Button>;`, errors: [hit("-ms-1")] },
    { code: `const a = <Button className={\`\${base} -my-1\`}>x</Button>;`, errors: [hit("-my-1")] },
    { code: `const ALIGN = "-ml-2"; const a = <Button className={ALIGN}>x</Button>;`, errors: [hit("-ml-2")] },
    { code: `const ALIGN = "-ml-2"; const a = <Button className={cn(ALIGN, "w-full")}>x</Button>;`, errors: [hit("-ml-2")] },
    { code: `const ALIGN = "-ml-2"; const a = <Button className={\`\${ALIGN} w-full\`}>x</Button>;`, errors: [hit("-ml-2")] },
    { code: `const ALIGN = "-ml-2"; const a = <Button className={open ? ALIGN : ""}>x</Button>;`, errors: [hit("-ml-2")] },
    { code: `const A = "-ml-2"; const B = \`\${A} w-full\`; const a = <Button className={B}>x</Button>;`, errors: [hit("-ml-2")] },
    { code: `const A = B; const B = "-ml-2"; const a = <Button className={cn(A)}>x</Button>;`, errors: [hit("-ml-2")] },
    { code: `const a = <Button className="ml-[-8px]">x</Button>;`, errors: [hit("ml-[-8px]")] },
    { code: `const a = <Button className="md:mx-[-0.5rem]">x</Button>;`, errors: [hit("md:mx-[-0.5rem]")] },
    { code: `const a = <Button className="!m-[-4px]">x</Button>;`, errors: [hit("!m-[-4px]")] },
    { code: `const a = <Button className="-ml-px">x</Button>;`, errors: [hit("-ml-px")] },
    { code: `import * as UI from "@easy-enterprise/ui"; const a = <UI.Button className="-ml-1">x</UI.Button>;`, errors: [hit("-ml-1")] },
    { code: `const a = <GuardedButton className="-m-1">x</GuardedButton>;`, errors: [hit("-m-1", "GuardedButton")] },
    { code: `const a = <RowAction className="-me-2">x</RowAction>;`, options: [{ components: ["RowAction"] }], errors: [hit("-me-2", "RowAction")] },
  ],
});
