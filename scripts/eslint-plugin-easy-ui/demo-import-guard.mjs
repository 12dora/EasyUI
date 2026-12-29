// easy-ui/demo-import-guard:演示代码(`demo/` 目录、`demo-*` 文件)不能无守护地进入正式包。
//
// 坑:`const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true"` 从别的模块导入后,Turbopack / webpack
// 不会跨模块折叠它,`if (DEMO_MODE) import("./demo/server")` 在正式构建里照样产出演示 chunk(演示数据随包下发)。
// 只有在调用点就地写字面量比较,打包器才会把整段分支删掉:
//   const loadDemoServer = process.env.NEXT_PUBLIC_DEMO_MODE === "true" ? () => import("./demo/server") : null;
// 命中:
//   · 动态 `import()`(含 `dynamic(() => import(…))`、`.then(…)` 链、`await import(…)`)的字面量说明符命中演示路径,
//     且外层没有行内 `process.env.<NAME> === "true"` 守护(IfStatement / 三元的 consequent,或 `&&` 的右侧);
//   · 非演示文件里的静态 `import … from "./demo/…"`(含 `export … from`),会把演示模块拉进主 chunk
//     (`import type` 不产生运行时依赖,放行)。
// 只看相对路径与宿主自己的别名(默认 `@/`、`~/`,其它如 `@app/`、`#/` 用 localPrefixes 追加):
// `@easy-enterprise/ui/demo` 这类包说明符是依赖不是宿主的演示目录。
//
// 选项:
//   patterns    —— 演示路径的正则源码列表,**替换**默认(`(^|/)demo(/|$)`、`(^|/)demo-`),同时用于判断"本文件是不是演示文件";
//   envNames    —— 守护用的环境变量名,**替换**默认 ["NEXT_PUBLIC_DEMO_MODE"];
//   localPrefixes —— 宿主 tsconfig paths 别名前缀(如 ["@app/", "#/"]),**追加**到内置的 `./` `../` `@/` `~/` `/`;
//   staticAllow —— 允许静态导入的说明符正则,**替换**默认(`demo/mode`、`demo/clock`:体积极小、本身就是开关);
//   allow       —— 整文件放行的 glob。
// 单点例外写 `// eslint-disable-next-line easy-ui/demo-import-guard -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile, relativeFilename } from "./allow-globs.mjs";

export const DEFAULT_PATTERNS = ["(^|/)demo(/|$)", "(^|/)demo-"];
export const DEFAULT_ENV_NAMES = ["NEXT_PUBLIC_DEMO_MODE"];
export const DEFAULT_STATIC_ALLOW = ["(^|/)demo/(mode|clock)$"];

const STRING_LIST = { type: "array", items: { type: "string" }, uniqueItems: true };
const BUILTIN_LOCAL_PREFIXES = ["./", "../", "@/", "~/", "/"];

/** 说明符是不是宿主自己的路径:相对路径(含单独的 `.` / `..`)、内置别名或 localPrefixes。 */
function isLocalSpecifier(source, prefixes) {
  return source === "." || source === ".." || prefixes.some((prefix) => source.startsWith(prefix));
}

/** 字面量说明符;动态拼出来的(变量 / 带表达式的模板)追不到,返回 undefined。 */
function staticSpecifier(node) {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) return node.quasis[0]?.value.cooked ?? undefined;
  return undefined;
}

function isEnvMember(node, envNames) {
  if (node.type !== "MemberExpression") return false;
  const { object } = node;
  const isProcessEnv =
    object.type === "MemberExpression" &&
    object.object.type === "Identifier" &&
    object.object.name === "process" &&
    propertyName(object) === "env";
  return isProcessEnv && envNames.includes(propertyName(node));
}

function propertyName(member) {
  const { property } = member;
  if (!member.computed && property.type === "Identifier") return property.name;
  return member.computed ? staticSpecifier(property) : undefined;
}

function isTrueLiteral(node) {
  return node.type === "Literal" && node.value === "true";
}

