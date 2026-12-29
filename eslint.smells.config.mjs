// EasyUI 共享「代码坏味道」门禁规则片段(flat config fragment)。
//
// 这份 config **不做任何 parser 假设**:没有 languageOptions、没有 plugins 注册、没有
// ignores。宿主把自己的 base config(Next / typescript-eslint / …)放在前面,再把它展开
// 在后面,于是 parser、globals、ignore 名单全部沿用宿主的既有口径:
//
//     import base from "./eslint.config.base.mjs";
//     import smells from "@easy-enterprise/ui/eslint-smells";
//     export default [...base, ...smells];
//
// 唯一的前置条件:数组里必须有人注册过 `@typescript-eslint` 插件(`next/typescript`、
// `typescript-eslint` 的任一 configs、或手写 `plugins` 都算),因为下面用了
// `@typescript-eslint/no-explicit-any`。本片段刻意不自己注册:flat config 里同名插件被两个
// 不同实例注册会直接抛 "Cannot redefine plugin",而宿主几乎一定已经注册过了。
//
// 例外:本片段自己注册了 EasyUI 的 `easy-ui` 插件(对齐类规则,见
// scripts/eslint-plugin-easy-ui/)、动效类规则(直引动画库 / 页面容器 key / 动画化布局属性)与格式化 / 语言路径类规则(手写 toLocaleString / Intl / dayjs().format、写死 /zh-CN 前缀)与表格类规则(数值列 render 里放 Badge)与测试约定类规则(可交互元素缺 data-test-id)与数据加载类规则(加载函数没透传 signal)、刷新遮罩类规则(手写变淡禁点遮罩、旋转器 + 半透明遮罩)、演示隔离类规则(演示代码无守护进包)与页头类规则(页头塞进单据要素)。它只有这一个注册点,同一模块实例,不会撞名。
//
// 阈值全部导出为常量,要在文档 / 测试里引用数字请 import,不要抄字面量。
// 门禁怎么跑见 docs/GATES.md;基线棘轮由 `easyui-check-smells` 负责。

import {
  ALIGNMENT_RULES,
  BADGE_RULES,
  CARD_FILTER_RULES,
  CLASS_RULES,
  DEMO_RULES,
  FIELD_RULES,
  FORM_ENTRY_RULES,
  FORM_SPACING_RULES,
  FORMAT_RULES,
  HEADER_RULES,
  LAYER_RULES,
  LOADER_RULES,
  MOTION_RULES,
  PLUGIN_NAME,
  STALE_RULES,
  TABLE_COLUMN_RULES,
  TABLE_JSX_RULES,
  TABLE_RULES,
  TEST_ID_RULES,
  easyUiPlugin,
} from "./scripts/eslint-plugin-easy-ui/index.mjs";

export { ALIGNMENT_RULES, DEMO_RULES, FORMAT_RULES, HEADER_RULES, LOADER_RULES, MOTION_RULES, STALE_RULES, TABLE_RULES, TEST_ID_RULES };
export { TABLE_COLUMN_RULES, TABLE_JSX_RULES };
export { FIELD_RULES };
export { FORM_SPACING_RULES };
export { BADGE_RULES };
export { CARD_FILTER_RULES };
export { CLASS_RULES };
export { LAYER_RULES };
export { FORM_ENTRY_RULES };

/** 圈复杂度上限。与后端 ruff 的 [tool.ruff.lint.mccabe] max-complexity 对齐。 */
export const MAX_COMPLEXITY = 10;
/** 单函数行数上限(.ts / .mjs 等纯逻辑文件)。 */
export const MAX_LINES_TS = 80;
/** 单函数行数上限(.tsx / .jsx):JSX 会把同一件事摊成更多行,所以放宽到 120。 */
export const MAX_LINES_TSX = 120;
/** 单文件行数上限(eslint 口径,跳过空行与注释)。 */
export const MAX_LINES_FILE = 500;
/** 块嵌套深度上限。 */
export const MAX_DEPTH = 4;
/** 函数形参个数上限(超过就该收进一个对象参数)。 */
export const MAX_PARAMS = 5;
/** 回调嵌套层数上限。测试文件豁免(describe / it / beforeEach 天生就是嵌套回调)。 */
export const MAX_NESTED_CALLBACKS = 3;
/** `no-warning-comments` 盯的词:欠账要进 issue,不许留在代码里。 */
export const WARNING_COMMENT_TERMS = ["todo", "fixme", "xxx", "hack"];

/** 测试文件 glob:回调嵌套上限在这里豁免。 */
export const TEST_FILE_PATTERNS = ["**/*.test.*", "**/tests/**"];
/** 脚本目录 glob:`no-console` 在这里豁免(CLI 就是靠 stdout 说话的)。 */
export const SCRIPT_FILE_PATTERNS = ["scripts/**", "**/scripts/**"];

const lengthOptions = (max) => ({ max, skipBlankLines: true, skipComments: true, IIFEs: true });

