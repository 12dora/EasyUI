// 转换 `form-span`(0.44.0,等宽列栅格):字段跨度由档位 `"xs" | "sm" | "md" | "lg" | "full"` 改为跨列数 `1 | 2 | "full"`(缺省 1)。
//   <Field span="xs" | "sm" | "md">   → <Field>(缺省 1 列)
//   <FormField span="sm"><FieldInput/> → <FormField>(控件缺省 1)
//   <FormField span="sm"><FieldTextArea/> → <FormField span={1}>(控件缺省不是 1:删掉会变宽;md 写 span={1},
//                                          多行文本 / 单选行组 / 勾选组写 span={2},都标待办;看不出控件同样写明)
//   <FormField span="lg">             → <FormField span={2}>
//   <FormGridItem span="md">          → <FormGridItem span={1}>(FormGridItem 缺省整行,所以写明 1)
//   spanPrefer=…                      → 删除
//   withFormFieldDefaultSpan(X, "md") → withFormFieldDefaultSpan(X, 1);"lg" → 2
//   withFormFieldPreferredSpan(X, …)  → X(连同只剩这一处用途的 import)
//   FORM_COLUMN_UNIT                  → FORM_COLUMN_MIN(导入与引用,值 6.5rem → 12rem,标注意)
//   formGridSpanClass / useFormGridSpanClass / useFormGridCellProps 的字面量档位同上换算,useFormGridCellProps 的第二个参数(偏好档)删除
// 只改确认来自 @easy-enterprise/ui 的组件与函数(任意子路径、别名、命名空间);`span="full"` 不动。
// 每个原来写 `span="md"` 的文本输入字段(FieldInput / Input / 看不出控件)标「待办」:名称 / 编号这类长内容改 `span={2}`(人来定)。
// 「注意」清单:每个文件里未写 span 的 FieldInput 字段(原缺省 md,现在 1 列)、没声明缺省跨度的 EntityPicker 宿主包装件。
// 不能机械改的标「待办」:宿主组件上的旧档位(多半转发给 Field)、props 类型里写死的旧档位、非字面量参数、
// 已删除的 FORM_GRID_SPAN_TRACKS / FORM_COLUMN_UNIT_REM / captionedBooleanSpan / auditFormRowWasteInPage,
// 以及字符串里的 data-form-span-pref / data-form-row-alone / form-row-waste / 写死的跨度类 / 32rem 档。
// 第三方组件(antd `Col` / `Descriptions.Item` 等)的 `span` 是另一回事,一律不碰。
import { isLibrarySpecifier, lineOf, removeRangeWithLeadingSpace, visit } from "./codemod-ast.mjs";
import { isLibraryCallee, referencesOf, removeSpecifier } from "./codemod-form-grid.mjs";
import { attributeName, libraryExportName } from "./codemod-test-id-props.mjs";
import { fieldControls, isWideWhenMd, nonOneControl, planEntityPickerWrappers, wrapsLibraryFieldInput, wrapsTextInput } from "./codemod-form-span-controls.mjs";

/** 接受 Field `span` 的库组件(FormField / FormFieldGroup 透传 FieldProps)。 */
export const SPAN_COMPONENTS = new Set(["Field", "FormField", "FormFieldGroup"]);
/** 旧档位 → 新跨度;null = 删掉(缺省 1)。 */
const TIER_TO_SPAN = { xs: null, sm: null, md: null, lg: "2" };
const OLD_TIERS = new Set(Object.keys(TIER_TO_SPAN));
const THIRD_PARTY = /^(?:antd|@ant-design\/|rc-|@rc-component\/|react$|react-dom)/;
const OLD_TIER_TYPE = /"(?:xs|sm|md|lg)"/;
const PREFERRED = "withFormFieldPreferredSpan";
const DEFAULT_SPAN = "withFormFieldDefaultSpan";
const SPAN_FUNCTIONS = ["formGridSpanClass", "useFormGridSpanClass", "useFormGridCellProps"];

