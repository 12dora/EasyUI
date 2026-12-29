/**
 * easy-ui 浮层层级类规则单测(eslint RuleTester,跑在 vitest 里)。
 *
 * require-antd-modal-destroy:从 antd 具名引入(含别名)的 Modal / Drawer 缺 destroyOnHidden
 * 或写成 {false} 时报;写了、带展开属性、同名但非 antd 的组件(库的 Dialog、宿主自己的 Modal)不报;allow 整文件放行,测试文件内置放行。
 */
import { RuleTester } from "eslint";
import { describe, it } from "vitest";

import { requireAntdModalDestroy } from "./require-antd-modal-destroy.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: { ecmaVersion: "latest", sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } } },
});

const missing = (name) => ({ messageId: "missing", data: { name } });

tester.run("easy-ui/require-antd-modal-destroy", requireAntdModalDestroy, {
  valid: [
    `import { Modal } from "antd"; const a = <Modal open destroyOnHidden />;`,
    `import { Drawer } from "antd"; const a = <Drawer open destroyOnHidden={true} />;`,
    `import { Modal } from "antd"; const a = <Modal {...props} />;`,
    // 同名但不是 antd 的组件
    `import { Modal } from "./my-modal"; const a = <Modal open />;`,
    `import { Dialog } from "@easy-enterprise/ui"; const a = <Dialog open />;`,
    `import { Select } from "antd"; const a = <Select />;`,
    { code: `import { Modal } from "antd"; const a = <Modal open />;`, filename: "src/legacy/old.jsx", options: [{ allow: ["src/legacy/**"] }] },
    // 测试文件内置放行
    { code: `import { Modal } from "antd"; const a = <Modal open />;`, filename: "src/a.behavior.test.jsx" },
  ],
  invalid: [
    { code: `import { Modal } from "antd"; const a = <Modal open />;`, errors: [missing("Modal")] },
    { code: `import { Drawer } from "antd"; const a = <Drawer open>x</Drawer>;`, errors: [missing("Drawer")] },
    { code: `import { Modal } from "antd"; const a = <Modal open destroyOnHidden={false} />;`, errors: [missing("Modal")] },
    { code: `import { Modal as AntModal } from "antd"; const a = <AntModal open />;`, errors: [missing("Modal")] },
  ],
});
