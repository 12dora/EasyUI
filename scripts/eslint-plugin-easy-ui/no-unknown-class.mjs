// easy-ui/no-unknown-class:静态 className 里不存在的类名。
//
// 根因:Tailwind / 库 css 对不认识的类名既不生成样式、也不报任何错 —— `ui-stack-md`(曾经没有)、
// `bg-papper`(@theme 里没这个颜色)、`justify-betwen` 都是「写了没效果、没人发现」。本规则在 lint 时核对:
//   1. `ui-*` / `eui-*`:必须是 EasyUI 随包 css(src/**/*.css)里真有的类 —— 清单从 css 现读,改 css 自动同步;
//   2. 颜色工具(bg / text / border / ring / outline / divide / from / via / to / fill / stroke):颜色名必须在 `@theme`
//      登记(`--color-*`)或是 Tailwind 默认色板 / 颜色关键字;
//   3. 与可枚举的关键字工具类只差一个字符(替换 / 换位 / 内部增删)的疑似拼错,以及常见错写(`flex-column`、`text-centre`)。
//
// 只看静态写死的文本:字符串字面量、模板字符串里完整的 token(紧贴 `${}` 的半截不看)、cn()/clsx() 等的字面量实参。
// 变体前缀(`md:` `hover:` `group-*` `data-[...]` `aria-*`)、`!`、不透明度 `/50`、任意值 `[...]`、`(--var)` 一律放过。
//
// 选项:
//   allow  —— 整文件放行的 glob;
//   css    —— 宿主自己的 css 文件(相对 eslint cwd):其中的 `@theme` 颜色 / 字号 / 字体、`@utility`、类选择器都算已登记;
//   colors —— 额外登记的颜色名(颜色不在 css 的 `@theme` 里、而在 JS 配置里时用);
//   known  —— 额外登记的类名,`foo-*` 表示前缀。
// 单点例外写 `// eslint-disable-next-line easy-ui/no-unknown-class -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";
import { buildRegistry, missingCssFiles } from "./class-registry.mjs";
import { collectCompleteClassText, isClassAttribute, splitClassTokens } from "./class-tokens.mjs";
import { classIssue } from "./unknown-class-match.mjs";

/** 缺失的 css 文件每个进程只报一次(配置错误,不必每个文件重复)。 */
const REPORTED_MISSING = new Set();

const stringList = (description) => ({ type: "array", items: { type: "string" }, uniqueItems: true, description });

export const noUnknownClass = {
  meta: {
    type: "problem",
    docs: { description: "className 里不存在的类:未知的 ui-* / eui-* 库类、@theme 未登记的颜色、拼错的 Tailwind 工具类。" },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          css: stringList("宿主 css 文件(相对 eslint cwd),其中的 @theme / @utility / 类选择器算已登记。"),
          colors: stringList("额外登记的颜色名。"),
          known: stringList("额外登记的类名,`foo-*` 表示前缀。"),
        },
        additionalProperties: false,
      },
    ],
    messages: {
      unknownLibraryClass: "`{{token}}` 不是 EasyUI 提供的类,不会生效{{hint}}。宿主自己的 ui-* 类请在规则选项 css / known 里登记。",
      unknownColor: "`{{token}}`:颜色 `{{name}}` 没有在 @theme 登记,不会生成样式{{hint}}。新颜色请在 @theme 里加 --color-{{name}},或在规则选项 css / colors 里登记。",
      missingCss: "规则选项 css 指向的文件不存在:{{path}}(路径相对 eslint 的 cwd)。其中的 @theme 颜色 / 类没有登记,宿主自己的颜色会被当成拼错。",
      misspelled: "`{{token}}` 不是 Tailwind 工具类,疑似拼错,应为 `{{suggestion}}`。",
    },
  },
  create(context) {
    const options = context.options[0];
    if (isAllowedFile(context, options)) return {};
    const cwd = context.cwd ?? process.cwd();
    const registry = buildRegistry(options, cwd);
    const missing = missingCssFiles(options, cwd).filter((file) => !REPORTED_MISSING.has(file));
    for (const file of missing) REPORTED_MISSING.add(file);
    return {
      Program(node) {
        for (const file of missing) context.report({ node, messageId: "missingCss", data: { path: file } });
      },
      JSXAttribute(node) {
        if (!isClassAttribute(node) || !node.value) return;
        const seen = new Set();
        for (const token of splitClassTokens(collectCompleteClassText(node.value))) {
          if (seen.has(token)) continue;
          seen.add(token);
          const issue = classIssue(token, registry);
          if (issue) context.report({ node, messageId: issue.messageId, data: { ...issue.data, token } });
        }
      },
    };
  },
};
