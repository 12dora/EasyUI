// easy-ui/badge-usage 的 ESTree 侧抽取:色调字面量、分类用法、字段标签。
// 只把语法树翻成 badge-usage-matcher.mjs 里「徽标描述」的 tones / category / label 字段,判定都在 matcher 里。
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
} from "./badge-usage-matcher.mjs";

const TYPE_WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression"]);

function unwrap(node) {
  let current = node;
  while (current && TYPE_WRAPPERS.has(current.type)) current = current.expression;
  return current;
}

function stringOf(node) {
  const inner = unwrap(node);
  if (inner?.type === "Literal" && typeof inner.value === "string") return inner.value;
  return inner?.type === "TemplateLiteral" && inner.expressions.length === 0 ? (inner.quasis[0]?.value.cooked ?? undefined) : undefined;
}

function walkAst(node, visit) {
  if (!node || typeof node.type !== "string") return;
  visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === "parent") continue;
    if (Array.isArray(value)) value.forEach((child) => walkAst(child, visit));
    else if (value && typeof value === "object") walkAst(value, visit);
  }
}

/** 同文件里只声明了一次的 `const NAME = <初始值>`:名字 → 初始值节点(重名的不算,避免认错作用域)。 */
export function collectConsts(program) {
  const found = new Map();
  walkAst(program, (node) => {
    if (node.type !== "VariableDeclarator" || node.id.type !== "Identifier" || !node.init) return;
    const isConst = node.parent?.type === "VariableDeclaration" && node.parent.kind === "const";
    found.set(node.id.name, found.has(node.id.name) || !isConst ? null : node.init);
  });
  for (const [name, init] of found) if (init === null) found.delete(name);
  return found;
}

/** `X[key]` / `X.key`,X 是同文件常量里的对象字面量时,取这个对象;否则 null。 */
function constObjectOf(node, consts) {
  if (node.type !== "MemberExpression" || node.object.type !== "Identifier") return null;
  const target = unwrap(consts?.get(node.object.name));
  return target?.type === "ObjectExpression" ? target : null;
}

/** 三元 / `&&` / `||` / `??`:逐个分支往下找。处理了返回 true。 */
function branchLeaves(inner, next) {
  if (inner.type === "ConditionalExpression") {
    next(inner.consequent);
    next(inner.alternate);
    return true;
  }
  if (inner.type !== "LogicalExpression") return false;
  if (inner.operator !== "&&") next(inner.left);
  next(inner.right);
  return true;
}

/** 同文件常量:标识符、`TONE[key]` 继续往常量的初始值里找。处理了返回 true。 */
function constLeaves(inner, consts, next) {
  if (inner.type === "Identifier" && consts?.has(inner.name)) {
    next(consts.get(inner.name));
    return true;
  }
  const object = constObjectOf(inner, consts);
  if (object) object.properties.forEach((property) => property.type === "Property" && next(property.value));
  return object !== null;
}

/**
 * 表达式里可能是色调的字符串字面量:条件分支、`&&` / `||` / `??` 的取值分支;
 * 给了 consts 时,同文件常量(`tone={x}`、`TONE[key]`)继续往里找。
 */
export function stringLeaves(node, out = [], consts = null, depth = 0) {
  const inner = unwrap(node);
  if (!inner || depth > TONE_MAX_DEPTH) return out;
  const next = (child) => stringLeaves(child, out, consts, depth + 1);
  if (branchLeaves(inner, next) || constLeaves(inner, consts, next)) return out;
  const text = stringOf(inner);
  if (text !== undefined) out.push(text);
  return out;
}

function attribute(opening, name) {
  return opening.attributes.find((item) => item.type === "JSXAttribute" && item.name.name === name);
}

function attributeExpression(attr) {
  if (!attr?.value) return undefined;
  return attr.value.type === "JSXExpressionContainer" ? attr.value.expression : attr.value;
}

/** 元素上色调属性(`tone`,EnterpriseDependencyCard 是 `statusTone`)里的字面量。 */
export function toneLiterals(opening, name, consts) {
  const prop = Object.hasOwn(TONE_PROP_BY_COMPONENT, name) ? TONE_PROP_BY_COMPONENT[name] : "tone";
  return stringLeaves(attributeExpression(attribute(opening, prop)), [], consts);
}

/** `<ListRow leading={{ kind: "dot", tone }} />` 里圆点的 tone 字面量(穿过三元 / `&&` / `||` 里的多个对象)。 */
export function dotToneLiterals(opening, name, consts) {
  if (!Object.hasOwn(DOT_COMPONENTS, name)) return [];
  const out = [];
  for (const object of objectLeaves(attributeExpression(attribute(opening, DOT_COMPONENTS[name])))) {
    const kind = object.properties.find((p) => p.type === "Property" && propertyKey(p) === "kind");
    const tone = object.properties.find((p) => p.type === "Property" && propertyKey(p) === "tone");
    if (kind && tone && stringOf(kind.value) === "dot") stringLeaves(tone.value, out, consts);
  }
  return out;
}

function propertyKey(property) {
  if (property.computed) return undefined;
  return property.key.type === "Identifier" ? property.key.name : stringOf(property.key);
}

