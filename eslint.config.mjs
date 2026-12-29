// EasyUI 自己吃自己的狗粮:本仓的 eslint config = TypeScript parser + 共享坏味道片段。
//
// 片段(eslint.smells.config.mjs)刻意不带 parser / plugins,所以这里负责两件事:
//   1. `tseslint.configs.base` —— 注册 @typescript-eslint 的 parser 与插件(片段里的
//      `@typescript-eslint/no-explicit-any` 需要它);
//   2. scripts/ 下的 .mjs 用内置 espree 解析(不需要 TS parser)。
//
// 3. 片段最后追加一个豁免块:`easy-ui/*` 对齐类 / 动效类 / 格式化类 / 表格类 / 测试约定类 / 数据加载类 / 刷新遮罩类 / 演示隔离类 / 页头类 / 表单入口类规则只管宿主,EasyUI 的原语本来就要
//    构造卡片表面、定义排版、封装动画库、直接用 Intl、包装 antd Form,在 src/** 上关掉。
//
// 门禁不是"eslint 全绿",而是 `pnpm lint`(= easyui-check-smells)按 .code-smells-baseline.json
// 做棘轮比对。宿主怎么接见 docs/GATES.md。
import tseslint from "typescript-eslint";

import smells, {
  ALIGNMENT_RULES,
  BADGE_RULES,
  CARD_FILTER_RULES,
  DEMO_RULES,
  FIELD_RULES,
  FORM_ENTRY_RULES,
  FORM_SPACING_RULES,
  FORMAT_RULES,
  HEADER_RULES,
  LOADER_RULES,
  MOTION_RULES,
  STALE_RULES,
  TABLE_RULES,
  TEST_ID_RULES,
} from "./eslint.smells.config.mjs";

export default [
  { ignores: ["node_modules/**", "**/*.d.ts"] },
  tseslint.configs.base,
  {
    files: ["**/*.{mjs,cjs,js}"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module" },
  },
  ...smells,
  {
    name: "easyui/own-src-builds-surfaces",
    files: ["src/**"],
    rules: Object.fromEntries(
      [
        ...ALIGNMENT_RULES,
        ...BADGE_RULES,
        ...CARD_FILTER_RULES,
        ...MOTION_RULES,
        ...FORMAT_RULES,
        ...TABLE_RULES,
        ...TEST_ID_RULES,
        ...LOADER_RULES,
        ...STALE_RULES,
        ...DEMO_RULES,
        ...HEADER_RULES,
        ...FIELD_RULES,
        ...FORM_ENTRY_RULES,
        ...FORM_SPACING_RULES,
      ].map((rule) => [rule, "off"]),
    ),
  },
  {
    // 陈列站页面是演示,不跑端到端用例,不强制 data-test-id;其余宿主规则照常生效。
    name: "easyui/gallery-demo-pages",
    files: ["gallery/src/pages/**"],
    rules: Object.fromEntries(TEST_ID_RULES.map((rule) => [rule, "off"])),
  },
  {
    // 陈列站与本仓脚本不是宿主应用:陈列站的 `../demo` 是演示框架而非演示数据,没有正式包可泄漏。
    name: "easyui/no-demo-bundle",
    files: ["gallery/**", "scripts/**"],
    rules: Object.fromEntries(DEMO_RULES.map((rule) => [rule, "off"])),
  },
];