/** 已删除、没有一对一替换的导出 → 待办说明。 */
export const REMOVED_EXPORTS = {
  FORM_GRID_SPAN_TRACKS: "FORM_GRID_SPAN_TRACKS 已删除:跨度就是列数(1 / 2 / full),不再有档位 → 轨道表",
  captionedBooleanSpan: "captionedBooleanSpan 已删除(./antd/field-adapters-choice):开关 / 勾选带不带文字都缺省 1 列,删掉调用",
  FORM_COLUMN_UNIT_REM: "FORM_COLUMN_UNIT_REM 已改名 FORM_COLUMN_MIN_REM(= 12);按列数重新核对用到它的几何",
  auditFormRowWasteInPage: "auditFormRowWasteInPage(form-row-waste)已删除:等宽列栅格没有行尾补格,行尾留空列是对的;删掉调用与 data-align-ignore 里的这一项",
};
const REMOVED_STRINGS = [
  ["data-form-span-pref", "data-form-span-pref 已删除(没有偏好档);data-form-span 的值现在是 \"1\" / \"2\" / \"full\""],
  ["data-form-row-alone", "data-form-row-alone 已删除(没有行尾补格);整行字段用 span=\"full\""],
  ["form-row-waste", "巡检 form-row-waste 已删除:删掉 data-align-ignore / 断言里的这一项"],
  ["[[data-form-grid-body]>&]:col-span-", "写死了跨度类(多半是测试断言):0.44 起只有 col-span-1 / col-span-2 / col-span-full(原 xs / sm / md → 1、lg → 2),按新跨度改"],
  ["@min-[32rem]/workspace", "lg 的 32rem 保底档已删除(30rem 起一定有 2 列):删掉 / 改断言"],
];
const RENAMED = "FORM_COLUMN_UNIT";
const RENAMED_TO = "FORM_COLUMN_MIN";
const RENAME_INFO = `${RENAMED} 已改名 ${RENAMED_TO}(值从 6.5rem 变为 12rem 列最小宽):已改名,用它算几何的地方按列数重新核对`;

const HOST_TODO = (tag, tier) =>
  `<${tag} span="${tier}"> 是宿主组件:若它把 span 转发给 Field,把它的 props 类型改成 FieldProps["span"],这里${tier === "lg" ? "写 span={2}" : "去掉 span(缺省 1),长名称写 span={2}"}`;
const INPUT_TODO = (tag) => `<${tag} span="md"> 包的是文本输入(或看不出控件):已改成缺省 1 列;名称 / 编号 / 地址 / URL 这类长内容改 span={2}`;
const MD_TODO = (tag, next) =>
  `<${tag} span="md"> 包的控件 0.44 缺省不是 1 列(删掉会变宽):原 md 3 条轨道 ≈ 1.6 列,已写 span={${next}};${next === "2" ? "要整行就删掉 span" : "宽内容改 span={2}"}`;
const UNSPANNED_INFO = (lines) =>
  `未写 span 的 FieldInput 字段(原 Field 缺省 md 3 条轨道,0.44 起 1 列)在第 ${lines.join("、")} 行:名称 / 编号 / 地址 / URL 改 span={2},其余不动`;
const TYPE_TODO = 'props 类型里的旧档位("xs" | "sm" | "md" | "lg")改成 FieldProps["span"](或 FormGridSpan:1 | 2 | "full")';
const EXPRESSION_TODO = (what) => `${what} 的跨度不是字面量:旧档位 xs / sm / md → 1(或删掉),lg → 2,full 不变`;
const PREFERRED_TODO = `${PREFERRED} 已删除(没有偏好档):这里无法机械拆壳,手工去掉外层调用`;
const PREFERRED_IMPORT_TODO = `${PREFERRED} 已删除:本文件还有没拆掉的用法,改完后删掉这个 import`;

/** 字符串字面量(或 `{"…"}`)的值;其余写法返回 null。 */
function stringValue(ts, node) {
  if (!node) return null;
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isJsxExpression(node) && node.expression && ts.isStringLiteral(node.expression)) return node.expression.text;
  return null;
}

