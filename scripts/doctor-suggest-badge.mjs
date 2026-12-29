// `easyui-doctor --suggest` 的徽标用法检测器(suggest-badge-usage):与 eslint 规则 `easy-ui/badge-usage`
// 共用 badge-usage-matcher.mjs 的判定 —— 这里只把 TypeScript 语法树翻成同一种「徽标描述」。
// 只盯 Badge / StatusBadge(按名字,与规则一致);测试 / 故事文件不扫。
import {
  BADGE_FIXES,
  DEFAULT_BADGE_COMPONENTS,
  DOT_COMPONENTS,
  TONE_PROP_BY_COMPONENT,
  classifyBadge,
  classifyMarker,
  formatBadgeMessage,
  isCardTag,
  overflowFindings,
} from "./eslint-plugin-easy-ui/badge-usage-matcher.mjs";
import { collectConsts, dotToneLiterals, fieldLabelOf, isCategoryVariant, toneLiterals, toneMapDescriptor } from "./doctor-suggest-badge-tones.mjs";
import { isLibraryModule, jsxOpening, lineOf, propertyNameOf, stringValue, tagName, unwrap, walk } from "./doctor-suggest-ast.mjs";

const ID = "suggest-badge-usage";
const WATCHED = new Set(DEFAULT_BADGE_COMPONENTS);
const TONE_ONLY = new Set(Object.keys(TONE_PROP_BY_COMPONENT));
const DOT_ONLY = new Set(Object.keys(DOT_COMPONENTS));
const SKIPPED_FILE = /\.(?:test|spec|stories)\.[^/]+$/;
const COLUMN_IDENTITY_KEYS = new Set(["title", "dataIndex", "key"]);

function collapse(text) {
  return text.replace(/\s+/g, " ").trim();
}

function shortName(ctx, opening) {
  return tagName(ctx, opening).split(".").pop();
}

/** 子节点里的字面文字拼成一段。 */
function childTexts(ctx, node) {
  if (!ctx.ts.isJsxElement(node)) return [];
  const parts = node.children.map((child) => {
    if (ctx.ts.isJsxText(child)) return child.text;
    return ctx.ts.isJsxExpression(child) && child.expression ? (stringValue(ctx, unwrap(ctx, child.expression)) ?? "") : "";
  });
  const text = collapse(parts.join(""));
  return text ? [text] : [];
}

function labelTexts(ctx, opening) {
  const attr = opening.attributes.properties.find((a) => ctx.ts.isJsxAttribute(a) && a.name.getText(ctx.sf) === "labels");
  const expr = attr?.initializer && ctx.ts.isJsxExpression(attr.initializer) ? attr.initializer.expression : undefined;
  if (!expr || !ctx.ts.isObjectLiteralExpression(unwrap(ctx, expr))) return [];
  return unwrap(ctx, expr)
    .properties.map((p) => (ctx.ts.isPropertyAssignment(p) ? stringValue(ctx, unwrap(ctx, p.initializer)) : null))
    .filter((text) => text !== null)
    .map(collapse);
}

function isSlotWrapper(ctx, node) {
  const { ts } = ctx;
  if (ts.isJsxExpression(node) || ts.isConditionalExpression(node) || ts.isParenthesizedExpression(node)) return true;
  return ts.isBinaryExpression(node) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind);
}

function slotOf(ctx, node) {
  let slot = node;
  let conditional = null;
  while (slot.parent && isSlotWrapper(ctx, slot.parent)) {
    if (ctx.ts.isConditionalExpression(slot.parent)) conditional = slot.parent;
    slot = slot.parent;
  }
  const parent = slot.parent && ctx.ts.isJsxElement(slot.parent) ? slot.parent : null;
  return { slot, parent, slotKey: conditional ?? slot };
}

function isMeaningful(ctx, child) {
  if (ctx.ts.isJsxText(child)) return !child.containsOnlyTriviaWhiteSpaces;
  return !(ctx.ts.isJsxExpression(child) && !child.expression);
}

function elementTag(ctx, node) {
  const opening = jsxOpening(ctx, node);
  return opening && !ctx.ts.isJsxOpeningElement(node) ? tagName(ctx, opening) : null;
}

