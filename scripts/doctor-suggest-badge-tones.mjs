// `suggest-badge-usage` 的色调 / 分类用法抽取(TypeScript 语法树版):与 eslint-plugin-easy-ui/badge-usage-tones.mjs 对应,
// 把语法树翻成同一种「徽标描述」的 tones / category / label 字段,判定都在 badge-usage-matcher.mjs。
import {
  CATEGORY_ONLY_TONE,
  CELL_TAGS,
  DOT_COMPONENTS,
  LABEL_SIBLING_TAGS,
  MARKER_REMOVED,
  REMOVED_BADGE_TONES,
  TONE_MAP_NAME,
  TONE_MAX_DEPTH,
  TONE_PROP_BY_COMPONENT,
  TONE_TYPE_NAMES,
  trailingColonLabel,
} from "./eslint-plugin-easy-ui/badge-usage-matcher.mjs";
import { attrOf, propertyNameOf, stringValue, unwrap, walk } from "./doctor-suggest-ast.mjs";

/** 同文件里只声明了一次的 `const NAME = <初始值>`:名字 → 初始值节点(重名的不算,避免认错作用域)。 */
export function collectConsts(ctx) {
  const { ts } = ctx;
  const found = new Map();
  walk(ts, ctx.sf, (node) => {
    if (!ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name) || !node.initializer) return;
    const isConst = (node.parent.flags & ts.NodeFlags.Const) !== 0;
    found.set(node.name.text, found.has(node.name.text) || !isConst ? null : node.initializer);
  });
  for (const [name, init] of found) if (init === null) found.delete(name);
  return found;
}

/** `X[key]` / `X.key`,X 是同文件常量里的对象字面量时,取这个对象;否则 null。 */
function constObjectOf(ctx, node, consts) {
  const { ts } = ctx;
  if (!(ts.isElementAccessExpression(node) || ts.isPropertyAccessExpression(node)) || !ts.isIdentifier(node.expression)) return null;
  const init = consts?.get(node.expression.text);
  const target = init ? unwrap(ctx, init) : null;
  return target && ts.isObjectLiteralExpression(target) ? target : null;
}

function isLogical(ts, node) {
  if (!ts.isBinaryExpression(node)) return false;
  return [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind);
}

/** 三元 / `&&` / `||` / `??`:逐个分支往下找。处理了返回 true。 */
function branchLeaves(ts, node, next) {
  if (ts.isConditionalExpression(node)) {
    next(node.whenTrue);
    next(node.whenFalse);
    return true;
  }
  if (!isLogical(ts, node)) return false;
  if (node.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken) next(node.left);
  next(node.right);
  return true;
}

/** 同文件常量:标识符、`TONE[key]` 继续往常量的初始值里找。处理了返回 true。 */
function constLeaves(ctx, node, consts, next) {
  if (ctx.ts.isIdentifier(node) && consts?.has(node.text)) {
    next(consts.get(node.text));
    return true;
  }
  const object = constObjectOf(ctx, node, consts);
  if (object) object.properties.forEach((p) => ctx.ts.isPropertyAssignment(p) && next(p.initializer));
  return object !== null;
}

/**
 * 表达式里可能是色调的字符串字面量:条件分支、`&&` / `||` / `??` 的取值分支;
 * 给了 consts 时,同文件常量(`tone={x}`、`TONE[key]`)继续往里找。
 */
export function stringLeaves(ctx, expr, out = [], consts = null, depth = 0) {
  const node = unwrap(ctx, expr);
  if (depth > TONE_MAX_DEPTH) return out;
  const next = (child) => stringLeaves(ctx, child, out, consts, depth + 1);
  if (branchLeaves(ctx.ts, node, next) || constLeaves(ctx, node, consts, next)) return out;
  const text = stringValue(ctx, node);
  if (text !== null) out.push(text);
  return out;
}

function attrExpression(ctx, opening, name) {
  const init = attrOf(ctx, opening, name)?.initializer;
  if (!init) return null;
  return ctx.ts.isJsxExpression(init) ? init.expression : init;
}

/** 元素上色调属性(`tone`,EnterpriseDependencyCard 是 `statusTone`)里的字面量。 */
export function toneLiterals(ctx, opening, name, consts) {
  const prop = Object.hasOwn(TONE_PROP_BY_COMPONENT, name) ? TONE_PROP_BY_COMPONENT[name] : "tone";
  const expr = attrExpression(ctx, opening, prop);
  return expr ? stringLeaves(ctx, expr, [], consts) : [];
}

function objectLeaves(ctx, expr, out = []) {
  const { ts } = ctx;
  const node = unwrap(ctx, expr);
  if (ts.isObjectLiteralExpression(node)) out.push(node);
  else if (ts.isConditionalExpression(node)) {
    objectLeaves(ctx, node.whenTrue, out);
    objectLeaves(ctx, node.whenFalse, out);
  } else if (ts.isBinaryExpression(node)) {
    objectLeaves(ctx, node.left, out);
    objectLeaves(ctx, node.right, out);
  }
  return out;
}

function propertyValue(ctx, object, name) {
  const prop = object.properties.find((item) => ctx.ts.isPropertyAssignment(item) && propertyNameOf(ctx, item) === name);
  return prop ? prop.initializer : null;
}