const SHARED_RULES = {
  "max-lines": ["error", { max: MAX_LINES_FILE, skipBlankLines: true, skipComments: true }],
  "max-depth": ["error", { max: MAX_DEPTH }],
  "max-params": ["error", { max: MAX_PARAMS }],
  "max-nested-callbacks": ["error", { max: MAX_NESTED_CALLBACKS }],
  "no-console": "error",
  "no-warning-comments": ["error", { terms: WARNING_COMMENT_TERMS, location: "anywhere" }],
};

/** 规则片段。顺序有意义:后面的对象覆盖前面的,两个豁免块必须留在最后。 */
export const smellsConfig = [
  {
    name: "easyui/smells/logic",
    files: ["**/*.{ts,mts,cts,js,mjs,cjs}"],
    rules: {
      ...SHARED_RULES,
      complexity: ["error", { max: MAX_COMPLEXITY }],
      "max-lines-per-function": ["error", lengthOptions(MAX_LINES_TS)],
    },
  },
  {
    name: "easyui/smells/jsx",
    files: ["**/*.{tsx,jsx}"],
    rules: {
      ...SHARED_RULES,
      complexity: ["error", { max: MAX_COMPLEXITY }],
      "max-lines-per-function": ["error", lengthOptions(MAX_LINES_TSX)],
    },
  },
  {
    // 对齐类规则:宿主手写卡片表面、任意像素字号 / 微调。只有 JSX 才有 className。
    // EasyUI 自己的 src 在本仓 eslint.config.mjs 里关掉(原语本来就要构造表面)。
    name: "easyui/smells/alignment",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(ALIGNMENT_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 动效类规则:宿主直引动画库、页面容器挂 key、动画化布局属性。第一条也要管 .ts(hooks / 工具里的 import),
    // 所以文件范围比对齐类宽。单点例外写 `// eslint-disable-next-line easy-ui/<规则> -- <理由>`,理由必填;
    // 整文件放行用规则 options `{ allow: [glob] }`。EasyUI 自己的 src 在本仓 eslint.config.mjs 里关掉。
    name: "easyui/smells/motion",
    files: ["**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(MOTION_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 格式化 / 语言路径类规则:日期数字格式化统一走 @easy-enterprise/ui/format,站内链接统一走 localeHref。
    // no-hardcoded-locale-path 默认放行测试文件(测试要导航到具体 URL),见其 options 说明。
    // 单点例外 / 整文件 allow 口径同动效类;EasyUI 自己的 src(内部本来就要用 Intl)在本仓 eslint.config.mjs 里关掉。
    name: "easyui/smells/format",
    files: ["**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(FORMAT_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 表格类规则:数值列只放数字,状态放独立的状态列(StatusBadge)。只有 JSX 才有 Badge 元素。
    // 单点例外 / 整文件 allow 口径同动效类;EasyUI 自己的 src 在本仓 eslint.config.mjs 里关掉。
    name: "easyui/smells/table",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(TABLE_JSX_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 表格列定义类规则 no-cell-padding-style(0.87):列的 onCell / onHeaderCell 不返回水平 padding 内联样式,
    // 收窄格子用表格的 cellPaddingInline。列定义常写在 .ts 文件里(`columns.ts`),所以文件范围同动效类。
    // 单点例外 / 整文件 allow 口径同动效类;EasyUI 自己的 src 在本仓 eslint.config.mjs 里关掉。
    name: "easyui/smells/table-columns",
    files: ["**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(TABLE_COLUMN_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 测试约定类规则:宿主的可交互元素(button / a[href] / 表单控件 / role=button / EasyUI 按钮)必须带 data-test-id 或 testId;
    // next/link 与宿主 Link 把属性原样落到 DOM,testId 不生效,须写 data-test-id 或改用库的 RouterLink。
    // 测试 / 故事文件规则内置放行;只有 JSX 才有元素。单点例外 / 整文件 allow 口径同动效类;EasyUI 自己的 src 在本仓关掉。
    name: "easyui/smells/test-id",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(TEST_ID_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 数据加载类规则:useAsyncData / useLongTask().start 的加载函数必须把 signal 透传给请求(取消 + 不并入写前的在途 GET)。
    // 加载函数多写在 .ts 的 hook 里,所以文件范围同动效类;测试文件规则内置放行(ignoreTests)。
    // 单点例外 / 整文件 allow 口径同动效类;EasyUI 自己的 src 在本仓 eslint.config.mjs 里关掉。
    name: "easyui/smells/loader",
    files: ["**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(LOADER_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 刷新遮罩类规则:同一元素上 inert / aria-busy + pointer-events-none + opacity-* 的手写遮罩、以及绝对定位铺满 + 半透明背景 + 里面放旋转器的刷新层,改用 KeepPreviousFrame。只有 JSX 才有元素。
    // 单点例外 / 整文件 allow 口径同动效类;EasyUI 自己的 src(原语本身)在本仓 eslint.config.mjs 里关掉。
    name: "easyui/smells/stale",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(STALE_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 演示隔离类规则:演示代码(demo/ 目录、demo-* 文件)的动态 import 必须被就地的 process.env.NEXT_PUBLIC_DEMO_MODE === "true" 守护,
    // 非演示文件不得静态引入演示模块。.ts 里的请求层 / 适配器是重灾区,文件范围同动效类。
    name: "easyui/smells/demo",
    files: ["**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(DEMO_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 页头类规则:PageHeader 的 meta / status / dataAsOf 只放约定的内容(页头只有标题、状态、数据截至、动作)。只有 JSX 才有元素。
    name: "easyui/smells/header",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(HEADER_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 字段说明类规则:解释性文字放 Field `help`(标签后的 ?);hint 只放格式 / 单位短提示,控件下方不另写小字说明。只有 JSX 才有元素。
    // 宿主自封装的字段组件(根元素是 Field 的组件;或声明前写 `/** @easyui-field */`)自动按 Field 处理,不必在配置里登记(见 scripts/eslint-plugin-easy-ui/field-detection.mjs)。
    // 单点例外写 `// eslint-disable-next-line easy-ui/field-help-text -- <理由>`,理由必填;整文件 allow 口径同动效类。
    name: "easyui/smells/field",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(FIELD_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 表单间距类规则:Field 之间由 FormGrid / FormLayout / FormSection 给,模板区块之间由模板给,全部读 --ui-gap-* 刻度;
    // 在这些位置手写 space-y / gap / mt / mb / my / py 报错。非表单自定义布局不管。只有 JSX 才有元素。
    // 宿主的字段包装组件同样自动识别(同 field 块),不必登记。
    // 单点例外写 `// eslint-disable-next-line easy-ui/no-adhoc-form-spacing -- <理由>`,理由必填;整文件 allow 口径同动效类。
    name: "easyui/smells/form-spacing",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(FORM_SPACING_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 徽标类规则:徽标只表达状态、计数、异常 —— 文字短(约 6 个汉字)、跟在文字旁、只进状态列、一行 / 一张卡片最多 3 枚。只有 JSX 才有元素。
    // 测试 / 故事文件规则内置放行;单点例外写 `// eslint-disable-next-line easy-ui/badge-usage -- <理由>`,理由必填;整文件 allow 口径同动效类。
    name: "easyui/smells/badge",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(BADGE_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 卡片内联筛选规则:带 CardHeader 的 Card 内,禁止把 FilterBar / SegmentedToggle / FilterToggleChip(或宿主筛选包装组件)
    // 作为 CardBody / CardInset 的首个子节点单独占一行 —— 应放到 CardHeader toolbar,与标题同行。
    name: "easyui/smells/card-filter",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(CARD_FILTER_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 类名存在性规则:静态 className 里不存在的类 —— 未知的 ui-* / eui-* 库类(清单从 EasyUI 随包 css 现读)、@theme 未登记的颜色(`bg-papper`)、
    // 拼错的 Tailwind 工具类(`justify-betwen`)。这些类 Tailwind / css 不认识也不报错,写了就是静默失效。只有 JSX 才有 className。
    // 宿主自己的 @theme 颜色 / 字号 / 类选择器放在宿主 css 里时,用规则选项 `css: ["app/globals.css"]` 登记(另有 `colors` / `known` / `allow`);
    // 同组的 no-button-negative-margin:Button 的 className 写负外边距(`-m` / `-mx` / `-my` / `-ml` / `-mr` / `-ms` / `-me`)—— 按钮伸出省略格子,悬停底色 / 焦点环被裁;链接文字对齐列头用 `variant="link" inline`。
    // EasyUI 自己的 src 同样受检(库代码也不许写不存在的类)。单点例外写 `// eslint-disable-next-line easy-ui/<规则> -- <理由>`,理由必填。
    name: "easyui/smells/class",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(CLASS_RULES.map((rule) => [rule, "error"])),
  },
  {
    name: "easyui/smells/layer",
    files: ["**/*.{tsx,jsx}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(LAYER_RULES.map((rule) => [rule, "error"])),
  },
  {
    // 表单入口类规则:宿主不直接从 antd 引入 Form(含只用 Form.Item / Form.useForm),改从 @easy-enterprise/ui/antd/form-field 引入,
    // 库级表单默认值(不弹浏览器输入历史)才生效。hooks / 工具里同样会引 Form,文件范围同动效类。
    // 单点例外 / 整文件 allow 口径同动效类;EasyUI 自己的 src(表单入口本身)在本仓 eslint.config.mjs 里关掉。
    name: "easyui/smells/form-entry",
    files: ["**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}"],
    plugins: { [PLUGIN_NAME]: easyUiPlugin },
    rules: Object.fromEntries(FORM_ENTRY_RULES.map((rule) => [rule, "error"])),
  },
  {
    // `any` 只在 TypeScript 文件里有意义;.mjs / .js 走不到这条规则,也就不需要插件。
    name: "easyui/smells/typescript",
    files: ["**/*.{ts,mts,cts,tsx}"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    name: "easyui/smells/tests-exempt",
    files: TEST_FILE_PATTERNS,
    rules: {
      "max-nested-callbacks": "off",
    },
  },
  {
    name: "easyui/smells/scripts-exempt",
    files: SCRIPT_FILE_PATTERNS,
    rules: {
      "no-console": "off",
    },
  },
];

export default smellsConfig;
