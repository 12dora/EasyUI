// easy-ui/no-hardcoded-locale-path:宿主把语言前缀写死在路径里。
//
// `"/zh-CN/orders"`、`` `/en/orders/${id}` ``、`<Link href="/en/x">` 把 locale 焊死:换默认语言、
// 加语言、或语言前缀策略(always / as-needed)变了,要全站 grep 改。统一用
// `localeHref(locale, path)`(`@easy-enterprise/ui/url`),前缀策略只在一处决定。
// 命中:字符串字面量、模板字面量的第一段、JSX 属性字符串,值以 `/<locale>` 开头且后面紧跟
// `/`、`?`、`#` 或结束(`/english`、`/en-gb-x` 不算)。import / export 的模块路径与 require() 不管。
// 模板串 `/en${x}` 这类 locale 后面直接接表达式的,无法判断是不是 `/english…`,放行。
//
// 选项:
//   locales —— 要盯的语言前缀,默认 ["zh-CN", "en", "en-US", "zh-TW"];
//   allow   —— 整文件放行的 glob。**默认放行测试文件**(DEFAULT_ALLOW:`**/*.test.*`、`**/*.spec.*`、
//              `**/e2e/**`、`**/tests/**`),因为测试本来就要导航到具体 URL;显式传 `allow`
//              会整体替换这份默认,传 `allow: []` 则连测试也检查。
// 单点例外写 `// eslint-disable-next-line easy-ui/no-hardcoded-locale-path -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

export const DEFAULT_LOCALES = ["zh-CN", "en", "en-US", "zh-TW"];
export const DEFAULT_ALLOW = ["**/*.test.*", "**/*.spec.*", "**/e2e/**", "**/tests/**"];

const REGEXP_SPECIALS = /[.*+?^${}()|[\]\\/-]/g;

/** locale 列表 -> 匹配 `/<locale>` 且其后为 `/ ? #` 或结束的正则;捕获组 1 = locale。 */
export function localePathPattern(locales) {
  if (locales.length === 0) return undefined;
  const alternatives = locales.map((locale) => locale.replace(REGEXP_SPECIALS, "\\$&")).join("|");
  return new RegExp(`^/(${alternatives})(?=[/?#]|$)`);
}

/** 是不是 import / export 的模块路径、动态 import() 或 require() 的实参。 */
/** 以 `source` 指向模块名的语句 / 表达式。 */
const SOURCE_PARENTS = new Set(["ImportDeclaration", "ExportAllDeclaration", "ExportNamedDeclaration", "ImportExpression"]);
/** 整个节点都只是模块引用的 TS 语法。 */
const MODULE_REFERENCE_PARENTS = new Set(["TSExternalModuleReference", "TSImportType"]);

function isRequireArgument(parent, node) {
  return parent.type === "CallExpression" && parent.callee.type === "Identifier" && parent.callee.name === "require" && parent.arguments[0] === node;
}

function isModuleSpecifier(node) {
  // `import("x").T` 类型:实参被 TSLiteralType 包了一层。
  const parent = node.parent?.type === "TSLiteralType" ? node.parent.parent : node.parent;
  if (!parent) return false;
  if (SOURCE_PARENTS.has(parent.type)) return parent.source === node;
  if (MODULE_REFERENCE_PARENTS.has(parent.type)) return true;
  return isRequireArgument(parent, node);
}

export const noHardcodedLocalePath = {
  meta: {
    type: "suggestion",
    docs: { description: "宿主不要把 /zh-CN、/en 等语言前缀写死在路径里,用 localeHref(locale, path)。" },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          locales: {
            type: "array",
            items: { type: "string" },
            uniqueItems: true,
            description: "要盯的语言前缀,默认 [\"zh-CN\", \"en\", \"en-US\", \"zh-TW\"]。",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      hardcodedLocale:
        "路径写死了语言前缀 `/{{locale}}`:改用 localeHref(locale, path)(@easy-enterprise/ui/url),前缀策略只在一处决定。",
    },
  },
  create(context) {
    const options = context.options[0];
    if (isAllowedFile(context, { allow: options?.allow ?? DEFAULT_ALLOW })) return {};
    const pattern = localePathPattern(options?.locales ?? DEFAULT_LOCALES);
    if (!pattern) return {};
    const check = (node, text) => {
      const match = typeof text === "string" ? pattern.exec(text) : null;
      if (match) context.report({ node, messageId: "hardcodedLocale", data: { locale: match[1] } });
    };
    return {
      Literal(node) {
        if (typeof node.value === "string" && !isModuleSpecifier(node)) check(node, node.value);
      },
      TemplateLiteral(node) {
        const [first] = node.quasis;
        if (!first) return;
        // locale 后面直接接 `${}` 时无法确定边界(可能是 /english…),只在整段就是 locale 前缀+分隔符、
        // 或模板只有一段时判定。
        const text = first.value.cooked;
        const onlyQuasi = node.quasis.length === 1;
        if (typeof text !== "string") return;
        const match = pattern.exec(text);
        if (match && (onlyQuasi || text.length > match[0].length)) check(node, text);
      },
    };
  },
};
