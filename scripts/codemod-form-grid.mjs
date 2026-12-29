// 转换 `form-grid`(0.34.0):表单栅格改为固定列单位轨道,不再有列数 / 补满。
//   <FormGrid columns={2} pack="fill">  → <FormGrid>
//   <FormLayout columns={2}>            → <FormLayout>
//   withFormGridItem(MyField, "xs")      → MyField(并删掉只剩这一处用途的 import:唯一的导入名连整条 import 一起删)
// 只改确认来自 @easy-enterprise/ui 的 FormGrid / FormLayout / withFormGridItem(任意子路径、别名、命名空间)。
// 字面量 / 表达式的 `columns` / `pack` 都删:新栅格没有这两个属性,留着编译不过。删 `columns` 时标「注意」:
// 字段宽度现在只由 span 决定(0.44 起等宽列:1 / 2 / full;旧档位再跑 form-span),按控件类型检查 span。
// 不能机械改的标「待办」:已删除的 FORM_GRID_COLUMNS_CLASS / FORM_GRID_GAP_CLASS / FormColumnsProvider / useFormColumns /
// useFormGridInlineBand / FormGridColumns / FormGridPack / FormLayoutColumns,withFormGridItem 丢掉的缺省占宽,
// 展开参数的 withFormGridItem(...args)(不拆,原样保留),以及两个参数的 formGridSpanClass(span, columns)(只收 span 了)。
// 缺省布局变了的标「注意」:没写 columns 的 <FormLayout> 与每个 <FormSection> 原来单列(正文纵向堆叠、字段整行),
// 现在与 FormGrid 同一套轨道、字段按 span 并排 —— 逐个检查字段宽度,需要独占一行的写 span="full"。
import { isLibrarySpecifier, lineOf, removeRangeWithLeadingSpace, visit } from "./codemod-ast.mjs";
import { attributeName, libraryExportName } from "./codemod-test-id-props.mjs";

const GRID_COMPONENTS = new Set(["FormGrid", "FormLayout"]);
/** 0.34.0 之前缺省单列的容器(FormLayout 没写 columns 时、FormSection 一律)。 */
const SINGLE_COLUMN_COMPONENTS = new Set(["FormLayout", "FormSection"]);
const REMOVED_PROPS = new Set(["columns", "pack"]);
const WITH_ITEM = "withFormGridItem";
const SPAN_CLASS = "formGridSpanClass";

/** 已删除、没有一对一替换的导出 → 待办说明。 */
export const REMOVED_EXPORTS = {
  FORM_GRID_COLUMNS_CLASS: "FORM_GRID_COLUMNS_CLASS 已删除:栅格没有列数了;自建栅格改用 <FormGrid>(或嵌套 FormGrid),占宽用 formGridSpanClass(span)",
  FORM_GRID_GAP_CLASS: "FORM_GRID_GAP_CLASS 已删除:间距写在栅格根的 --form-gap 上,值见 FORM_GRID_GAP_VAR;自建块直接用 <FormGrid gap=…>",
  FormColumnsProvider: "FormColumnsProvider 已删除:要让一块内容脱离栅格格子用 <FormGridItem>(里面的 Field 不再取占宽),里面要排字段再嵌 <FormGrid>",
  useFormColumns: "useFormColumns 已删除:判断是否在栅格格子位置用 useInFormGrid()",
  useFormGridInlineBand: "useFormGridInlineBand 已删除:栅格里每个 Field 都保留一行标签带",
  FormGridColumns: "类型 FormGridColumns 已删除(没有列数了),删掉相关 props",
  FormGridPack: "类型 FormGridPack 已删除(没有补满了),删掉相关 props",
  FormLayoutColumns: "类型 FormLayoutColumns 已删除(FormLayout 没有 columns 了),删掉相关 props",
};

const COLUMNS_INFO = (tag) =>
  `<${tag}> 的 columns 已删除:字段宽度只由 span 决定(0.44 起等宽列:缺省 1 列 / 2 列 / full 整行),按控件类型检查各字段的 span`;
