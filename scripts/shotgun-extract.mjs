// 霰弹门禁:单个 TS 文件的特征提取(可缓存、可 JSON 序列化)。
//
// 只依赖 node 内置模块;`typescript` 由调用方注入(`ts` 参数),以便日后把整套霰弹扫描打成一个
// 独立文件给不用 EasyUI 的仓库用。规则口径见 docs/GATES.md「霰弹门禁」。
//
// 每个文件提取一份 features(字段都是紧凑数组,省缓存体积):
//   fns   [指纹, 行, 函数名, 起点, 终点, 外层大函数下标]  —— 归一化后的函数体(≥ minNodes 个节点)
//   colls [键, 展示, 行, 起点, 是否判定集合]             —— 字面量取值集合
//   res   [正则源码, 行, 起点]
//   lits  [带类型前缀的值, 行, 起点]                      —— 字符串 / 数字常量
//   calls [被调名, 行]
//   cmps  [键, 行]                                         —— `.prop === "字面量"`(仅供评审)
//   maps  [键, 展示, 行]                                   —— 常量标签映射对象(仅供评审)
//   ex    [生效行, 理由, 错误码, 标记行]                    —— 「霰弹豁免:理由」注释(见 shotgun-comments.mjs)
//   consts [起始行, 结束行]                                —— 模块顶层变量声明语句
//   syms  {符号: [起点, 终点]}                             —— 顶层函数 / 类 / 方法 / 常量
import { createHash } from "node:crypto";

/** 归一化时保留原名的全局对象(其余未在模块顶层声明的标识符一律换成位置占位名)。 */
const GLOBAL_NAMES = [
  "Array", "BigInt", "Boolean", "Date", "Error", "Infinity", "Intl", "JSON", "Map", "Math", "NaN", "Number",
  "Object", "Promise", "Reflect", "RegExp", "Set", "String", "Symbol", "TypeError", "URL", "URLSearchParams",
  "WeakMap", "WeakSet", "console", "document", "globalThis", "navigator", "process", "undefined", "window",
  "encodeURIComponent", "decodeURIComponent", "parseFloat", "parseInt", "isNaN", "fetch", "setTimeout",
  "clearTimeout", "structuredClone", "queueMicrotask",
];

const UPPER_CONST = /^_?[A-Z][A-Z0-9_]*$/;

/** 带类型前缀的常量值;不是常量返回 null。 */
export function constValue(ts, node) {
  const inner = unwrapExpression(ts, node);
  if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) return `s:${inner.text}`;
  if (ts.isNumericLiteral(inner)) return `n:${numberText(inner.text)}`;
  if (inner.kind === ts.SyntaxKind.TrueKeyword) return "b:true";
  if (inner.kind === ts.SyntaxKind.FalseKeyword) return "b:false";
  if (inner.kind === ts.SyntaxKind.NullKeyword) return "null";
  const negative =
    ts.isPrefixUnaryExpression(inner) && inner.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(inner.operand);
  return negative ? `n:${numberText(`-${inner.operand.text}`)}` : null;
}

function numberText(text) {
  const value = Number(text.replace(/_/g, ""));
  return Number.isNaN(value) ? text : String(value);
}

/** 带类型前缀的值 -> 给人看的写法。 */
export function displayValue(tagged) {
  if (tagged === "null") return "null";
  return tagged.slice(2);
}

/**
 * 一组带前缀的值 -> {键, 展示}。只认字符串 / 数字常量(含 null / undefined / 布尔的集合不算取值集合);
 * 去重后不足 2 个或没有字符串时返回 null。成员全是语言类型名(含 `typeof` 的返回值)的集合仍提取,
 * 由检测器噪声的内置规则(shotgun-noise.mjs「type-name」)在 shotgun-valueset 里忽略并计数。
 */
export function valueSetKey(values) {
  if (!values.every((value) => typeof value === "string" && (value.startsWith("s:") || value.startsWith("n:")))) return null;
  const unique = [...new Set(values)].sort();
  if (unique.length < 2 || !unique.some((value) => value.startsWith("s:"))) return null;
  return { key: JSON.stringify(unique), display: `{${unique.map(displayValue).join(", ")}}` };
}

/** 去掉括号、`as` / `satisfies` / 非空断言 / 尖括号断言。 */
export function unwrapExpression(ts, node) {
  let current = node;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isNonNullExpression(current) ||
    ts.isTypeAssertionExpression(current) ||
    (ts.isSatisfiesExpression && ts.isSatisfiesExpression(current))
  ) {
    current = current.expression;
  }
  return current;
}

/** 向上越过括号与类型断言,返回外层真正的父节点。 */
function outerParent(ts, node) {
  let current = node;
  while (current.parent && unwrapExpression(ts, current.parent) !== current.parent) current = current.parent;
  return { child: current, parent: current.parent };
}

