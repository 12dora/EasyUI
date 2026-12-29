// 一个模块里「谁是字段组件」的事实采集 —— 自动识别 Field 包装组件的第一层(只读语法树,不做解析与缓存)。
//
// 采到的是纯数据(不保留语法树节点,缓存大量模块也不占内存):
//   components  本地名 -> { tagged, alias?, roots? }
//                 tagged —— 声明前有 JSDoc `@easyui-field`;
//                 alias  —— `const A = B` / `memo(B)` / `forwardRef(B)` 指向另一个本地名;
//                 roots  —— 函数组件各个 return 出的根 JSX 元素名(`null` = 根不是单个元素:Fragment、变量、调用……);
//   exports     导出名 -> 本地名(`default` 为默认导出);
//   reexports   `export { a as b } from "x"`;
//   stars       `export * from "x"`;
//   imports     本地名 -> { source, imported }(`imported` 为导出名,默认导入为 `default`,`import * as Ns` 为 `*`);
//   taggedImports  整条 import 语句前有 JSDoc `@easyui-field` 的本地名(宿主包里发出来的字段组件,解析不到源码时用)。
//
// 只收模块顶层的声明:组件定义在函数里面的写法(动态造组件)不识别,请在顶层声明或用 JSDoc 标记。

import { childNodes } from "./ast-children.mjs";

// JSDoc 标记:写在组件声明(或整条 import 语句)前的块注释里,如 `/** @easyui-field */`。
export const FIELD_TAG = "@easyui-field";

const FUNCTION_TYPES = new Set(["ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration"]);
const COMPONENT_WRAPPERS = new Set(["forwardRef", "memo"]);
const TS_WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression", "ParenthesizedExpression"]);
const COMPONENT_NAME = /^[A-Z]/;
/** 匿名默认导出登记用的本地名。 */
const DEFAULT_LOCAL = "default";
/** `import * as Ns from` 在 imports 里的 imported 值。 */
export const NAMESPACE = "*";

/** 语法树节点起点(ESLint 的主 AST 与我们自己解析的都带 range)。 */
function startOf(node) {
  return node.range ? node.range[0] : node.start;
}

/** 标记与声明之间允许夹的整行 `//` 注释(典型:`// eslint-disable-next-line …`)最多跳过几行。 */
const MAX_SKIPPED_LINE_COMMENTS = 5;

/** 去掉末尾的整行 `//` 注释。 */
function stripTrailingLineComments(source) {
  let before = source.trimEnd();
  for (let skipped = 0; skipped < MAX_SKIPPED_LINE_COMMENTS; skipped += 1) {
    const lineStart = before.lastIndexOf("\n") + 1;
    if (!before.slice(lineStart).trimStart().startsWith("//")) break;
    before = before.slice(0, lineStart).trimEnd();
  }
  return before;
}

/** 紧挨在 `start` 之前的是不是一块带 `@easyui-field` 的 JSDoc 注释(中间可夹整行 `//` 注释,如 eslint-disable)。 */
export function hasFieldTag(text, start) {
  const before = stripTrailingLineComments(text.slice(0, start));
  if (!before.endsWith("*/")) return false;
  const open = before.lastIndexOf("/**");
  if (open < 0 || before.indexOf("*/", open + 2) !== before.length - 2) return false;
  return before.slice(open, before.length).includes(FIELD_TAG);
}

function calleeLast(callee) {
  if (callee.type === "Identifier") return callee.name;
  return callee.type === "MemberExpression" && !callee.computed && callee.property.type === "Identifier" ? callee.property.name : undefined;
}

/** 声明右侧 -> { fn } | { alias } | null。 */
function definitionOf(init) {
  if (!init) return null;
  if (FUNCTION_TYPES.has(init.type)) return { fn: init };
  if (init.type === "Identifier") return COMPONENT_NAME.test(init.name) ? { alias: init.name } : null;
  if (TS_WRAPPERS.has(init.type)) return definitionOf(init.expression);
  const wrapped = init.type === "CallExpression" && COMPONENT_WRAPPERS.has(calleeLast(init.callee)) ? init.arguments[0] : undefined;
  return wrapped ? definitionOf(wrapped) : null;
}

/** return 出来的表达式 -> 根元素描述数组(`null` 项 = 不是单个元素)。 */
function rootsOfExpression(expression) {
  if (!expression) return [];
  switch (expression.type) {
    case "JSXElement":
      return [expression];
    case "ConditionalExpression":
      return [...rootsOfExpression(expression.consequent), ...rootsOfExpression(expression.alternate)];
    case "LogicalExpression":
      return rootsOfExpression(expression.right);
    case "Literal":
      return expression.value === null ? [] : [null];
    default:
      return TS_WRAPPERS.has(expression.type) ? rootsOfExpression(expression.expression) : [null];
  }
}