/** JSX 标签名的根标识符(`Field` / `Ui.Field` 的 `Ui`);其余写法返回 null。 */
function tagRoot(ts, tagName) {
  if (ts.isIdentifier(tagName)) return tagName.text;
  return ts.isPropertyAccessExpression(tagName) && ts.isIdentifier(tagName.expression) ? tagName.expression.text : null;
}

/** 标签的来源:library(库组件,带导出名)/ host(宿主组件)/ other(第三方、DOM 元素、看不出来源)。 */
function tagOrigin(ts, bindings, tagName) {
  const exported = libraryExportName(ts, bindings, tagName);
  if (exported !== null) return { kind: "library", exported };
  const root = tagRoot(ts, tagName);
  const binding = root === null ? undefined : bindings.get(root);
  const packaged = binding?.kind === "import" && (isLibrarySpecifier(binding.module) || THIRD_PARTY.test(binding.module));
  return root === null || !/^[A-Z]/.test(root) || packaged ? { kind: "other" } : { kind: "host" };
}

/** 已经是新写法(`span={1}` / `span={2}`)。 */
function isNumericSpan(ts, attribute) {
  const init = attribute.initializer;
  const expression = init && ts.isJsxExpression(init) ? init.expression : undefined;
  return Boolean(expression && ts.isNumericLiteral(expression));
}

/**
 * 档位 → 新的属性文字与人工清单说明(返回 text 与说明两项):text 为 null = 删掉属性(缺省 1)。
 * - `lg` → `span={2}`;FormGridItem(缺省整行)的 xs / sm / md → `span={1}`;
 * - FormField 读控件的缺省跨度:包的控件缺省不是 1(多行文本 / 勾选组 full、区间 / 标签输入 2、分段估算)或看不出控件时,
 *   删掉会变宽 —— xs / sm 写 `span={1}`,md 写 `span={1}`(多行文本 / 单选行组 / 勾选组写 `span={2}`)并列入人工清单;
 * - Field / FormFieldGroup 不读控件,缺省就是 1,直接删。
 */
function nextSpan(ctx, opening, tier, exported) {
  if (TIER_TO_SPAN[tier]) return { text: `span={${TIER_TO_SPAN[tier]}}`, todo: null };
  if (exported === "FormGridItem") return { text: "span={1}", todo: null };
  const controls = fieldControls(ctx, opening);
  const tag = opening.tagName.getText(ctx.sf);
  const wide = exported === "FormField" ? nonOneControl(ctx, controls) : null;
  if (wide) return keptSpan(tier, wide, tag);
  return { text: null, todo: inputTodo(ctx, tier, controls, tag) };
}

/** 删掉 `span="md"` 的文本输入字段:列入人工清单，由人定 1 / 2。 */
function inputTodo(ctx, tier, controls, tag) {
  if (tier !== "md") return null;
  return wrapsTextInput(ctx, controls) ? INPUT_TODO(tag) : null;
}

/** 控件缺省不是 1:写明跨度(xs / sm → 1;md → 1,多行文本 / 单选行组 / 勾选组 → 2,并列入人工清单)。 */
function keptSpan(tier, wide, tag) {
  if (tier !== "md") return { text: "span={1}", todo: null };
  const next = isWideWhenMd(wide.name) ? "2" : "1";
  return { text: `span={${next}}`, todo: MD_TODO(tag, next) };
}

/** 库组件上的 `span="…"`:按档位换算;非字面量交给人。 */
function planLibrarySpan(ctx, opening, attribute, exported, out) {
  const { ts, sf, text } = ctx;
  const tier = stringValue(ts, attribute.initializer);
  const line = lineOf(sf, attribute.getStart(sf));
  if (tier === null) {
    if (!isNumericSpan(ts, attribute)) out.notes.push({ line, kind: "skip", message: EXPRESSION_TODO(`<${opening.tagName.getText(sf)}>`) });
    return;
  }
  if (!OLD_TIERS.has(tier)) return;
  const next = nextSpan(ctx, opening, tier, exported);
  if (next.text === null) out.edits.push(removeRangeWithLeadingSpace(text, attribute.getStart(sf), attribute.getEnd()));
  else out.edits.push({ start: attribute.getStart(sf), end: attribute.getEnd(), text: next.text });
  if (next.todo) out.notes.push({ line, kind: "manual", message: next.todo });
}