// ------------------------------------------------------------ 函数体归一化

/** 父节点类型 -> 哪个字段放的是「名字」(属性名、JSX 标签 / 属性名):这些位置的标识符保留原名。 */
const NAME_SLOTS = [
  ["isPropertyAccessExpression", "name"],
  ["isQualifiedName", "right"],
  ["isJsxAttribute", "name"],
  ["isPropertyAssignment", "name"],
  ["isMethodDeclaration", "name"],
  ["isPropertyDeclaration", "name"],
  ["isGetAccessor", "name"],
  ["isSetAccessor", "name"],
  ["isBindingElement", "propertyName"],
  ["isJsxOpeningElement", "tagName"],
  ["isJsxSelfClosingElement", "tagName"],
  ["isJsxClosingElement", "tagName"],
];

function isPropertyNameSlot(ts, node, parent) {
  if (!parent) return false;
  const slot = NAME_SLOTS.find(([guard]) => ts[guard](parent));
  return Boolean(slot) && parent[slot[1]] === node;
}

function literalToken(ts, node) {
  if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node) || ts.isBigIntLiteral(node)) return `L${node.kind}:${node.text}`;
  if (ts.isRegularExpressionLiteral(node)) return `R:${node.text}`;
  if (node.kind >= ts.SyntaxKind.TemplateHead && node.kind <= ts.SyntaxKind.TemplateTail) return `T:${node.text}`;
  if (ts.isJsxText(node)) return `X:${node.text.trim()}`;
  return null;
}

/**
 * 把一个函数归一化成指纹:去掉类型,局部标识符按出现顺序换成 v0 v1 …,属性名 / 模块顶层名 /
 * 全局对象 / 字面量原样保留,函数自己的名字不算。返回 {fp, nodes}(nodes = 函数体的节点数)。
 *
 * 注意:`forEachChild` 的回调返回真值会提前停止遍历,所以这里的回调一律不返回值。
 */
export function normalizeFunction(ts, fn, context) {
  const declared = new Set();
  collectDeclared(ts, fn, declared);
  const state = { ts, keep: context.keep, skipped: context.skipped, declared, names: new Map(), out: [], count: 0 };
  for (const parameter of fn.parameters ?? []) {
    visitNormalized(state, parameter.name);
    if (parameter.initializer) visitNormalized(state, parameter.initializer);
    state.out.push(parameter.dotDotDotToken ? "...," : ",");
  }
  state.out.push("=>");
  state.count = 0;
  visitNormalized(state, fn.body);
  const fp = createHash("sha1").update(state.out.join(" ")).digest("base64").slice(0, 18);
  return { fp, nodes: state.count };
}

function visitNormalized(state, rawNode) {
  const { ts } = state;
  if (ts.isTypeNode(rawNode) || state.skipped.has(rawNode.kind)) return;
  const node = unwrapExpression(ts, rawNode);
  if (ts.isJsxText(node) && node.text.trim() === "") return;
  state.count += 1;
  if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) {
    state.out.push(identifierToken(state, node));
    return;
  }
  const literal = literalToken(ts, node);
  if (literal !== null) {
    state.out.push(literal);
    return;
  }
  state.out.push(String(node.kind), "(");
  // 一元运算符是节点上的数字字段而不是子节点,不单独写出来 `++` / `--`、`!` / `-` 会得到同一指纹。
  if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) state.out.push(`U${node.operator}`);
  node.forEachChild((child) => {
    visitNormalized(state, child);
  });
  state.out.push(")");
}

/** `{ total }` / `const { total } = x`:这个名字同时是属性键,键名要写进指纹,变量部分照常换名。 */
function isShorthandKey(ts, node, parent) {
  if (!parent) return false;
  if (ts.isShorthandPropertyAssignment(parent)) return parent.name === node;
  return ts.isBindingElement(parent) && !parent.propertyName && parent.name === node && ts.isObjectBindingPattern(parent.parent);
}

function identifierToken(state, node) {
  const { ts } = state;
  const text = node.text;
  if (isPropertyNameSlot(ts, node, node.parent) || ts.isPrivateIdentifier(node)) return `I:${text}`;
  // 函数里声明的名字一律当局部(哪怕与模块顶层同名,遮住了顶层的那个)。
  if (state.keep.has(text) && !state.declared.has(text)) return `I:${text}`;
  if (!state.names.has(text)) state.names.set(text, `v${state.names.size}`);
  const local = state.names.get(text);
  return isShorthandKey(ts, node, node.parent) ? `K:${text}/${local}` : local;
}

const DECLARING = ["isVariableDeclaration", "isParameter", "isBindingElement", "isFunctionDeclaration", "isClassDeclaration", "isFunctionExpression", "isClassExpression"];