/** 0.34 时的档位 → 0.44 的跨度(xs / sm / md → 1,lg → 2,full 不变);其余原样(交给 form-span 再跑一遍)。 */
const NEW_SPAN = { xs: "1", sm: "1", md: "1", lg: "2", full: '"full"' };
const spanArgument = (span) => NEW_SPAN[span] ?? JSON.stringify(span);
const WITH_ITEM_TODO = (name, span) =>
  `withFormGridItem(${name}) 已删除${span ? `,原缺省占宽 ${span}` : ""}:给 ${name} 的控件挂 withFormFieldDefaultSpan(${name}${span ? `, ${spanArgument(span)}` : ", <跨度 1 | 2 | \"full\">"})(from "@easy-enterprise/ui/antd",0.44 起跨度是列数),让缺省跨度跟着控件走;个别用处也可在 <Field> / <FormField> 上写 span`;
const IMPORT_TODO = "withFormGridItem 的 import 还被别处引用(不只是被拆掉的调用),请手工删掉";
const SINGLE_COLUMN_INFO = (tag) =>
  `<${tag}> 原来缺省单列(字段纵向堆叠、各占整行),现在与 FormGrid 同一套等宽列(0.44 起列最小 12rem)、字段按 span 并排:逐个检查字段宽度,需要独占一行的写 span="full"`;
const SPREAD_TODO = "withFormGridItem(...) 用了展开参数,无法机械拆壳(原样保留):手工改成直接用组件,原缺省跨度挂到控件上 withFormFieldDefaultSpan(X, <跨度 1 | 2 | \"full\">)(from \"@easy-enterprise/ui/antd\")";
const SPAN_CLASS_TODO = "formGridSpanClass 只收一个参数(span):第二个参数(列数)已删除,栅格没有列数了,删掉它";

/** 删掉一个 FormGrid / FormLayout 的 columns / pack 属性;删了 columns 返回 true 并标「注意」。 */
function planRemovedProp(ctx, tag, attribute, out) {
  const { ts, sf, text } = ctx;
  const name = attributeName(ts, attribute);
  if (!REMOVED_PROPS.has(name ?? "")) return false;
  out.edits.push(removeRangeWithLeadingSpace(text, attribute.getStart(sf), attribute.getEnd()));
  if (name !== "columns") return false;
  out.notes.push({ line: lineOf(sf, attribute.getStart(sf)), kind: "info", message: COLUMNS_INFO(tag) });
  return true;
}

/** 每个库 FormGrid / FormLayout / FormSection 一条「注意」:写了 columns 的说 columns 删了,原来缺省单列的说布局变了。 */
function planAttributes(ctx, opening, out) {
  const { ts, sf } = ctx;
  const component = libraryExportName(ts, ctx.bindings, opening.tagName) ?? "";
  const isGrid = GRID_COMPONENTS.has(component);
  if (!isGrid && !SINGLE_COLUMN_COMPONENTS.has(component)) return;
  const tag = opening.tagName.getText(sf);
  let hadColumns = false;
  if (isGrid) {
    for (const attribute of opening.attributes.properties) {
      if (planRemovedProp(ctx, tag, attribute, out)) hadColumns = true;
    }
  }
  if (SINGLE_COLUMN_COMPONENTS.has(component) && !hadColumns) {
    out.notes.push({ line: lineOf(sf, opening.getStart(sf)), kind: "info", message: SINGLE_COLUMN_INFO(tag) });
  }
}

/** 本地名绑定到库的具名导入 `name`。 */
function isLibraryNamedImport(binding, name) {
  return binding?.kind === "import" && isLibrarySpecifier(binding.module) && binding.imported === name;
}

/** 本地名绑定到库的命名空间导入(`import * as Ui`)。 */
function isLibraryNamespace(binding) {
  return binding?.kind === "import" && binding.imported === "*" && isLibrarySpecifier(binding.module);
}

/** 调用的是库导出 `name`(具名导入含别名,或命名空间 `Ui.name`)。 */
export function isLibraryCallee(ctx, callee, name) {
  const { ts, bindings } = ctx;
  if (ts.isIdentifier(callee)) return isLibraryNamedImport(bindings.get(callee.text), name);
  const namespaced = ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && callee.name.text === name;
  return namespaced && isLibraryNamespace(bindings.get(callee.expression.text));
}

function spanText(ts, sf, node) {
  return node && ts.isStringLiteral(node) ? node.text : node ? node.getText(sf) : null;
}