/** `spanPrefer`:库组件上删掉;宿主组件上标待办。 */
function planSpanPrefer(ctx, opening, attribute, isSpanComponent, out) {
  const { sf, text } = ctx;
  if (isSpanComponent) out.edits.push(removeRangeWithLeadingSpace(text, attribute.getStart(sf), attribute.getEnd()));
  else out.notes.push({ line: lineOf(sf, attribute.getStart(sf)), kind: "manual", message: `<${opening.tagName.getText(sf)} spanPrefer> 是宿主组件:Field 的 spanPrefer 已删除(没有偏好档),删掉它和转发` });
}

/** 宿主组件上的旧档位:标待办。 */
function planHostSpan(ctx, opening, attribute, out) {
  const { ts, sf } = ctx;
  const tier = stringValue(ts, attribute.initializer);
  if (tier === null || !OLD_TIERS.has(tier)) return;
  out.notes.push({ line: lineOf(sf, attribute.getStart(sf)), kind: "manual", message: HOST_TODO(opening.tagName.getText(sf), tier) });
}

function isSpanComponentOrigin(origin) {
  return origin.kind === "library" && (SPAN_COMPONENTS.has(origin.exported) || origin.exported === "FormGridItem");
}

/** 没写 span 的 Field / FormField 包着库的 FieldInput:记下行号,最后合成一条「注意」。 */
function noteUnspannedInput(ctx, opening, origin, unspanned) {
  const { ts, sf } = ctx;
  if (origin.kind !== "library" || (origin.exported !== "Field" && origin.exported !== "FormField")) return;
  if (opening.attributes.properties.some((attribute) => attributeName(ts, attribute) === "span")) return;
  if (wrapsLibraryFieldInput(ctx, fieldControls(ctx, opening))) unspanned.push(lineOf(sf, opening.getStart(sf)));
}

function planAttributes(ctx, opening, out, unspanned) {
  const { ts, sf } = ctx;
  const origin = tagOrigin(ts, ctx.bindings, opening.tagName);
  const isSpanComponent = isSpanComponentOrigin(origin);
  noteUnspannedInput(ctx, opening, origin, unspanned);
  for (const attribute of opening.attributes.properties) {
    const name = attributeName(ts, attribute);
    const removed = REMOVED_STRINGS.find(([needle]) => needle === name);
    if (removed) out.notes.push({ line: lineOf(sf, attribute.getStart(sf)), kind: "manual", message: removed[1] });
    if (name === "spanPrefer" && origin.kind !== "other") planSpanPrefer(ctx, opening, attribute, isSpanComponent, out);
    else if (name === "span" && isSpanComponent) planLibrarySpan(ctx, opening, attribute, origin.exported, out);
    else if (name === "span" && origin.kind === "host") planHostSpan(ctx, opening, attribute, out);
  }
}

/** 函数参数里的字面量档位:返回替换文本("1" / "2");不是旧档位返回 undefined。 */
function tierArgument(ts, node) {
  const tier = stringValue(ts, node);
  if (tier === null || !OLD_TIERS.has(tier)) return undefined;
  return TIER_TO_SPAN[tier] ?? "1";
}

function planSpanArgument(ctx, call, index, what, out) {
  const { ts, sf } = ctx;
  const argument = call.arguments[index];
  if (!argument) return;
  const next = tierArgument(ts, argument);
  if (next !== undefined) out.edits.push({ start: argument.getStart(sf), end: argument.getEnd(), text: next });
  else if (stringValue(ts, argument) === null && !ts.isNumericLiteral(argument)) out.notes.push({ line: lineOf(sf, call.getStart(sf)), kind: "skip", message: EXPRESSION_TODO(what) });
}