function placement(ctx, node) {
  const { slot, parent, slotKey } = slotOf(ctx, node);
  if (!parent) return { parentTag: null, onlyChild: false, prevSiblingTag: null, rowKey: null, slotKey };
  const siblings = parent.children.filter((child) => isMeaningful(ctx, child));
  const prev = siblings[siblings.indexOf(slot) - 1];
  return {
    parentTag: tagName(ctx, parent.openingElement),
    onlyChild: siblings.length === 1,
    prevSiblingTag: prev ? elementTag(ctx, prev) : null,
    rowKey: parent,
    slotKey,
  };
}

function propertyOf(ctx, object, name) {
  return object.properties.find((p) => propertyNameOf(ctx, p) === name);
}

function propString(ctx, object, name) {
  const prop = propertyOf(ctx, object, name);
  if (!prop || !ctx.ts.isPropertyAssignment(prop)) return undefined;
  const value = unwrap(ctx, prop.initializer);
  if (ctx.ts.isArrayLiteralExpression(value)) {
    const last = value.elements.at(-1);
    return last ? (stringValue(ctx, unwrap(ctx, last)) ?? undefined) : undefined;
  }
  return stringValue(ctx, value) ?? undefined;
}

/** fn 是 `render` 的值(`render: () => …` 或方法简写 `render() {}`)时返回承载它的属性 / 方法节点。 */
function renderHolder(ctx, fn) {
  const { ts } = ctx;
  if (ts.isMethodDeclaration(fn)) return propertyNameOf(ctx, fn) === "render" ? fn : null;
  const holder = fn.parent;
  if (!ts.isPropertyAssignment(holder) || holder.initializer !== fn) return null;
  return propertyNameOf(ctx, holder) === "render" ? holder : null;
}

/** render 函数所在的列对象(有 title / dataIndex / key);不是列返回 null。 */
function columnOwning(ctx, fn) {
  const object = renderHolder(ctx, fn)?.parent;
  if (!object || !ctx.ts.isObjectLiteralExpression(object)) return null;
  return object.properties.some((p) => COLUMN_IDENTITY_KEYS.has(propertyNameOf(ctx, p))) ? object : null;
}

function factoryOf(ctx, object) {
  const call = object.parent;
  if (!call || !ctx.ts.isCallExpression(call) || call.arguments[0] !== object) return undefined;
  const callee = call.expression;
  if (ctx.ts.isIdentifier(callee)) return callee.text;
  return ctx.ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
}

function columnInfo(ctx, object) {
  return {
    key: propString(ctx, object, "dataIndex") ?? propString(ctx, object, "key"),
    title: propString(ctx, object, "title"),
    align: propString(ctx, object, "align"),
    factory: factoryOf(ctx, object),
  };
}

function isFunctionLike(ctx, node) {
  return ctx.ts.isArrowFunction(node) || ctx.ts.isFunctionExpression(node) || ctx.ts.isMethodDeclaration(node);
}

function enclosing(ctx, node) {
  let column = null;
  let cardKey = null;
  for (let current = node.parent; current; current = current.parent) {
    if (!cardKey && ctx.ts.isJsxElement(current) && isCardTag(tagName(ctx, current.openingElement))) cardKey = current;
    if (!column && isFunctionLike(ctx, current)) column = columnOwning(ctx, current);
  }
  return { column: column ? columnInfo(ctx, column) : null, cardKey };
}

function describeBadge(ctx, node, name, consts) {
  const opening = jsxOpening(ctx, node);
  const texts = [...childTexts(ctx, node), ...(name === "StatusBadge" ? labelTexts(ctx, opening) : [])];
  return {
    name,
    texts,
    tones: toneLiterals(ctx, opening, name, consts),
    category: isCategoryVariant(ctx, opening),
    label: fieldLabelOf(ctx, node),
    ...placement(ctx, node),
    ...enclosing(ctx, node),
    node,
  };
}

