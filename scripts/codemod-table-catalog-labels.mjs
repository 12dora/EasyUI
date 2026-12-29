// 转换 `table-catalog-labels`:DataTable / ClientTable 上与已安装 TABLE_LABEL_CATALOG 重复的 `labels={…}`
// (库会按语言自带这套文案,宿主那份拷贝只会过期)。
// 判定:labels 是对象字面量(或同文件 const 指向的对象字面量),叶子键 ≥ 6 个,
// 且与 zh-CN 或 en 目录文案逐键相等的比例 ≥ 70%;否则保留并说明原因。
//   - 100% 一致 → 删掉整个 labels;
//   - ≥ 70% → 改写成 `labels={{ 只含有差异的键 }}`,宿主自定义文案不丢(差异键在内联字面量之外时跳过);
//   - 与英文目录一致、但文件里没有 locale / UiLocaleProvider 时跳过(删改后会回到默认中文)。
import { lineOf, propertyNameOf, removeRangeWithLeadingSpace, resolveConstObject, unwrap, visit, libraryUse, parseSource, collectBindings } from "./codemod-ast.mjs";

const MIN_KEYS = 6;
const MIN_RATIO = 0.7;
const MAX_DEPTH = 4;
const TABLES = ["DataTable", "ClientTable"];
const CATALOG_FILE = "src/table/table-labels.ts";
const CATALOG_NAME = "TABLE_LABEL_CATALOG";

/** 把对象字面量摊平成 Map<"a.b", string | undefined>;含展开 / 计算键 / 方法时返回 null(拿不准)。 */
export function flattenLabels(ts, sf, object, resolve = () => null, lenient = false) {
  const out = new Map();
  return fill({ ts, sf, resolve, out, lenient }, object, "", 0) ? out : null;
}

function fill(env, object, prefix, depth) {
  const { ts } = env;
  if (depth > MAX_DEPTH) return false;
  for (const property of object.properties) {
    if (ts.isSpreadAssignment(property)) {
      if (!fillSpread(env, property, prefix, depth)) return false;
      continue;
    }
    if (!ts.isPropertyAssignment(property)) return false;
    const name = propertyNameOf(ts, property.name);
    if (name === null) return false;
    if (!fillValue(env, unwrap(ts, property.initializer), `${prefix}${name}`, depth)) return false;
  }
  return true;
}

/** `...IDENT` 展开:能解析成对象字面量就摊平;解析不了时,仅目录侧(lenient)忽略,宿主侧视为拿不准。 */
function fillSpread(env, property, prefix, depth) {
  const target = unwrap(env.ts, property.expression);
  const object = env.ts.isIdentifier(target) ? env.resolve(target.text) : null;
  if (object) return fill(env, object, prefix, depth + 1);
  return env.lenient;
}

function fillValue(env, value, key, depth) {
  const { ts, out } = env;
  if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
    out.set(key, value.text);
    return true;
  }
  const nested = ts.isObjectLiteralExpression(value) ? value : ts.isIdentifier(value) ? env.resolve(value.text) : null;
  if (nested) return fill(env, nested, `${key}.`, depth + 1);
  out.set(key, undefined);
  return true;
}

const catalogCache = new Map();

/** 已安装目录 → { "zh-CN": Map, en: Map };读不到 / 解析不出返回 null。 */
export function loadCatalog(ctx) {
  const source = ctx.packageText(CATALOG_FILE);
  if (source === null) return null;
  if (!catalogCache.has(source)) catalogCache.set(source, parseCatalog(ctx, source));
  return catalogCache.get(source);
}

/** 目录文件里的 const 对象字面量;本文件没有时,顺着相对路径的 import 到同包的邻近文件里找。 */
function catalogResolver(ctx, ts, sf) {
  return (name) => {
    const local = resolveConstObject(ts, sf, name)?.object;
    if (local) return local;
    const binding = collectBindings(ts, sf).get(name);
    if (binding?.kind !== "import" || !binding.module.startsWith("./")) return null;
    const sibling = ctx.packageText(`src/table/${binding.module.slice(2)}.ts`);
    if (sibling === null) return null;
    const siblingFile = parseSource(ts, binding.module, sibling);
    return resolveConstObject(ts, siblingFile, binding.imported)?.object ?? null;
  };
}