/** 收集函数体里(不进嵌套函数)所有 return 的表达式。 */
function collectReturns(node, out) {
  if (node.type === "ReturnStatement") {
    out.push(node.argument);
    return out;
  }
  for (const child of childNodes(node)) {
    if (!FUNCTION_TYPES.has(child.type)) collectReturns(child, out);
  }
  return out;
}

function jsxNameText(nameNode) {
  if (nameNode.type === "JSXIdentifier") return nameNode.name;
  if (nameNode.type !== "JSXMemberExpression") return null;
  const object = jsxNameText(nameNode.object);
  return object ? `${object}.${nameNode.property.name}` : null;
}

/** 函数组件的根元素名数组(每个 return 一项);根不是单个 JSX 元素的项为 null。 */
function rootNames(fn) {
  const expressions = fn.body.type === "BlockStatement" ? collectReturns(fn.body, []) : [fn.body];
  return expressions.flatMap(rootsOfExpression).map((root) => (root ? jsxNameText(root.openingElement.name) : null));
}

function register(info, name, definition, tagged) {
  if (!tagged && (!definition || (name !== DEFAULT_LOCAL && !COMPONENT_NAME.test(name)))) return;
  const entry = { tagged };
  if (definition?.alias) entry.alias = definition.alias;
  if (definition?.fn) entry.roots = rootNames(definition.fn);
  info.components.set(name, entry);
}

/** 顶层声明 -> 登记组件,返回声明的本地名。 */
function collectDeclaration(info, statement, tagged) {
  if (statement.type === "FunctionDeclaration" && statement.id) {
    register(info, statement.id.name, { fn: statement }, tagged);
    return [statement.id.name];
  }
  if (statement.type !== "VariableDeclaration") return [];
  const names = [];
  for (const declarator of statement.declarations) {
    if (declarator.id.type !== "Identifier") continue;
    register(info, declarator.id.name, definitionOf(declarator.init), tagged);
    names.push(declarator.id.name);
  }
  return names;
}

function exportedName(node) {
  return node.name ?? String(node.value);
}

function importedName(specifier) {
  if (specifier.type === "ImportDefaultSpecifier") return "default";
  if (specifier.type === "ImportNamespaceSpecifier") return NAMESPACE;
  return specifier.type === "ImportSpecifier" ? exportedName(specifier.imported) : undefined;
}

function collectImport(info, statement, tagged) {
  if (statement.importKind === "type") return;
  for (const specifier of statement.specifiers) {
    const imported = importedName(specifier);
    if (imported === undefined) continue;
    info.imports.set(specifier.local.name, { source: String(statement.source.value), imported });
    if (tagged) info.taggedImports.add(specifier.local.name);
  }
}

function collectExportNamed(info, statement, tagged) {
  if (statement.declaration) {
    const names = collectDeclaration(info, statement.declaration, tagged);
    for (const name of names) info.exports.set(name, name);
    return;
  }
  for (const specifier of statement.specifiers) {
    const exported = exportedName(specifier.exported);
    if (statement.source) info.reexports.push({ exported, imported: exportedName(specifier.local), source: String(statement.source.value) });
    else info.exports.set(exported, specifier.local.name);
  }
}

function collectExportDefault(info, statement, tagged) {
  const declaration = statement.declaration;
  if (declaration.type === "Identifier") {
    info.exports.set("default", declaration.name);
    return;
  }
  const local = declaration.type === "FunctionDeclaration" && declaration.id ? declaration.id.name : DEFAULT_LOCAL;
  register(info, local, declaration.type === "FunctionDeclaration" ? { fn: declaration } : definitionOf(declaration), tagged);
  info.exports.set("default", local);
}

function collectStatement(info, statement, text) {
  const tagged = hasFieldTag(text, startOf(statement));
  switch (statement.type) {
    case "ImportDeclaration":
      return collectImport(info, statement, tagged);
    case "ExportNamedDeclaration":
      return collectExportNamed(info, statement, tagged);
    case "ExportDefaultDeclaration":
      return collectExportDefault(info, statement, tagged);
    case "ExportAllDeclaration":
      if (!statement.exported) info.stars.push(String(statement.source.value));
      return undefined;
    default:
      return collectDeclaration(info, statement, tagged);
  }
}

/** 从 Program 节点与源码文本采集模块信息。 */
export function collectModuleInfo(program, text) {
  const info = { components: new Map(), exports: new Map(), reexports: [], stars: [], imports: new Map(), taggedImports: new Set() };
  for (const statement of program.body) collectStatement(info, statement, text);
  return info;
}