function planCall(ctx, node, out, rewritten) {
  const { ts, sf } = ctx;
  const line = lineOf(sf, node.getStart(sf));
  if (isLibraryCallee(ctx, node.expression, SPAN_CLASS)) {
    if (node.arguments.length >= 2) out.notes.push({ line, kind: "manual", message: SPAN_CLASS_TODO });
    return;
  }
  if (!isLibraryCallee(ctx, node.expression, WITH_ITEM) || node.arguments.length === 0) return;
  // 展开参数:组件是哪一个、占宽是多少都看不出来,拆壳会改错 —— 原样保留,标待办(import 因此也保留并另标待办)。
  if (node.arguments.some((argument) => ts.isSpreadElement(argument))) {
    out.notes.push({ line, kind: "manual", message: SPREAD_TODO });
    return;
  }
  const component = node.arguments[0];
  // 只删外壳(`withFormGridItem(` 与 `, …)`),参数内部的 JSX 编辑(columns 等)互不重叠。
  out.edits.push({ start: node.getStart(sf), end: component.getStart(sf), text: "" }, { start: component.getEnd(), end: node.getEnd(), text: "" });
  out.notes.push({ line, kind: "manual", message: WITH_ITEM_TODO(component.getText(sf).split("\n")[0].slice(0, 40), spanText(ts, sf, node.arguments[1])) });
  if (ts.isIdentifier(node.expression)) rewritten.add(node.expression);
}

/** 本地名在 import 之外的所有引用。 */
export function referencesOf(ts, sf, name) {
  const found = [];
  visit(ts, sf, (node) => {
    if (ts.isImportDeclaration(node)) return false;
    if (ts.isIdentifier(node) && node.text === name) found.push(node);
    return undefined;
  });
  return found;
}

/**
 * import 里删一个具名导入。还有别的具名导入:连同逗号删这一个;唯一的具名导入:有默认导入时删掉 `, { … }`,
 * 否则整条 import 声明(连同行尾换行)一并删,不留空的 `import {} from …`。子路径 import 同样处理。
 */
export function removeSpecifier(sf, text, element) {
  const list = element.parent.elements;
  if (list.length >= 2) {
    const index = list.indexOf(element);
    if (index < list.length - 1) return { start: element.getStart(sf), end: list[index + 1].getStart(sf), text: "" };
    return { start: list[index - 1].getEnd(), end: element.getEnd(), text: "" };
  }
  const clause = element.parent.parent;
  if (clause.name) return { start: clause.name.getEnd(), end: element.parent.getEnd(), text: "" };
  const declaration = clause.parent;
  const end = declaration.getEnd();
  const newline = text.startsWith("\r\n", end) ? 2 : text.startsWith("\n", end) ? 1 : 0;
  return { start: declaration.getStart(sf), end: end + newline, text: "" };
}

function planImports(ctx, out, rewritten) {
  const { ts, sf, text, bindings } = ctx;
  for (const [local, binding] of bindings) {
    if (binding.kind !== "import" || !isLibrarySpecifier(binding.module) || !binding.element) continue;
    const line = lineOf(sf, binding.element.getStart(sf));
    if (REMOVED_EXPORTS[binding.imported]) out.notes.push({ line, kind: "manual", message: REMOVED_EXPORTS[binding.imported] });
    if (binding.imported !== WITH_ITEM) continue;
    const refs = referencesOf(ts, sf, local);
    if (refs.length > 0 && refs.every((ref) => rewritten.has(ref))) out.edits.push(removeSpecifier(sf, text, binding.element));
    else out.notes.push({ line, kind: "manual", message: IMPORT_TODO });
  }
}

/** 扫一个文件:返回 { edits, notes }。 */
export function planFormGrid(ctx) {
  const { ts } = ctx;
  const out = { edits: [], notes: [] };
  const rewritten = new Set();
  visit(ts, ctx.sf, (node) => {
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) planAttributes(ctx, node, out);
    else if (ts.isCallExpression(node)) planCall(ctx, node, out, rewritten);
  });
  planImports(ctx, out, rewritten);
  return out;
}

export const formGridTransform = {
  name: "form-grid",
  summary: "FormGrid / FormLayout 删掉 columns / pack,withFormGridItem(X) → X;原来单列的 FormLayout / FormSection 标注意,已删除的栅格导出、丢掉的缺省占宽、两参 formGridSpanClass 标待办(0.34.0)",
  triggers: ["columns", "pack", WITH_ITEM, SPAN_CLASS, ...SINGLE_COLUMN_COMPONENTS, ...Object.keys(REMOVED_EXPORTS)],
  transform(ctx) {
    return planFormGrid(ctx);
  },
};