/** defineStatusMap({ key: { label } }) 里的 label。 */
function statusMapEntries(ctx, call) {
  const arg = call.arguments[0] ? unwrap(ctx, call.arguments[0]) : null;
  const callee = call.expression;
  if (!ctx.ts.isIdentifier(callee) || callee.text !== "defineStatusMap" || !arg || !ctx.ts.isObjectLiteralExpression(arg)) return [];
  return arg.properties.flatMap((p) => {
    const value = ctx.ts.isPropertyAssignment(p) ? unwrap(ctx, p.initializer) : null;
    const label = value && ctx.ts.isObjectLiteralExpression(value) ? propertyOf(ctx, value, "label") : null;
    const text = label && ctx.ts.isPropertyAssignment(label) ? stringValue(ctx, unwrap(ctx, label.initializer)) : null;
    return text === null ? [] : [{ name: "defineStatusMap", texts: [collapse(text)], column: null, node: label }];
  });
}

/** JSX 上写了的属性名与有没有 `{...props}` 展开。 */
function attributesOf(ctx, opening) {
  const attrs = new Set();
  let spread = false;
  for (const attr of opening.attributes.properties) {
    if (ctx.ts.isJsxSpreadAttribute(attr)) spread = true;
    else if (ctx.ts.isJsxAttribute(attr)) attrs.add(attr.name.getText(ctx.sf));
  }
  return { attrs, spread };
}

/** 标记描述(Delta / antd Tag):写了的属性名、有没有展开、Tag 是否来自 antd、Delta 是否来自本库(具名导入);其余元素返回 null。 */
function markerOf(ctx, node) {
  const opening = jsxOpening(ctx, node);
  const imported = ctx.imports.get(tagName(ctx, opening));
  const fromAntd = imported?.module === "antd" && imported.name === "Tag";
  const fromLibrary = imported?.name === "Delta" && isLibraryModule(imported.module);
  if (!fromAntd && !fromLibrary) return null;
  return { name: fromAntd ? "Tag" : "Delta", ...attributesOf(ctx, opening), fromAntd, fromLibrary, node };
}

function collect(ctx) {
  const badges = [];
  const labels = [];
  const markers = [];
  // 同文件常量;自己已经按色调表报过的(类型注解 / 名字像色调表)不再从使用处重复报。
  const allConsts = collectConsts(ctx);
  const consts = new Map([...allConsts].filter(([, init]) => !toneMapDescriptor(ctx, init.parent, allConsts)));
  walk(ctx.ts, ctx.sf, (node) => {
    if (ctx.ts.isCallExpression(node)) labels.push(...statusMapEntries(ctx, node));
    if (ctx.ts.isVariableDeclaration(node)) {
      const map = toneMapDescriptor(ctx, node, allConsts);
      if (map) labels.push({ name: "toneMap", texts: [], column: null, dot: map.dot, tones: map.tones, node });
    }
    if (!ctx.ts.isJsxElement(node) && !ctx.ts.isJsxSelfClosingElement(node)) return;
    const name = shortName(ctx, jsxOpening(ctx, node));
    const marker = markerOf(ctx, node);
    if (marker) markers.push(marker);
    if (WATCHED.has(name)) badges.push(describeBadge(ctx, node, name, consts));
    else if (DOT_ONLY.has(name)) labels.push({ name, texts: [], column: null, dot: true, tones: dotToneLiterals(ctx, jsxOpening(ctx, node), name, consts), node });
    else if (TONE_ONLY.has(name)) labels.push({ name, texts: [], column: null, tones: toneLiterals(ctx, jsxOpening(ctx, node), name, consts), node });
  });
  return { badges, labels, markers };
}

function toFinding(ctx, node, { messageId, data }) {
  return { id: ID, file: ctx.file, line: lineOf(ctx, node), detail: formatBadgeMessage(messageId, data), fix: BADGE_FIXES[messageId] };
}

/** 徽标用错的地方:长文字、单独成行 / 标题装饰、非状态列、一行 / 一张卡片超过 3 枚、属性徽标、Delta 缺 caption、antd Tag 当徽标。 */
export function detectBadgeUsage(ctx) {
  if (SKIPPED_FILE.test(ctx.file)) return [];
  const { badges, labels, markers } = collect(ctx);
  const single = [...badges, ...labels].flatMap((entry) => classifyBadge(entry).map((finding) => toFinding(ctx, entry.node, finding)));
  const overflow = overflowFindings(badges).map((finding) => toFinding(ctx, finding.entry.node, finding));
  const marked = markers.flatMap((marker) => classifyMarker(marker).map((finding) => toFinding(ctx, marker.node, finding)));
  return [...single, ...overflow, ...marked];
}