function objectLeaves(node, out = []) {
  const inner = unwrap(node);
  if (!inner) return out;
  if (inner.type === "ObjectExpression") out.push(inner);
  else if (inner.type === "ConditionalExpression") {
    objectLeaves(inner.consequent, out);
    objectLeaves(inner.alternate, out);
  } else if (inner.type === "LogicalExpression") {
    objectLeaves(inner.left, out);
    objectLeaves(inner.right, out);
  }
  return out;
}

export function isCategoryVariant(opening) {
  return stringOf(attributeExpression(attribute(opening, "variant"))) === "category";
}

function textOf(element) {
  const parts = element.children.map((child) => {
    if (child.type === "JSXText") return child.value;
    return child.type === "JSXExpressionContainer" ? (stringOf(child.expression) ?? "") : "";
  });
  return parts.join("").replace(/\s+/g, " ").trim();
}

function isMeaningful(child) {
  if (child.type === "JSXText") return child.value.trim() !== "";
  return !(child.type === "JSXExpressionContainer" && child.expression.type === "JSXEmptyExpression");
}

/** 前一个兄弟是 dt / th / label 元素,或以冒号结尾的文字(「来源：<Badge>」)时,取它的文字。 */
function labelBefore(siblings, slot) {
  const prev = siblings[siblings.indexOf(slot) - 1];
  if (!prev) return null;
  if (prev.type === "JSXText") return trailingColonLabel(prev.value);
  if (prev.type !== "JSXElement") return null;
  const tag = prev.openingElement.name;
  return tag.type === "JSXIdentifier" && LABEL_SIBLING_TAGS.has(tag.name) ? textOf(prev) : null;
}

function directSlot(element) {
  let slot = element;
  while (slot.parent && ["LogicalExpression", "ConditionalExpression", "JSXExpressionContainer"].includes(slot.parent.type)) slot = slot.parent;
  return slot;
}

/** 徽标独占 dd / td 单元格时,单元格前面的 dt / th。 */
function cellLabel(parent, siblings) {
  const tag = parent.openingElement.name;
  const isCell = tag.type === "JSXIdentifier" && CELL_TAGS.has(tag.name) && siblings.length === 1;
  if (!isCell || parent.parent?.type !== "JSXElement") return null;
  return labelBefore(parent.parent.children.filter(isMeaningful), parent);
}

function siblingLabel(parent, slot) {
  const siblings = parent.children.filter(isMeaningful);
  return labelBefore(siblings, slot) ?? cellLabel(parent, siblings);
}

/**
 * 字段标签:父元素的 `label=` 属性(Field / Descriptions.Item …)、前面的「来源：」文字或 dt / th / label;
 * 徽标独占 dd / td 单元格时,看单元格前面的 dt / th。找不到返回 null。
 */
export function fieldLabelOf(element) {
  const slot = directSlot(element);
  const parent = slot.parent?.type === "JSXElement" ? slot.parent : null;
  if (!parent) return null;
  const own = stringOf(attributeExpression(attribute(parent.openingElement, "label")));
  return own ?? siblingLabel(parent, slot);
}

function toneTypeOf(type) {
  let found = null;
  walkAst(type, (node) => {
    const name = node.type === "TSTypeReference" && node.typeName.type === "Identifier" ? node.typeName.name : null;
    if (TONE_TYPE_NAMES.includes(name)) found = name;
  });
  return found;
}

/** 初始值里的色调字面量:对象字面量取各属性值,其余(标量 / 三元)直接取。 */
function initTones(init, consts) {
  const value = unwrap(init);
  if (value.type !== "ObjectExpression") return stringLeaves(value, [], consts);
  return value.properties.flatMap((property) => (property.type === "Property" ? stringLeaves(property.value, [], consts) : []));
}

/**
 * 变量声明里的色调字面量,两种来源:
 *  1. 注解为 BadgeTone / ListDotTone(`const t: BadgeTone = ok ? "a" : "b"`、`Record<K, BadgeTone>` 的对象);
 *  2. 名字像色调表(`STATUS_TONE`、`DOT_TONE`、`toneMap`)的对象字面量,值里有旧色调名(amber / faint / ink / pending /
 *     signal / evergreen)时整张表查(顺带 bond);分类色表(含 plum)与只含 bond 的表不报。
 * 返回 { node, tones, dot } 或 null。
 */
export function toneMapDescriptor(declarator, consts) {
  if (declarator.id.type !== "Identifier" || !declarator.init) return null;
  const type = declarator.id.typeAnnotation ? toneTypeOf(declarator.id.typeAnnotation) : null;
  if (type) return { node: declarator, tones: initTones(declarator.init, consts), dot: type === "ListDotTone" };
  const object = unwrap(declarator.init);
  if (!TONE_MAP_NAME.test(declarator.id.name) || object?.type !== "ObjectExpression") return null;
  const tones = initTones(object, consts);
  if (tones.includes(CATEGORY_ONLY_TONE) || !tones.some((tone) => MARKER_REMOVED.has(tone))) return null;
  return { node: declarator, tones: tones.filter((tone) => Object.hasOwn(REMOVED_BADGE_TONES, tone)), dot: false };
}