function parseCatalog(ctx, source) {
  const { ts } = ctx;
  const sf = parseSource(ts, CATALOG_FILE, source);
  const resolve = catalogResolver(ctx, ts, sf);
  const root = resolve(CATALOG_NAME);
  if (!root) return null;
  const catalog = {};
  for (const locale of ["zh-CN", "en"]) {
    const property = root.properties.find((item) => ts.isPropertyAssignment(item) && propertyNameOf(ts, item.name) === locale);
    const value = property ? unwrap(ts, property.initializer) : null;
    const object = value && ts.isIdentifier(value) ? resolve(value.text) : value;
    const flat = object && ts.isObjectLiteralExpression(object) ? flattenLabels(ts, sf, object, resolve, true) : null;
    if (!flat) return null;
    catalog[locale] = flat;
  }
  return catalog;
}

/** 候选与目录的逐键比较:取匹配更多的那种语言。 */
export function scoreLabels(candidate, catalog) {
  let best = null;
  for (const [locale, reference] of Object.entries(catalog)) {
    const differing = [...candidate].filter(([key, value]) => value === undefined || reference.get(key) !== value).map(([key]) => key);
    const matched = candidate.size - differing.length;
    if (!best || matched > best.matched) best = { locale, matched, differing, total: candidate.size };
  }
  return best;
}

function tableTag(ts, node) {
  const isTag = ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node);
  if (!isTag) return null;
  const tag = node.tagName;
  const name = ts.isIdentifier(tag) ? tag.text : ts.isPropertyAccessExpression(tag) ? tag.name.text : null;
  return TABLES.includes(name) ? { name, tag: node.tagName, attributes: node.attributes } : null;
}

function labelsAttribute(ts, attributes) {
  return attributes.properties.find((item) => ts.isJsxAttribute(item) && ts.isIdentifier(item.name) && item.name.text === "labels");
}

/** labels 属性值 → { object, constName? } 或 { reason }。 */
function labelsObject(ctx, attribute) {
  const { ts, sf } = ctx;
  const expression = attribute.initializer && ts.isJsxExpression(attribute.initializer) ? attribute.initializer.expression : null;
  const value = expression ? unwrap(ts, expression) : null;
  if (value && ts.isObjectLiteralExpression(value)) return { object: value };
  if (value && ts.isIdentifier(value)) {
    const resolved = resolveConstObject(ts, sf, value.text);
    return resolved ? { object: resolved.object, constName: value.text, declaration: resolved.declaration } : { reason: `labels={${value.text}} 无法在本文件内解析成 const 对象字面量` };
  }
  return { reason: `取值不是对象字面量或同文件 const(${value ? value.getText(sf) : "空"});确认与默认文案一致后手动删除` };
}

function judge(ctx, resolved, catalog) {
  const { ts, sf } = ctx;
  const resolve = (name) => resolveConstObject(ts, sf, name)?.object ?? null;
  const flat = flattenLabels(ts, sf, resolved.object, resolve);
  if (!flat) return { reason: "含展开 / 计算键等,无法静态比较" };
  if (flat.size < MIN_KEYS) return { reason: `只有 ${flat.size} 个键(不足 ${MIN_KEYS} 个),按宿主自定义文案保留` };
  const score = scoreLabels(flat, catalog);
  if (score.matched / score.total < MIN_RATIO) return { reason: `与目录文案只有 ${score.matched}/${score.total} 键一致(< ${MIN_RATIO * 100}%),按宿主自定义文案保留` };
  return { score };
}

/** 只保留 differing 里的键,拼成对象字面量内部文本;嵌套值不是内联字面量却含差异键时返回 null。 */
function pickDifferent(ctx, object, prefix, differing) {
  const { ts, sf } = ctx;
  const parts = [];
  for (const property of object.properties) {
    const key = `${prefix}${propertyNameOf(ts, property.name)}`;
    const value = unwrap(ts, property.initializer);
    if (ts.isObjectLiteralExpression(value)) {
      const inner = pickDifferent(ctx, value, `${key}.`, differing);
      if (inner === null) return null;
      if (inner) parts.push(`${property.name.getText(sf)}: { ${inner} }`);
    } else if (differing.has(key)) parts.push(property.getText(sf));
    else if (ts.isIdentifier(value) && [...differing].some((item) => item.startsWith(`${key}.`))) return null;
  }
  return parts.join(", ");
}

/** 语言环境:表格自己给了 locale,或本文件里有 UiLocaleProvider。 */
function hasLocaleContext(ctx, found) {
  const own = found.attributes.properties.some((item) => ctx.ts.isJsxAttribute(item) && ctx.ts.isIdentifier(item.name) && item.name.text === "locale");
  return own || ctx.text.includes("UiLocaleProvider");
}

function describeEdit(score, rewritten) {
  const base = `${score.matched}/${score.total} 键与默认(${score.locale})一致`;
  return rewritten ? `已精简 labels:${base};只保留有差异的键:${score.differing.join("、")}` : `已删 labels:${base}`;
}