/** `withFormFieldPreferredSpan(X, …)` → X:只删外壳,参数内部的编辑(里层 withFormFieldDefaultSpan 的档位)互不重叠。 */
function planPreferred(ctx, call, out, rewritten) {
  const { ts, sf } = ctx;
  const component = call.arguments[0];
  if (!component || call.arguments.some((argument) => ts.isSpreadElement(argument))) {
    out.notes.push({ line: lineOf(sf, call.getStart(sf)), kind: "manual", message: PREFERRED_TODO });
    return;
  }
  out.edits.push({ start: call.getStart(sf), end: component.getStart(sf), text: "" }, { start: component.getEnd(), end: call.getEnd(), text: "" });
  if (ts.isIdentifier(call.expression)) rewritten.add(call.expression);
}

/** `withFormFieldDefaultSpan(X, 档位)`:字面量换算;按 props 算的函数写法交给人(返回值可能是任意表达式)。 */
function planDefaultSpan(ctx, call, out) {
  const { ts, sf } = ctx;
  const span = call.arguments[1];
  const computed = Boolean(span) && (ts.isArrowFunction(span) || ts.isFunctionExpression(span));
  if (computed) out.notes.push({ line: lineOf(sf, call.getStart(sf)), kind: "manual", message: EXPRESSION_TODO(DEFAULT_SPAN) });
  else planSpanArgument(ctx, call, 1, DEFAULT_SPAN, out);
}

/** `formGridSpanClass` / `useFormGridSpanClass` / `useFormGridCellProps`:第一个参数换算,`useFormGridCellProps` 的偏好参数删除。 */
function planSpanFunction(ctx, call, fn, out) {
  planSpanArgument(ctx, call, 0, fn, out);
  if (fn !== "useFormGridCellProps" || call.arguments.length < 2) return;
  out.edits.push({ start: call.arguments[0].getEnd(), end: call.arguments[call.arguments.length - 1].getEnd(), text: "" });
}

function planCall(ctx, call, out, rewritten) {
  const fn = SPAN_FUNCTIONS.find((name) => isLibraryCallee(ctx, call.expression, name));
  if (isLibraryCallee(ctx, call.expression, PREFERRED)) planPreferred(ctx, call, out, rewritten);
  else if (isLibraryCallee(ctx, call.expression, DEFAULT_SPAN)) planDefaultSpan(ctx, call, out);
  else if (fn) planSpanFunction(ctx, call, fn, out);
}

/** props 类型里写死的旧档位(`span?: "xs" | "sm" | …`)。 */
function isOldSpanSignature(ts, sf, node) {
  return ts.isPropertySignature(node) && node.name.getText(sf) === "span" && Boolean(node.type) && OLD_TIER_TYPE.test(node.type.getText(sf));
}

function planStrings(ctx, node, out, seen) {
  const { ts, sf } = ctx;
  if (!ts.isStringLiteral(node) && !ts.isNoSubstitutionTemplateLiteral(node) && !ts.isJsxText(node)) return;
  const value = node.text ?? node.getText(sf);
  for (const [needle, message] of REMOVED_STRINGS) {
    const line = lineOf(sf, node.getStart(sf));
    if (value.includes(needle) && !seen.has(`${line}:${needle}`)) {
      seen.add(`${line}:${needle}`);
      out.notes.push({ line, kind: "manual", message });
    }
  }
}

/** 引用改名:对象简写 `{ FORM_COLUMN_UNIT }` 保留键名;属性名(`x.FORM_COLUMN_UNIT`)、属性键不是引用。 */
function renameReference(ctx, ref) {
  const { ts, sf } = ctx;
  const parent = ref.parent;
  if (ts.isShorthandPropertyAssignment(parent)) return { start: ref.getStart(sf), end: ref.getEnd(), text: `${RENAMED}: ${RENAMED_TO}` };
  const isName = (ts.isPropertyAccessExpression(parent) && parent.name === ref) || (ts.isPropertyAssignment(parent) && parent.name === ref);
  return isName ? null : { start: ref.getStart(sf), end: ref.getEnd(), text: RENAMED_TO };
}

