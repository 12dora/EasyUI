// easyui-codemod 的共用 AST 小工具:只做语法解析(不做类型检查),按节点范围拼接原文,
// 不用 printer 重排,所以未改动的代码格式原样保留。
import { PACKAGE_NAME } from "./doctor-util.mjs";

export const LIBRARY = PACKAGE_NAME;

/** 模块说明符是否属于本库(根入口或任意子路径)。 */
export function isLibrarySpecifier(specifier) {
  return specifier === LIBRARY || specifier.startsWith(`${LIBRARY}/`);
}

/** 源文件文本 → SourceFile(.ts/.mts 按 TS,其余按 TSX,以便解析 JSX)。 */
export function parseSource(ts, file, text) {
  const plain = /\.m?ts$/.test(file);
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, plain ? ts.ScriptKind.TS : ts.ScriptKind.TSX);
}

/** 深度优先遍历,visit 返回 false 时不再深入该节点。 */
export function visit(ts, node, callback) {
  if (callback(node) === false) return;
  ts.forEachChild(node, (child) => visit(ts, child, callback));
}

/** 去掉括号 / `as` / `satisfies` / 非空断言,取内部表达式。 */
export function unwrap(ts, expression) {
  let current = expression;
  while (current && (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isNonNullExpression(current) || isSatisfies(ts, current))) {
    current = current.expression;
  }
  return current;
}

function isSatisfies(ts, node) {
  return typeof ts.isSatisfiesExpression === "function" && ts.isSatisfiesExpression(node);
}

/** 属性名文本(标识符 / 字符串字面量);计算属性等返回 null。 */
export function propertyNameOf(ts, name) {
  if (!name) return null;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) return name.text;
  return null;
}

/** 1 起的行号。 */
export function lineOf(sf, pos) {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

// ---------- 顶层绑定 ----------

function declaredNames(ts, statement) {
  if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) && statement.name) return [statement.name.text];
  if (!ts.isVariableStatement(statement)) return [];
  return statement.declarationList.declarations.filter((item) => ts.isIdentifier(item.name)).map((item) => item.name.text);
}

function addImportBindings(ts, declaration, map) {
  const clause = declaration.importClause;
  if (!clause || !ts.isStringLiteral(declaration.moduleSpecifier)) return;
  const module = declaration.moduleSpecifier.text;
  if (clause.name) map.set(clause.name.text, { kind: "import", module, imported: "default", decl: declaration });
  const named = clause.namedBindings;
  if (!named) return;
  if (ts.isNamespaceImport(named)) {
    map.set(named.name.text, { kind: "import", module, imported: "*", decl: declaration });
    return;
  }
  for (const element of named.elements) {
    const imported = (element.propertyName ?? element.name).text;
    map.set(element.name.text, { kind: "import", module, imported, decl: declaration, element });
  }
}

/** 顶层绑定表:本地名 → { kind: "import", module, imported, decl } | { kind: "local" }。 */
export function collectBindings(ts, sf) {
  const map = new Map();
  for (const statement of sf.statements) {
    if (ts.isImportDeclaration(statement)) addImportBindings(ts, statement, map);
    else for (const name of declaredNames(ts, statement)) map.set(name, { kind: "local" });
  }
  return map;
}

/**
 * 表达式(调用者 / JSX 标签名)是不是本库导出的 exportName。
 * 返回 { ok: true } 或 { ok: false, reason }(reason 用于「跳过」提示)。
 */
export function libraryUse(ts, bindings, expression, exportName) {
  if (ts.isIdentifier(expression)) return identifierUse(bindings, expression.text, exportName);
  if (ts.isPropertyAccessExpression(expression) && ts.isIdentifier(expression.expression) && expression.name.text === exportName) {
    const binding = bindings.get(expression.expression.text);
    const ok = binding?.kind === "import" && binding.imported === "*" && isLibrarySpecifier(binding.module);
    return ok ? { ok: true } : { ok: false, reason: `${expression.expression.text}.${exportName} 不是 ${LIBRARY} 的命名空间导入` };
  }
  return { ok: false, reason: "调用形式无法判断来源" };
}

function identifierUse(bindings, name, exportName) {
  const binding = bindings.get(name);
  if (!binding) return { ok: false, reason: `${name} 没有 import(本文件之外定义或未声明)` };
  if (binding.kind === "local") return { ok: false, reason: `${name} 在本文件内自定义,不是 ${LIBRARY} 的导出` };
  if (!isLibrarySpecifier(binding.module)) return { ok: false, reason: `${name} 来自 ${binding.module},不是 ${LIBRARY}(先把 import 换成 ${LIBRARY} 再运行)` };
  return binding.imported === exportName ? { ok: true } : { ok: false, reason: `${name} 不是 ${exportName}` };
}

// ---------- 同文件常量 ----------

/** 同文件内 `const <name> = <对象字面量>` 的对象字面量;零个或多个同名声明都返回 null。 */
export function resolveConstObject(ts, sf, name) {
  const found = [];
  visit(ts, sf, (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name) found.push(node);
  });
  if (found.length !== 1) return null;
  const declaration = found[0];
  const isConst = (declaration.parent.flags & ts.NodeFlags.Const) !== 0;
  const init = declaration.initializer ? unwrap(ts, declaration.initializer) : null;
  return isConst && init && ts.isObjectLiteralExpression(init) ? { declaration, object: init } : null;
}

// ---------- 文本拼接 ----------

/** edits: [{ start, end, text }],互不重叠;从后往前套用。重叠抛错(转换器的 bug,不要静默吞)。 */
export function applyEdits(text, edits) {
  const sorted = edits.map((edit, index) => ({ ...edit, index })).sort((a, b) => a.start - b.start || a.index - b.index);
  let cursor = 0;
  let out = "";
  for (const edit of sorted) {
    if (edit.start < cursor) throw new Error(`codemod 内部错误:编辑区间重叠(${edit.start} < ${cursor})。`);
    out += text.slice(cursor, edit.start) + edit.text;
    cursor = edit.end;
  }
  return out + text.slice(cursor);
}

/** 删除一个 JSX 属性及其前面的空白(整行属性会连行一起消失)。 */
export function removeRangeWithLeadingSpace(text, start, end) {
  let from = start;
  while (from > 0 && /[ \t\r\n]/.test(text[from - 1])) from -= 1;
  return { start: from, end, text: "" };
}