/** 就地的 `process.env.NAME === "true"`(两侧顺序不限),或用 `&&` 串起来的含它的条件。 */
export function isInlineEnvGuard(test, envNames) {
  if (test.type === "LogicalExpression" && test.operator === "&&") {
    return isInlineEnvGuard(test.left, envNames) || isInlineEnvGuard(test.right, envNames);
  }
  if (test.type !== "BinaryExpression" || test.operator !== "===") return false;
  const pairs = [[test.left, test.right], [test.right, test.left]];
  return pairs.some(([envSide, valueSide]) => isEnvMember(envSide, envNames) && isTrueLiteral(valueSide));
}

/** child 是不是 parent 里"条件成立才执行"的那一段。 */
function isGuardedBranch(parent, child, envNames) {
  if (parent.type === "IfStatement" || parent.type === "ConditionalExpression") {
    return parent.consequent === child && isInlineEnvGuard(parent.test, envNames);
  }
  if (parent.type === "LogicalExpression" && parent.operator === "&&") {
    return parent.right === child && isInlineEnvGuard(parent.left, envNames);
  }
  return false;
}

/** 沿祖先链找行内守护(跨函数边界也算:`if (guard) { load = () => import(…) }`)。 */
export function hasInlineGuard(node, envNames) {
  let child = node;
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (isGuardedBranch(parent, child, envNames)) return true;
    child = parent;
  }
  return false;
}

/** `import type …` / `import { type A }` / `export type … from`:编译后整句消失。 */
function isTypeOnly(node) {
  if (node.importKind === "type" || node.exportKind === "type") return true;
  const specifiers = node.specifiers ?? [];
  return specifiers.length > 0 && specifiers.every((specifier) => specifier.importKind === "type" || specifier.exportKind === "type");
}

function compile(sources) {
  return sources.map((source) => new RegExp(source));
}

export const demoImportGuard = {
  meta: {
    type: "problem",
    docs: { description: "演示代码的动态导入必须由行内 process.env.NEXT_PUBLIC_DEMO_MODE === \"true\" 守护,且不得被静态导入。" },
    schema: [
      {
        type: "object",
        properties: { ...ALLOW_PROPERTY, patterns: STRING_LIST, envNames: STRING_LIST, staticAllow: STRING_LIST, localPrefixes: STRING_LIST },
        additionalProperties: false,
      },
    ],
    messages: {
      unguardedDemoImport:
        '动态导入演示代码 `{{source}}` 缺少行内守护:导入的常量不会被跨模块折叠,正式构建仍会打进演示代码。改为 `process.env.{{env}} === "true" ? () => import(…) : null`。',
      staticDemoImport:
        '静态导入演示模块 `{{source}}` 会把演示代码拖进正式包。改为 `process.env.{{env}} === "true" ? () => import(…) : null` 按需加载;开关类小模块用 staticAllow 放行。',
    },
  },
  create(context) {
    const options = context.options[0] ?? {};
    if (isAllowedFile(context, options)) return {};
    const patterns = compile(options.patterns ?? DEFAULT_PATTERNS);
    const envNames = options.envNames ?? DEFAULT_ENV_NAMES;
    const staticAllow = compile(options.staticAllow ?? DEFAULT_STATIC_ALLOW);
    const env = envNames[0] ?? DEFAULT_ENV_NAMES[0];
    const localPrefixes = [...BUILTIN_LOCAL_PREFIXES, ...(options.localPrefixes ?? [])];
    const isDemoSpecifier = (source) => isLocalSpecifier(source, localPrefixes) && patterns.some((pattern) => pattern.test(source));
    // 演示文件之间互相引用是常态
    if (patterns.some((pattern) => pattern.test(relativeFilename(context)))) return {};

    const checkDynamic = (node) => {
      const source = staticSpecifier(node.source);
      if (source === undefined || !isDemoSpecifier(source) || hasInlineGuard(node, envNames)) return;
      context.report({ node, messageId: "unguardedDemoImport", data: { source, env } });
    };
    const checkStatic = (node) => {
      const source = staticSpecifier(node.source);
      if (source === undefined || !isDemoSpecifier(source)) return;
      if (isTypeOnly(node)) return;
      if (staticAllow.some((pattern) => pattern.test(source))) return;
      context.report({ node, messageId: "staticDemoImport", data: { source, env } });
    };
    return {
      ImportExpression: checkDynamic,
      ImportDeclaration: checkStatic,
      ExportNamedDeclaration: (node) => node.source && checkStatic(node),
      ExportAllDeclaration: checkStatic,
    };
  },
};