/** 完全一致 → 删整个属性;有差异 → 改写成只含差异键的 labels。返回 { edit, rewritten } 或 { reason }。 */
function editFor(ctx, attribute, verdict, object) {
  const { sf } = ctx;
  if (verdict.score.differing.length === 0) return { edit: removeRangeWithLeadingSpace(ctx.text, attribute.getStart(sf), attribute.getEnd()), rewritten: false };
  const picked = pickDifferent(ctx, object, "", new Set(verdict.score.differing));
  if (!picked) return { reason: `有差异的键(${verdict.score.differing.join("、")})不在内联字面量里,无法保留,请人工处理` };
  const init = attribute.initializer;
  return { edit: { start: init.getStart(sf), end: init.getEnd(), text: `{{ ${picked} }}` }, rewritten: true };
}

function skip(state, line, reason) {
  state.notes.push({ line, kind: "skip", message: `未改 labels:${reason}` });
}

/** 来源 / 目录 / 取值 / 语言检查;通过返回 { resolved, verdict },否则返回 { reason }。 */
function inspect(ctx, found, attribute, state) {
  const use = libraryUse(ctx.ts, ctx.bindings, found.tag, found.name);
  if (!use.ok) return { reason: use.reason };
  state.catalog ??= loadCatalog(ctx) ?? false;
  if (!state.catalog) return { reason: `找不到已安装的 ${CATALOG_NAME}(需要 node_modules/@easy-enterprise/ui/${CATALOG_FILE})` };
  const resolved = labelsObject(ctx, attribute);
  const verdict = resolved.reason ? resolved : judge(ctx, resolved, state.catalog);
  if (verdict.reason) return { reason: verdict.reason };
  if (verdict.score.locale !== "zh-CN" && !hasLocaleContext(ctx, found)) {
    return { reason: `文案与英文目录一致,但本文件没有 locale / UiLocaleProvider,删改后会回到默认中文;请人工确认` };
  }
  return { resolved, verdict };
}

/** 通过检查后判断并规划删除 / 精简;任何一步拿不准就记「跳过」。 */
function planRemoval(ctx, found, attribute, state) {
  const { sf } = ctx;
  const line = lineOf(sf, attribute.getStart(sf));
  const checked = inspect(ctx, found, attribute, state);
  if (checked.reason) return skip(state, line, checked.reason);
  const plan = editFor(ctx, attribute, checked.verdict, checked.resolved.object);
  if (plan.reason) return skip(state, line, plan.reason);
  state.removed.push({ attribute, constName: checked.resolved.constName, declaration: checked.resolved.declaration });
  state.edits.push(plan.edit);
  state.notes.push({ line, kind: "info", message: describeEdit(checked.verdict.score, plan.rewritten) });
  return undefined;
}

function handleTable(ctx, found, state) {
  const attribute = labelsAttribute(ctx.ts, found.attributes);
  if (attribute) planRemoval(ctx, found, attribute, state);
}

/** 被删 labels 引用的常量如果没有别的引用了,提示可以删。 */
function unusedConstNotes(ctx, removed) {
  const { ts, sf } = ctx;
  const notes = [];
  for (const name of new Set(removed.map((item) => item.constName).filter(Boolean))) {
    const removedAttributes = removed.filter((item) => item.constName === name).map((item) => item.attribute);
    let refs = 0;
    visit(ts, sf, (node) => {
      if (removedAttributes.includes(node)) return false;
      if (ts.isIdentifier(node) && node.text === name && !ts.isVariableDeclaration(node.parent)) refs += 1;
      return undefined;
    });
    if (refs === 0) notes.push({ line: lineOf(sf, removed.find((item) => item.constName === name).declaration.getStart(sf)), kind: "info", message: `常量 ${name} 在本文件内已无引用,确认没有别处使用后可以删除` });
  }
  return notes;
}

export const tableCatalogLabelsTransform = {
  name: "table-catalog-labels",
  summary: "DataTable / ClientTable 的 labels 与 TABLE_LABEL_CATALOG 完全一致则删除,基本一致(≥70%、≥6 键)则只保留有差异的键",
  triggers: ["labels"],
  transform(ctx) {
    const state = { edits: [], notes: [], removed: [], catalog: undefined };
    visit(ctx.ts, ctx.sf, (node) => {
      const found = tableTag(ctx.ts, node);
      if (found) handleTable(ctx, found, state);
    });
    return { edits: state.edits, notes: [...state.notes, ...unusedConstNotes(ctx, state.removed)] };
  },
};