/** `FORM_COLUMN_UNIT` → `FORM_COLUMN_MIN`:别名导入只改导入名,否则导入名与本文件的引用一起改。 */
function planRename(ctx, binding, local, out) {
  const { ts, sf } = ctx;
  const element = binding.element;
  out.notes.push({ line: lineOf(sf, element.getStart(sf)), kind: "info", message: RENAME_INFO });
  if (element.propertyName) {
    out.edits.push({ start: element.propertyName.getStart(sf), end: element.propertyName.getEnd(), text: RENAMED_TO });
    return;
  }
  out.edits.push({ start: element.name.getStart(sf), end: element.name.getEnd(), text: RENAMED_TO });
  for (const ref of referencesOf(ts, sf, local)) {
    const edit = renameReference(ctx, ref);
    if (edit) out.edits.push(edit);
  }
}

function planImports(ctx, out, rewritten) {
  const { ts, sf, text, bindings } = ctx;
  for (const [local, binding] of bindings) {
    if (binding.kind !== "import" || !isLibrarySpecifier(binding.module) || !binding.element) continue;
    const line = lineOf(sf, binding.element.getStart(sf));
    if (REMOVED_EXPORTS[binding.imported]) out.notes.push({ line, kind: "manual", message: REMOVED_EXPORTS[binding.imported] });
    if (binding.imported === RENAMED) planRename(ctx, binding, local, out);
    if (binding.imported !== PREFERRED) continue;
    const refs = referencesOf(ts, sf, local);
    if (refs.every((ref) => rewritten.has(ref))) out.edits.push(removeSpecifier(sf, text, binding.element));
    else out.notes.push({ line, kind: "manual", message: PREFERRED_IMPORT_TODO });
  }
}

/** 扫一个文件:返回 { edits, notes }。 */
export function planFormSpan(ctx) {
  const { ts, sf } = ctx;
  const out = { edits: [], notes: [] };
  const rewritten = new Set();
  const seen = new Set();
  const unspanned = [];
  visit(ts, sf, (node) => {
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) planAttributes(ctx, node, out, unspanned);
    else if (ts.isCallExpression(node)) planCall(ctx, node, out, rewritten);
    else if (ts.isPropertyAccessExpression(node) && isLibraryCallee(ctx, node, RENAMED)) out.edits.push({ start: node.name.getStart(sf), end: node.name.getEnd(), text: RENAMED_TO });
    else if (isOldSpanSignature(ts, sf, node)) out.notes.push({ line: lineOf(sf, node.getStart(sf)), kind: "manual", message: TYPE_TODO });
    else planStrings(ctx, node, out, seen);
  });
  planImports(ctx, out, rewritten);
  if (unspanned.length > 0) out.notes.push({ line: unspanned[0], kind: "info", message: UNSPANNED_INFO(unspanned) });
  planEntityPickerWrappers(ctx, (call) => isLibraryCallee(ctx, call.expression, DEFAULT_SPAN), out);
  return out;
}

export const formSpanTransform = {
  name: "form-span",
  summary:
    'Field / FormField / FormFieldGroup / FormGridItem 的 span 档位 → 列数(xs / sm / md 删除或写 span={1}、lg → span={2}),spanPrefer 删除,withFormFieldDefaultSpan 档位换算,withFormFieldPreferredSpan(X) → X,FORM_COLUMN_UNIT → FORM_COLUMN_MIN;原 span="md" 的文本输入、宿主组件上的旧档位、已删除的导出标待办,未写 span 的 FieldInput 与没声明跨度的 EntityPicker 包装件列「注意」(0.44.0)',
  triggers: ["span=", "span?:", "spanPrefer", "FieldInput", "EntityPicker", RENAMED, PREFERRED, DEFAULT_SPAN, ...SPAN_FUNCTIONS, ...Object.keys(REMOVED_EXPORTS), ...REMOVED_STRINGS.map(([needle]) => needle)],
  transform(ctx) {
    return planFormSpan(ctx);
  },
};
