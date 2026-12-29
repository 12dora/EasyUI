/**
 * easy-ui/demo-import-guard 单测(eslint RuleTester,跑在 vitest 里)。
 *
 * 用例覆盖有守护与无守护的动态 import 写法:行内环境变量守护的 loadDemoServer / DemoRoleSwitch 必须通过;
 * 导入常量当守护的 `DEMO_MODE ? dynamic(() => import("./demo-role-switch"))`、无守护的 `await import("./demo/server")` 必须报。
 */
import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "eslint";
import { describe, it } from "vitest";

import { demoImportGuard } from "./demo-import-guard.mjs";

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

const unguarded = (source) => ({ messageId: "unguardedDemoImport", data: { source, env: "NEXT_PUBLIC_DEMO_MODE" } });
const staticImport = (source) => ({ messageId: "staticDemoImport", data: { source, env: "NEXT_PUBLIC_DEMO_MODE" } });
const GUARD = `process.env.NEXT_PUBLIC_DEMO_MODE === "true"`;

tester.run("easy-ui/demo-import-guard", demoImportGuard, {
  valid: [
    // 行内环境变量守护的动态导入
    `const loadDemoServer = ${GUARD} ? () => import("./demo/server") : null;`,
    `const loadDemoAttachments = ${GUARD} ? () => import("../demo/data/attachments") : null;`,
    `const Switch = ${GUARD}
       ? dynamic(() => import("./demo-role-switch").then((mod) => mod.DemoRoleSwitch), { ssr: false })
       : null;`,
    // if / && / 两侧顺序 / 方括号取值 / 与别的条件 && 在一起 / 嵌套函数
    `if (${GUARD}) { await import("./demo/server"); }`,
    `${GUARD} && import("./demo/server");`,
    `const load = "true" === process.env.NEXT_PUBLIC_DEMO_MODE ? () => import("./demo/server") : null;`,
    `const load = process.env["NEXT_PUBLIC_DEMO_MODE"] === "true" ? () => import("./demo/server") : null;`,
    `if (ready && ${GUARD}) { load = () => import("./demo/server"); }`,
    `if (${GUARD}) { const load = async () => (await import("./demo/server")).demoServer; }`,
    // 不是演示路径 / 动态说明符追不到 / 包说明符
    `const load = () => import("./orders/server");`,
    `const load = () => import(path);`,
    "const load = () => import(`./demo/${name}`);",
    `const load = () => import("@easy-enterprise/ui/demo");`,
    // 静态导入:开关类小模块、类型引入、演示文件之间
    `import { DEMO_MODE } from "./demo/mode";`,
    `import { DEMO_TODAY } from "../lib/demo/clock";`,
    { code: `import { demoServer } from "./server";\nexport const x = import("./data/orders");`, filename: "lib/demo/routes.ts" },
    { code: `import { Switch } from "./demo/parts";`, filename: "components/demo-role-switch.tsx" },
    // allow / envNames / patterns / staticAllow
    { code: `import("./demo/server");`, filename: "scripts/seed.ts", options: [{ allow: ["scripts/**"] }] },
    { code: `const load = process.env.NEXT_PUBLIC_SHOWCASE === "true" ? () => import("./demo/server") : null;`, options: [{ envNames: ["NEXT_PUBLIC_SHOWCASE"] }] },
    { code: `import("./demo/server");`, options: [{ patterns: ["(^|/)fixtures/"] }] },
    { code: `import { seed } from "./demo/seed";`, options: [{ staticAllow: ["demo/seed$"] }] },
    // 别名未登记的前缀按包说明符处理
    `const load = () => import("#/lib/demo/server");`,
    { code: `const load = () => import("@other/demo/server");`, options: [{ localPrefixes: ["@app/"] }] },
  ],
  invalid: [
    // 导入的常量当守护
    {
      code: `const Switch = DEMO_MODE ? dynamic(() => import("./demo-role-switch").then((mod) => mod.BlankDemoRoleSwitch), { ssr: false }) : null;`,
      errors: [unguarded("./demo-role-switch")],
    },
    // 完全无守护
    {
      code: `async function demoFetch(path, init) { const { demoServer } = await import("./demo/server"); return demoServer.fetch(path, init); }`,
      errors: [unguarded("./demo/server")],
    },
    { code: `if (DEMO_MODE) { import("./demo/server"); }`, errors: [unguarded("./demo/server")] },
    { code: `const load = () => import("../demo/data/attachments");`, errors: [unguarded("../demo/data/attachments")] },
    { code: "const load = () => import(`./demo/server`);", errors: [unguarded("./demo/server")] },
    { code: `const load = () => import("@/lib/demo/server");`, errors: [unguarded("@/lib/demo/server")] },
    // 守护不合格:没有 === "true"、经函数包装、取反、写在 else 分支、换了变量名、常量别名、|| 、守护在条件内部
    { code: `const load = process.env.NEXT_PUBLIC_DEMO_MODE ? () => import("./demo/server") : null;`, errors: [unguarded("./demo/server")] },
    { code: `const load = isDemoMode(process.env.NEXT_PUBLIC_DEMO_MODE) ? () => import("./demo/server") : null;`, errors: [unguarded("./demo/server")] },
    { code: `const load = process.env.NEXT_PUBLIC_DEMO_MODE !== "true" ? null : () => import("./demo/server");`, errors: [unguarded("./demo/server")] },
    { code: `const load = process.env.NEXT_PUBLIC_OTHER === "true" ? () => import("./demo/server") : null;`, errors: [unguarded("./demo/server")] },
    { code: `const on = ${GUARD}; const load = on ? () => import("./demo/server") : null;`, errors: [unguarded("./demo/server")] },
    { code: `const load = ${GUARD} ? null : () => import("./demo/server");`, errors: [unguarded("./demo/server")] },
    { code: `${GUARD} || import("./demo/server");`, errors: [unguarded("./demo/server")] },
    { code: `if (import("./demo/server") && ${GUARD}) {}`, errors: [unguarded("./demo/server")] },
    // 静态导入
    { code: `import { demoServer } from "./demo/server";`, errors: [staticImport("./demo/server")] },
    { code: `import "./demo/seed";`, errors: [staticImport("./demo/seed")] },
    { code: `export { demoServer } from "../demo/server";`, errors: [staticImport("../demo/server")] },
    { code: `export * from "./demo-data";`, errors: [staticImport("./demo-data")] },
    // 选项
    {
      code: `const load = ${GUARD} ? () => import("./demo/server") : null;`,
      options: [{ envNames: ["NEXT_PUBLIC_SHOWCASE"] }],
      errors: [{ messageId: "unguardedDemoImport", data: { source: "./demo/server", env: "NEXT_PUBLIC_SHOWCASE" } }],
    },
    { code: `import("./fixtures/orders");`, options: [{ patterns: ["(^|/)fixtures/"] }], errors: [unguarded("./fixtures/orders")] },
    // localPrefixes:宿主 tsconfig 别名(追加到内置前缀,`./` 仍然有效)
    { code: `const load = () => import("@app/lib/demo/server");`, options: [{ localPrefixes: ["@app/", "#/"] }], errors: [unguarded("@app/lib/demo/server")] },
    { code: `const load = () => import("#/lib/demo/server");`, options: [{ localPrefixes: ["@app/", "#/"] }], errors: [unguarded("#/lib/demo/server")] },
    { code: `import { demoServer } from "#/lib/demo/server";`, options: [{ localPrefixes: ["#/"] }], errors: [staticImport("#/lib/demo/server")] },
    { code: `const load = () => import("./demo/server");`, options: [{ localPrefixes: ["#/"] }], errors: [unguarded("./demo/server")] },
    // staticAllow 替换默认:demo/mode 不再放行
    { code: `import { DEMO_MODE } from "./demo/mode";`, options: [{ staticAllow: [] }], errors: [staticImport("./demo/mode")] },
  ],
});

tsTester.run("easy-ui/demo-import-guard (ts)", demoImportGuard, {
  valid: [
    `type Server = typeof import("./demo/server");`,
    `import type { DemoServer } from "./demo/server";`,
    `import { type DemoServer } from "./demo/server";`,
    `export type { DemoServer } from "./demo/server";`,
    `const load = ${GUARD} ? () => import("./demo/server") as Promise<{ demoServer: unknown }> : null;`,
  ],
  invalid: [
    { code: `const load = () => import("./demo/server") as Promise<unknown>;`, errors: [unguarded("./demo/server")] },
    { code: `import { demoServer } from "./demo/server";`, errors: [staticImport("./demo/server")] },
  ],
});
