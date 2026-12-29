// `easyui-doctor --suggest` 的语法层小工具:只做 TypeScript 语法解析(不建 program、不做类型检查),
// 所有检测器共用。纯函数;`ts` 是 TypeScript 模块,由调用方注入(缺 typescript 时整个建议扫描降级为 skip)。
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { PACKAGE_NAME } from "./doctor-util.mjs";

/** 同步加载 typescript:先按本脚本位置(宿主安装的 peer),再按当前目录;都找不到返回 null。 */
export function loadTypescript() {
  for (const base of [import.meta.url, path.join(process.cwd(), "noop.js")]) {
    try {
      return createRequire(base)("typescript");
    } catch {
      // 换下一个位置找
    }
  }
  return null;
}

function scriptKind(ts, file) {
  const kinds = { tsx: ts.ScriptKind.TSX, jsx: ts.ScriptKind.JSX, js: ts.ScriptKind.JS, mjs: ts.ScriptKind.JS, cjs: ts.ScriptKind.JS };
  return kinds[file.split(".").pop() ?? ""] ?? ts.ScriptKind.TS;
}

/** 解析成带父指针的 SourceFile,后续检测器共用的上下文。 */
export function createContext({ ts, file, text, lib }) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
  const ctx = { ts, sf, file, lib, memo: new Map() };
  ctx.imports = importsOf(ctx);
  return ctx;
}

/** 先序遍历;visit 返回 false 时不再进入该节点的子树。 */
export function walk(ts, node, visit) {
  if (visit(node) === false) return;
  ts.forEachChild(node, (child) => walk(ts, child, visit));
}

/** 子树里满足 predicate 的第一个节点,没有返回 null。 */
export function findNode(ts, root, predicate) {
  let hit = null;
  walk(ts, root, (node) => {
    if (hit) return false;
    if (predicate(node)) hit = node;
    return hit === null;
  });
  return hit;
}

/** 节点起始位置的行号(1 起)。 */
export function lineOf(ctx, node) {
  return ctx.sf.getLineAndCharacterOfPosition(node.getStart(ctx.sf)).line + 1;
}

export function isLibraryModule(module) {
  return module === PACKAGE_NAME || module.startsWith(`${PACKAGE_NAME}/`);
}

function bindingEntries(ts, clause, module) {
  const entries = [];
  if (clause.name) entries.push([clause.name.text, { module, name: "default" }]);
  const bindings = clause.namedBindings;
  if (bindings && ts.isNamespaceImport(bindings)) entries.push([bindings.name.text, { module, name: "*" }]);
  else if (bindings) {
    for (const el of bindings.elements) entries.push([el.name.text, { module, name: (el.propertyName ?? el.name).text }]);
  }
  return entries;
}

/** 本文件的 import:本地名 → { module, name }(name 是被导入的原名;命名空间 `*`,默认 `default`)。 */
export function importsOf({ ts, sf }) {
  const map = new Map();
  for (const statement of sf.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) || !statement.importClause) continue;
    for (const [local, info] of bindingEntries(ts, statement.importClause, statement.moduleSpecifier.text)) map.set(local, info);
  }
  return map;
}

/** 本文件是否从 `@easy-enterprise/ui`(含子路径)导入了 `name`。 */
export function importsFromLibrary(ctx, name) {
  return [...ctx.imports.values()].some((info) => info.name === name && isLibraryModule(info.module));
}

/** 本文件是否导入了来自 `module` 的任意绑定(完整模块名比较)。 */
export function importsModule(ctx, module) {
  return [...ctx.imports.values()].some((info) => info.module === module);
}

function hasExportModifier(ts, statement) {
  return (statement.modifiers ?? []).some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
}

function declaredIn(ts, statement) {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.filter((decl) => ts.isIdentifier(decl.name)).map((decl) => decl.name.text);
  }
  const named = ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement);
  return named && statement.name ? [statement.name.text] : [];
}

/**
 * 顶层声明与导出:`declared`(本地名 → 节点,不管是否导出)与 `exported`(导出名 → 节点)。
 * `export { x } from "…"` 是转出,不算本文件定义的导出。
 */
export function topLevelNames({ ts, sf }) {
  const declared = new Map();
  const exported = new Map();
  for (const statement of sf.statements) {
    for (const name of declaredIn(ts, statement)) {
      declared.set(name, statement);
      if (hasExportModifier(ts, statement)) exported.set(name, statement);
    }
    const local = ts.isExportDeclaration(statement) && !statement.moduleSpecifier && statement.exportClause;
    if (local && ts.isNamedExports(local)) for (const el of local.elements) exported.set(el.name.text, statement);
  }
  return { declared, exported };
}

/** 调用的被调名:`foo(...)` → foo,`ns.foo(...)` → foo,其余 null。 */
export function calleeName({ ts }, call) {
  const callee = call.expression;
  if (ts.isIdentifier(callee)) return callee.text;
  return ts.isPropertyAccessExpression(callee) ? callee.name.text : null;
}