/** 函数(含形参与嵌套函数)里声明的全部名字。 */
function collectDeclared(ts, node, out) {
  if (DECLARING.some((guard) => ts[guard](node)) && node.name) {
    const names = [];
    declarationNames(ts, node.name, names);
    for (const name of names) out.add(name.text);
  }
  node.forEachChild((child) => {
    collectDeclared(ts, child, out);
  });
}

// ------------------------------------------------------------ 模块顶层

function declarationNames(ts, name, out) {
  if (ts.isIdentifier(name)) {
    out.push(name);
    return;
  }
  if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
    for (const element of name.elements) {
      if (ts.isBindingElement(element)) declarationNames(ts, element.name, out);
    }
  }
}

function importNames(ts, statement, keep) {
  const clause = statement.importClause;
  if (!clause) return;
  if (clause.name) keep.add(clause.name.text);
  const bindings = clause.namedBindings;
  if (bindings && ts.isNamespaceImport(bindings)) keep.add(bindings.name.text);
  if (bindings && ts.isNamedImports(bindings)) for (const element of bindings.elements) keep.add(element.name.text);
}

/**
 * 记一个符号。值声明优先:没有函数体的重载签名、interface / type 只在没有同名值声明时才占位
 * (weak),之后遇到同名值声明就覆盖。syms 是无原型对象,查找一律用 Object.hasOwn。
 */
function addSymbol(table, name, node, sf, weak = false) {
  if (!name) return;
  const { syms, weakNames } = table;
  if (Object.hasOwn(syms, name) && (weak || !weakNames.has(name))) return;
  syms[name] = [node.getStart(sf), node.end];
  if (weak) weakNames.add(name);
  else weakNames.delete(name);
}

function isTypeOnly(ts, node) {
  if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return true;
  const bodiless = ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node);
  return bodiless && !node.body;
}

function classSymbols(ts, statement, sf, table) {
  const className = statement.name?.text;
  if (!className) return;
  addSymbol(table, className, statement, sf);
  for (const member of statement.members) {
    const memberName = member.name && (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name)) ? member.name.text : null;
    if (memberName) addSymbol(table, `${className}.${memberName}`, member, sf, isTypeOnly(ts, member));
  }
}

/**
 * 顶层常量对象的属性也是符号,任意层级:`PERMISSIONS.totpCreate`、`zh.form.save`
 * (与类方法 `Class.method` 同一写法)。
 */
function objectSymbols(ts, declaration, sf, table) {
  if (!declaration.initializer || !ts.isIdentifier(declaration.name)) return;
  propertySymbols(ts, declaration.initializer, declaration.name.text, { sf, table });
}

function propertySymbols(ts, initializer, prefix, out) {
  const init = unwrapExpression(ts, initializer);
  if (!ts.isObjectLiteralExpression(init)) return;
  for (const property of init.properties) {
    const key = property.name && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) ? property.name.text : null;
    if (!key) continue;
    addSymbol(out.table, `${prefix}.${key}`, property, out.sf);
    if (ts.isPropertyAssignment(property)) propertySymbols(ts, property.initializer, `${prefix}.${key}`, out);
  }
}

function variableSymbols(ts, statement, sf, table, keep) {
  for (const declaration of statement.declarationList.declarations) {
    const names = [];
    declarationNames(ts, declaration.name, names);
    for (const name of names) {
      keep.add(name.text);
      addSymbol(table, name.text, declaration, sf);
    }
    objectSymbols(ts, declaration, sf, table);
  }
}

function statementSymbols(ts, statement, sf, table, keep) {
  if (ts.isImportDeclaration(statement)) return importNames(ts, statement, keep);
  if (ts.isVariableStatement(statement)) return variableSymbols(ts, statement, sf, table, keep);
  if (ts.isClassDeclaration(statement)) classSymbols(ts, statement, sf, table);
  const name = statement.name && ts.isIdentifier(statement.name) ? statement.name.text : null;
  if (name) {
    const weak = isTypeOnly(ts, statement);
    if (!weak) keep.add(name);
    addSymbol(table, name, statement, sf, weak);
  }
  return undefined;
}

/** 顶层符号表 + 归一化时保留原名的名字(import、顶层声明、全局对象)。 */
export function moduleScope(ts, sf) {
  const keep = new Set(GLOBAL_NAMES);
  const table = { syms: Object.create(null), weakNames: new Set() };
  for (const statement of sf.statements) statementSymbols(ts, statement, sf, table, keep);
  return { keep, syms: table.syms };
}

/** 符号表里有没有这个名字(只看自有属性,`toString` / `constructor` 之类原型名不算)。 */
export function hasSymbol(syms, name) {
  return Boolean(syms) && Object.hasOwn(syms, name);
}

export { UPPER_CONST, outerParent };