/** `<ListRow leading={{ kind: "dot", tone }} />` 里圆点的 tone 字面量。 */
export function dotToneLiterals(ctx, opening, name, consts) {
  if (!Object.hasOwn(DOT_COMPONENTS, name)) return [];
  const expr = attrExpression(ctx, opening, DOT_COMPONENTS[name]);
  const out = [];
  for (const object of expr ? objectLeaves(ctx, expr) : []) {
    const kind = propertyValue(ctx, object, "kind");
    const tone = propertyValue(ctx, object, "tone");
    if (kind && tone && stringValue(ctx, unwrap(ctx, kind)) === "dot") stringLeaves(ctx, tone, out, consts);
  }
  return out;
}

export function isCategoryVariant(ctx, opening) {
  const expr = attrExpression(ctx, opening, "variant");
  return expr ? stringValue(ctx, unwrap(ctx, expr)) === "category" : false;
}

function textOf(ctx, element) {
  const parts = element.children.map((child) => {
    if (ctx.ts.isJsxText(child)) return child.text;
    return ctx.ts.isJsxExpression(child) && child.expression ? (stringValue(ctx, unwrap(ctx, child.expression)) ?? "") : "";
  });
  return parts.join("").replace(/\s+/g, " ").trim();
}

function isMeaningful(ctx, child) {
  if (ctx.ts.isJsxText(child)) return !child.containsOnlyTriviaWhiteSpaces;
  return !(ctx.ts.isJsxExpression(child) && !child.expression);
}

function labelBefore(ctx, siblings, slot) {
  const prev = siblings[siblings.indexOf(slot) - 1];
  if (!prev) return null;
  if (ctx.ts.isJsxText(prev)) return trailingColonLabel(prev.text);
  if (!ctx.ts.isJsxElement(prev)) return null;
  return LABEL_SIBLING_TAGS.has(prev.openingElement.tagName.getText(ctx.sf)) ? textOf(ctx, prev) : null;
}

function directSlot(ctx, node) {
  const { ts } = ctx;
  let slot = node;
  while (slot.parent && (ts.isJsxExpression(slot.parent) || ts.isConditionalExpression(slot.parent) || ts.isParenthesizedExpression(slot.parent) || ts.isBinaryExpression(slot.parent))) slot = slot.parent;
  return slot;
}

function cellLabel(ctx, parent, siblings) {
  const isCell = CELL_TAGS.has(parent.openingElement.tagName.getText(ctx.sf)) && siblings.length === 1;
  if (!isCell || !parent.parent || !ctx.ts.isJsxElement(parent.parent)) return null;
  return labelBefore(ctx, parent.parent.children.filter((child) => isMeaningful(ctx, child)), parent);
}

function siblingLabel(ctx, parent, slot) {
  const siblings = parent.children.filter((child) => isMeaningful(ctx, child));
  return labelBefore(ctx, siblings, slot) ?? cellLabel(ctx, parent, siblings);
}

/** 字段标签:父元素的 `label=`、前面的「来源：」文字或 dt / th / label;徽标独占 dd / td 单元格时看单元格前面的 dt / th。 */
export function fieldLabelOf(ctx, node) {
  const slot = directSlot(ctx, node);
  const parent = slot.parent && ctx.ts.isJsxElement(slot.parent) ? slot.parent : null;
  if (!parent) return null;
  const own = attrExpression(ctx, parent.openingElement, "label");
  const ownText = own ? stringValue(ctx, unwrap(ctx, own)) : null;
  return ownText ?? siblingLabel(ctx, parent, slot);
}

function toneTypeOf(ctx, type) {
  let found = null;
  walk(ctx.ts, type, (node) => {
    if (ctx.ts.isTypeReferenceNode(node) && ctx.ts.isIdentifier(node.typeName) && TONE_TYPE_NAMES.includes(node.typeName.text)) found = node.typeName.text;
  });
  return found;
}

/** 初始值里的色调字面量:对象字面量取各属性值,其余(标量 / 三元)直接取。 */
function initTones(ctx, init, consts) {
  const value = unwrap(ctx, init);
  if (!ctx.ts.isObjectLiteralExpression(value)) return stringLeaves(ctx, value, [], consts);
  return value.properties.flatMap((p) => (ctx.ts.isPropertyAssignment(p) ? stringLeaves(ctx, p.initializer, [], consts) : []));
}

/** 变量声明里的色调字面量(规则见 ESTree 侧同名函数):注解为 BadgeTone / ListDotTone,或名字像色调表且含旧名。返回 { tones, dot } 或 null。 */
export function toneMapDescriptor(ctx, declaration, consts) {
  const { ts } = ctx;
  if (!ts.isIdentifier(declaration.name) || !declaration.initializer) return null;
  const type = declaration.type ? toneTypeOf(ctx, declaration.type) : null;
  if (type) return { tones: initTones(ctx, declaration.initializer, consts), dot: type === "ListDotTone" };
  const object = unwrap(ctx, declaration.initializer);
  if (!TONE_MAP_NAME.test(declaration.name.text) || !ts.isObjectLiteralExpression(object)) return null;
  const tones = initTones(ctx, object, consts);
  if (tones.includes(CATEGORY_ONLY_TONE) || !tones.some((tone) => MARKER_REMOVED.has(tone))) return null;
  return { tones: tones.filter((tone) => Object.hasOwn(REMOVED_BADGE_TONES, tone)), dot: false };
}