/** JSX 开标签 / 自闭合标签(JsxElement 返回它的开标签);其余 null。 */
export function jsxOpening({ ts }, node) {
  if (ts.isJsxSelfClosingElement(node)) return node;
  if (ts.isJsxElement(node)) return node.openingElement;
  return ts.isJsxOpeningElement(node) ? node : null;
}

/** JSX 标签名文本(`Link`、`Ui.Link`)。 */
export function tagName(ctx, opening) {
  return opening.tagName.getText(ctx.sf);
}

/** JSX 属性节点(按名字),没有返回 null。 */
export function attrOf({ ts }, opening, name) {
  for (const attr of opening.attributes.properties) {
    if (ts.isJsxAttribute(attr) && attr.name.getText() === name) return attr;
  }
  return null;
}

/** 子树里所有字符串字面量与模板文本片段。 */
export function stringsIn({ ts }, node) {
  const texts = [];
  walk(ts, node, (child) => {
    const literal = ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child);
    const part = ts.isTemplateHead(child) || ts.isTemplateMiddle(child) || ts.isTemplateTail(child);
    if (literal || part) texts.push(child.text);
  });
  return texts;
}

/** className 属性里的所有 class 词(来自字符串 / 模板 / `cn()` 实参里的字面量)。 */
export function classTokens(ctx, opening) {
  const attr = attrOf(ctx, opening, "className");
  if (!attr?.initializer) return [];
  return stringsIn(ctx, attr.initializer).flatMap((text) => text.split(/\s+/)).filter(Boolean);
}

/** 子树里是否出现名为 name 的标识符。 */
export function mentions({ ts }, node, name) {
  return findNode(ts, node, (child) => ts.isIdentifier(child) && child.text === name) !== null;
}

/** 属性名文本(标识符 / 字符串字面量),其余 null。 */
export function propertyNameOf({ ts }, prop) {
  const name = prop.name;
  if (!name) return null;
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
}

/** 去掉括号 / `as` / `satisfies` / 非空断言后的表达式。 */
export function unwrap({ ts }, expr) {
  let current = expr;
  while (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isNonNullExpression(current) || ts.isSatisfiesExpression(current)) {
    current = current.expression;
  }
  return current;
}

/** 字符串字面量(含无替换模板)的值,其余 null。 */
export function stringValue({ ts }, node) {
  return ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) ? node.text : null;
}

function literalsOf(ctx, expr) {
  const text = stringValue(ctx, expr);
  if (text !== null) return [text];
  if (!ctx.ts.isArrayLiteralExpression(expr)) return [];
  return expr.elements.flatMap((el) => {
    const value = stringValue(ctx, unwrap(ctx, el));
    return value !== null ? [value] : [];
  });
}

/**
 * JSX 属性的字面量字符串(字符串 / 无替换模板 / 字面量数组)。
 * 缺属性返回 null;布尔属性(无值)返回 `["true"]`;有值但不是字面量返回 `[]`(不猜表达式)。
 */
export function attrLiterals(ctx, opening, name) {
  const attr = attrOf(ctx, opening, name);
  if (!attr) return null;
  if (!attr.initializer) return ["true"];
  if (ctx.ts.isStringLiteral(attr.initializer) || ctx.ts.isNoSubstitutionTemplateLiteral(attr.initializer)) return [attr.initializer.text];
  if (!ctx.ts.isJsxExpression(attr.initializer) || !attr.initializer.expression) return [];
  return literalsOf(ctx, unwrap(ctx, attr.initializer.expression));
}

export const IGNORE_MARK = "easyui-suggest-ignore";

function sourceLines(ctx) {
  if (!ctx.memo.has("lines")) ctx.memo.set("lines", ctx.sf.text.split("\n"));
  return ctx.memo.get("lines");
}

/** 豁免注释里写的检测项 id;没写 id 表示全部。注释不在该行或上一行返回 undefined。 */
function ignoredIds(ctx, line) {
  const lines = sourceLines(ctx);
  for (const text of [lines[line - 1] ?? "", lines[line - 2] ?? ""]) {
    const at = text.indexOf(IGNORE_MARK);
    if (at < 0) continue;
    const ids = text.slice(at + IGNORE_MARK.length).split(/[\s*/}]+/).filter((word) => word.startsWith("suggest-"));
    return ids.length > 0 ? ids : ["*"];
  }
  return undefined;
}

/** 节点所在行或上一行有 `easyui-suggest-ignore`(不带 id 豁免全部,带 id 只豁免列出的检测项)。 */
export function isIgnored(ctx, node, id) {
  const ids = ignoredIds(ctx, lineOf(ctx, node));
  return ids !== undefined && (ids.includes("*") || ids.includes(id));
}

/** 一条建议:检测器统一的返回形状。 */
export function finding(ctx, id, node, { detail, fix, replacement }) {
  return { id, file: ctx.file, line: lineOf(ctx, node), detail, fix, replacement };
}
