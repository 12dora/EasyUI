// 霰弹门禁:遍历一个 TS 文件的语法树,产出可缓存的 features(字段含义见 shotgun-extract.mjs 顶部)。
//
// 只依赖 node 内置模块与本目录的 shotgun-extract.mjs;`typescript` 由调用方注入。
import { scanExemptions } from "./shotgun-comments.mjs";
import {
  UPPER_CONST,
  constValue,
  displayValue,
  moduleScope,
  normalizeFunction,
  outerParent,
  unwrapExpression,
  valueSetKey,
} from "./shotgun-extract.mjs";

const MIN_LABEL_PAIRS = 3;
const SKIPPED_STRING_ATTRIBUTES = new Set(["className", "class"]);
/** 超长字符串(内嵌模板、SQL、大段文案)不当特征。 */
const MAX_LITERAL_LENGTH = 300;

function scriptKind(ts, fileName) {
  if (/\.tsx$/.test(fileName)) return ts.ScriptKind.TSX;
  if (/\.jsx$/.test(fileName)) return ts.ScriptKind.JSX;
  if (/\.[cm]?js$/.test(fileName)) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

/** 模块顶层变量声明语句的行范围(豁免:常量的赋值行与其上一行也算)。 */
function constRanges(ts, sf) {
  const line = (pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;
  return sf.statements.filter((statement) => ts.isVariableStatement(statement)).map((statement) => [line(statement.getStart(sf)), line(statement.end - 1)]);
}

/** 解析一个文件并提取全部特征。 */
export function extractFeatures({ ts, text, fileName, minNodes }) {
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, scriptKind(ts, fileName));
  const { keep, syms } = moduleScope(ts, sf);
  const features = {
    fns: [],
    colls: [],
    res: [],
    lits: [],
    calls: [],
    cmps: [],
    maps: [],
    ex: scanExemptions(ts, sf, text),
    consts: constRanges(ts, sf),
    syms,
  };
  const ctx = {
    ts,
    sf,
    features,
    minNodes,
    norm: { keep, skipped: skippedKinds(ts) },
    stack: [],
    line: (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1,
  };
  visit(ctx, sf);
  return features;
}

function skippedKinds(ts) {
  return new Set([
    ts.SyntaxKind.TypeParameter,
    ts.SyntaxKind.InterfaceDeclaration,
    ts.SyntaxKind.TypeAliasDeclaration,
    ts.SyntaxKind.HeritageClause,
  ]);
}

const VISITORS = [
  [(ts, n) => ts.isArrayLiteralExpression(n), visitArray],
  [(ts, n) => ts.isBinaryExpression(n), visitBinary],
  [(ts, n) => ts.isObjectLiteralExpression(n), visitObject],
  [(ts, n) => ts.isRegularExpressionLiteral(n), visitRegexLiteral],
  [(ts, n) => ts.isCallExpression(n) || ts.isNewExpression(n), visitCall],
  [(ts, n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isNumericLiteral(n), visitLiteral],
  [(ts, n) => ts.isJsxText(n), visitJsxText],
];

function visit(ctx, node) {
  const { ts } = ctx;
  if (ts.isTypeNode(node) || ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
  for (const [matches, handler] of VISITORS) if (matches(ts, node)) handler(ctx, node);
  const pushed = isFunctionLike(ts, node) && visitFunction(ctx, node);
  node.forEachChild((child) => {
    visit(ctx, child);
  });
  if (pushed) ctx.stack.pop();
}

// ------------------------------------------------------------ 函数

function isFunctionLike(ts, node) {
  return (
    (ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isArrowFunction(node) ||
      ts.isFunctionExpression(node) ||
      ts.isGetAccessor(node) ||
      ts.isSetAccessor(node) ||
      ts.isConstructorDeclaration(node)) &&
    Boolean(node.body)
  );
}

function plainName(ts, name) {
  return name && (ts.isIdentifier(name) || ts.isStringLiteral(name)) ? name.text : null;
}

function className(ts, node) {
  return node.parent && ts.isClassLike(node.parent) ? (node.parent.name?.text ?? "<匿名类>") : null;
}

/** 箭头函数 / 函数表达式的名字取自它被赋给的变量或属性。 */
function assignedName(ts, node) {
  const { parent } = outerParent(ts, node);
  if (!parent) return null;
  const named = ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent);
  return named ? plainName(ts, parent.name) : null;
}

function functionName(ts, node) {
  const own = ts.isConstructorDeclaration(node) ? "constructor" : plainName(ts, node.name);
  if (own) {
    const owner = className(ts, node);
    return owner ? `${owner}.${own}` : own;
  }
  return assignedName(ts, node) ?? "<匿名>";
}

/** 够大的函数记一条 fns,并压栈当后续嵌套函数的「外层大函数」。返回是否压了栈。 */
function visitFunction(ctx, node) {
  const { ts, features } = ctx;
  const { fp, nodes } = normalizeFunction(ts, node, ctx.norm);
  if (nodes < ctx.minNodes) return false;
  const parent = ctx.stack.length > 0 ? ctx.stack[ctx.stack.length - 1] : -1;
  features.fns.push([fp, ctx.line(node), functionName(ts, node), node.getStart(ctx.sf), node.end, parent]);
  ctx.stack.push(features.fns.length - 1);
  return true;
}

// ------------------------------------------------------------ 取值集合

function isModuleUpperConst(ts, declaration) {
  if (!declaration || !ts.isVariableDeclaration(declaration) || !ts.isIdentifier(declaration.name)) return false;
  const list = declaration.parent;
  const statement = list?.parent;
  const isConst = list && (list.flags & ts.NodeFlags.Const) !== 0;
  return Boolean(isConst && statement && ts.isVariableStatement(statement) && ts.isSourceFile(statement.parent)) &&
    UPPER_CONST.test(declaration.name.text);
}

function isCalledMember(ts, expression, names) {
  const { parent } = outerParent(ts, expression);
  if (!parent || !ts.isPropertyAccessExpression(parent) || !names.includes(parent.name.text)) return false;
  return Boolean(parent.parent && ts.isCallExpression(parent.parent) && parent.parent.expression === parent);
}

/** 数组字面量是不是「判定集合」:`.includes` 的接收者、`new Set([...]).has`、模块顶层大写常量。 */
function isPredicateArray(ts, array) {
  if (isCalledMember(ts, array, ["includes"])) return true;
  const { parent } = outerParent(ts, array);
  if (parent && ts.isNewExpression(parent) && ts.isIdentifier(parent.expression) && parent.expression.text === "Set") {
    if (isCalledMember(ts, parent, ["has"])) return true;
    return isModuleUpperConst(ts, outerParent(ts, parent).parent);
  }
  return isModuleUpperConst(ts, parent);
}

function visitArray(ctx, node) {
  const { ts } = ctx;
  if (node.elements.length < 2) return;
  const values = node.elements.map((element) => constValue(ts, element));
  if (values.some((value) => value === null)) return;
  const set = valueSetKey(values);
  if (!set) return;
  const pred = isPredicateArray(ts, node) ? 1 : 0;
  ctx.features.colls.push([set.key, set.display, ctx.line(node), node.getStart(ctx.sf), pred]);
}

function isOrChain(ts, node) {
  return ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.BarBarToken;
}

function chainLeaves(ts, node, out) {
  const inner = unwrapExpression(ts, node);
  if (isOrChain(ts, inner)) {
    chainLeaves(ts, inner.left, out);
    chainLeaves(ts, inner.right, out);
  } else {
    out.push(inner);
  }
  return out;
}

const EQUALS = (ts) => [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken];

/** `x === "a"` 一类叶子 -> [主语文本, 值];不是等值比较返回 null。 */
function equalityLeaf(ctx, leaf) {
  const { ts, sf } = ctx;
  if (!ts.isBinaryExpression(leaf) || !EQUALS(ts).includes(leaf.operatorToken.kind)) return null;
  const right = constValue(ts, leaf.right);
  if (right !== null) return [leaf.left.getText(sf).replace(/\s+/g, ""), right];
  const left = constValue(ts, leaf.left);
  return left === null ? null : [leaf.right.getText(sf).replace(/\s+/g, ""), left];
}

/** 同一主语的 `x === "a" || x === "b"`(整条 || 链、只看最外层)。 */
function orChainSet(ctx, node) {
  const leaves = chainLeaves(ctx.ts, node, []);
  const values = [];
  let subject = null;
  for (const leaf of leaves) {
    const pair = equalityLeaf(ctx, leaf);
    if (!pair || (subject !== null && pair[0] !== subject)) return null;
    subject = pair[0];
    values.push(pair[1]);
  }
  return valueSetKey(values);
}

function visitBinary(ctx, node) {
  const { ts } = ctx;
  if (isOrChain(ts, node) && !isOrChain(ts, outerParent(ts, node).parent ?? node.parent)) {
    const set = orChainSet(ctx, node);
    if (set) ctx.features.colls.push([set.key, set.display, ctx.line(node), node.getStart(ctx.sf), 1]);
  }
  recordComparison(ctx, node);
}

// ------------------------------------------------------------ 仅供评审的候选

function recordComparison(ctx, node) {
  const { ts } = ctx;
  const kind = node.operatorToken.kind;
  const negated = kind === ts.SyntaxKind.ExclamationEqualsEqualsToken || kind === ts.SyntaxKind.ExclamationEqualsToken;
  if (!negated && !EQUALS(ts).includes(kind)) return;
  for (const [subject, other] of [[node.left, node.right], [node.right, node.left]]) {
    const value = constValue(ts, other);
    const target = unwrapExpression(ts, subject);
    if (value && value.startsWith("s:") && ts.isPropertyAccessExpression(target)) {
      const op = negated ? "!==" : "===";
      ctx.features.cmps.push([`.${target.name.text} ${op} ${JSON.stringify(value.slice(2))}`, ctx.line(node)]);
      return;
    }
  }
}

/** 常量键值对 -> [分组键(值带类型前缀), 展示(不带前缀)];不是常量对返回 null。 */
function labelPair(ts, property) {
  if (!ts.isPropertyAssignment(property)) return null;
  const { name } = property;
  const key = ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) ? name.text : null;
  const value = constValue(ts, property.initializer);
  return key === null || value === null ? null : [`${key}=${value}`, `${key}=${displayValue(value)}`];
}

function visitObject(ctx, node) {
  const { ts } = ctx;
  if (node.properties.length < MIN_LABEL_PAIRS) return;
  const pairs = node.properties.map((property) => labelPair(ts, property));
  if (pairs.some((pair) => pair === null)) return;
  const sorted = [...pairs].sort((a, b) => a[0].localeCompare(b[0]));
  const display = sorted.map((pair) => pair[1]).join(", ");
  ctx.features.maps.push([JSON.stringify(sorted.map((pair) => pair[0])), `{${display}}`, ctx.line(node)]);
}

// ------------------------------------------------------------ 正则 / 调用 / 常量

function visitRegexLiteral(ctx, node) {
  const text = node.text;
  ctx.features.res.push([text.slice(1, text.lastIndexOf("/")), ctx.line(node), node.getStart(ctx.sf)]);
}

function calleeName(ts, expression) {
  const callee = unwrapExpression(ts, expression);
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  return null;
}

function visitCall(ctx, node) {
  const { ts } = ctx;
  const name = calleeName(ts, node.expression);
  if (!name) return;
  // `new Foo()` 与 `Foo()` 一样记成调用 Foo(forbid.calls 两种都管)。
  ctx.features.calls.push([name, ctx.line(node)]);
  const first = node.arguments?.[0];
  if (name === "RegExp" && first && ts.isStringLiteralLike(first)) {
    ctx.features.res.push([first.text, ctx.line(node), node.getStart(ctx.sf)]);
  }
}

function isSkippedLiteral(ts, node) {
  const parent = node.parent;
  if (!parent) return false;
  if (ts.isLiteralTypeNode(parent) || ts.isExternalModuleReference(parent)) return true;
  // 对象 / 类的键名(含 `["键"]` 计算键)不是取值字面量。
  if (parent.name === node || ts.isComputedPropertyName(parent)) return true;
  if (isSkippedAttribute(ts, parent) || isRegExpPattern(ts, node, parent)) return true;
  return ts.isCallExpression(parent) && parent.expression.kind === ts.SyntaxKind.ImportKeyword;
}

function isSkippedAttribute(ts, parent) {
  return ts.isJsxAttribute(parent) && SKIPPED_STRING_ATTRIBUTES.has(parent.name.getText());
}

/** `new RegExp("…")` 的模式串只记成正则,不再当普通字符串常量。 */
function isRegExpPattern(ts, node, parent) {
  if (!ts.isCallExpression(parent) && !ts.isNewExpression(parent)) return false;
  return parent.arguments?.[0] === node && calleeName(ts, parent.expression) === "RegExp";
}

function visitLiteral(ctx, node) {
  const { ts } = ctx;
  if (isSkippedLiteral(ts, node) || node.text.length > MAX_LITERAL_LENGTH) return;
  // 负数按负数记(`-1000` 只匹配 forbid.values 里的 -1000)。
  const negated = ts.isNumericLiteral(node) && ts.isPrefixUnaryExpression(node.parent) && node.parent.operator === ts.SyntaxKind.MinusToken;
  const target = negated ? node.parent : node;
  const value = constValue(ts, target);
  if (value !== null) ctx.features.lits.push([value, ctx.line(target), target.getStart(ctx.sf)]);
}

/** JSX 文本(去首尾空白)也是字符串常量。 */
function visitJsxText(ctx, node) {
  const text = node.text.trim();
  if (text === "" || text.length > MAX_LITERAL_LENGTH) return;
  ctx.features.lits.push([`s:${text}`, ctx.line(node), node.getStart(ctx.sf)]);
}
