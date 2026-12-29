// `form-span`(0.44.0)的控件识别:字段(Field / FormField)里包的是哪个控件、它在 0.44 的缺省跨度,
// 以及文件里没声明缺省跨度的 EntityPicker 宿主包装件。只做语法判断(不做类型检查)。
import { lineOf, visit } from "./codemod-ast.mjs";
import { attributeName, libraryExportName } from "./codemod-test-id-props.mjs";

/** 0.44 缺省跨度不是 1 的库控件(其余库控件缺省 1)。`estimate` = 按选项宽度估算(FieldSegmented)。 */
const NON_ONE_DEFAULTS = {
  FieldTextArea: "full",
  FieldChoiceList: "full",
  FieldCheckboxGroup: "full",
  FieldFilePicker: "full",
  FieldTransfer: "full",
  AddressPicker: "full",
  FieldTagInput: "2",
  FieldRangePicker: "2",
  RegionCascader: "2",
  "FieldDatePicker.RangePicker": "2",
  FieldSegmented: "estimate",
};
/** 原来 `span="md"` 时改写成 2 的多行 / 成组控件(原 md 3 条轨道 ≈ 1.6 列,两个并排时写 1 会挤成一半)。 */
const WIDE_WHEN_MD = new Set(["FieldTextArea", "FieldChoiceList", "FieldCheckboxGroup"]);
/** 文本类输入:名称 / 编号 / 地址这类长内容可能要 2 列。 */
const TEXT_INPUTS = new Set(["FieldInput", "Input"]);
const THIRD_PARTY_INPUT = /^antd$/;

/** 标签名对应的库控件名:`FieldInput` / `Ui.FieldInput` / `FieldInput.Password`(静态成员,返回 `FieldInput.Password`);不是库控件返回 null。 */
function libraryControlName(ts, bindings, tag) {
  const exported = libraryExportName(ts, bindings, tag);
  if (exported !== null) return exported;
  if (!ts.isPropertyAccessExpression(tag)) return null;
  const root = libraryExportName(ts, bindings, tag.expression);
  return root === null ? null : `${root}.${tag.name.text}`;
}

function elementControl(ts, node) {
  const opening = ts.isJsxElement(node) ? node.openingElement : node;
  return { kind: "element", opening, tag: opening.tagName };
}

/** 一个子节点里的控件:JSX 元素本身;片段 / 条件 / `&&` / 括号往里找;其余表达式(`{renderInput()}`、变量)看不出控件 = opaque。 */
function collectControls(ts, node, out) {
  if (ts.isJsxText(node) || !node) return;
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) out.push(elementControl(ts, node));
  else if (ts.isJsxFragment(node)) node.children.forEach((child) => collectControls(ts, child, out));
  else if (ts.isJsxExpression(node)) collectExpression(ts, node.expression, out);
}

function collectExpression(ts, expression, out) {
  if (!expression) return;
  if (ts.isParenthesizedExpression(expression)) collectExpression(ts, expression.expression, out);
  else if (ts.isConditionalExpression(expression)) [expression.whenTrue, expression.whenFalse].forEach((branch) => collectExpression(ts, branch, out));
  else if (ts.isBinaryExpression(expression)) collectExpression(ts, expression.right, out);
  else if (ts.isJsxElement(expression) || ts.isJsxSelfClosingElement(expression) || ts.isJsxFragment(expression)) collectControls(ts, expression, out);
  else if (!isEmptyLiteral(ts, expression)) out.push({ kind: "opaque" });
}

function isEmptyLiteral(ts, expression) {
  return expression.kind === ts.SyntaxKind.NullKeyword || ts.isStringLiteral(expression) || (ts.isIdentifier(expression) && expression.text === "undefined");
}

/** 字段(开标签)包的控件;自闭合的字段没有控件。 */
export function fieldControls(ctx, opening) {
  const element = opening.parent;
  if (!element || !ctx.ts.isJsxElement(element)) return [];
  const out = [];
  element.children.forEach((child) => collectControls(ctx.ts, child, out));
  return out;
}

function hasAttribute(ts, opening, name) {
  return opening.attributes.properties.some((attribute) => attributeName(ts, attribute) === name);
}

/** 库控件在 0.44 的缺省跨度:"1" / "2" / "full" / "estimate";宿主控件、DOM、看不出来源的为 "host",看不出控件的为 "opaque"。 */
export function controlDefault(ctx, control) {
  if (control.kind === "opaque") return "opaque";
  const name = libraryControlName(ctx.ts, ctx.bindings, control.tag);
  if (name === null) return "host";
  if (name === "FieldDatePicker" && hasAttribute(ctx.ts, control.opening, "showTime")) return "2";
  return NON_ONE_DEFAULTS[name] ?? "1";
}

/** 第一个缺省跨度不是 1 的控件(含 opaque);没有返回 null。 */
export function nonOneControl(ctx, controls) {
  for (const control of controls) {
    const span = controlDefault(ctx, control);
    if (span !== "1" && span !== "host") return { span, name: control.kind === "opaque" ? null : libraryControlName(ctx.ts, ctx.bindings, control.tag) };
  }
  return null;
}

export function isWideWhenMd(name) {
  return WIDE_WHEN_MD.has(name ?? "");
}

/** 文本输入:库的 FieldInput(含静态成员)/ 库的 Input / antd 的 Input / 原生 `<input>`;看不出控件的也算(交给人看)。 */
export function wrapsTextInput(ctx, controls) {
  const { ts, bindings } = ctx;
  return controls.some((control) => control.kind === "opaque" || isTextInputTag(ts, bindings, control.tag));
}

/** 单个控件标签是不是文本输入(库的 FieldInput / Input、原生 `<input>`、第三方的 Input)。 */
function isTextInputTag(ts, bindings, tag) {
  const name = libraryControlName(ts, bindings, tag) ?? "";
  if (TEXT_INPUTS.has(name.split(".")[0])) return true;
  if (ts.isIdentifier(tag) && tag.text === "input") return true;
  const root = ts.isPropertyAccessExpression(tag) ? tag.expression : tag;
  const binding = ts.isIdentifier(root) ? bindings.get(root.text) : undefined;
  return binding?.kind === "import" && THIRD_PARTY_INPUT.test(binding.module) && binding.imported === "Input";
}

/** 字段包的是库的 FieldInput(未写 span 的清单只列它)。 */
export function wrapsLibraryFieldInput(ctx, controls) {
  return controls.some((control) => control.kind === "element" && (libraryControlName(ctx.ts, ctx.bindings, control.tag) ?? "").split(".")[0] === "FieldInput");
}

function containsLibraryTag(ctx, node, name) {
  const { ts, bindings } = ctx;
  let found = false;
  visit(ts, node, (child) => {
    if ((ts.isJsxOpeningElement(child) || ts.isJsxSelfClosingElement(child)) && libraryExportName(ts, bindings, child.tagName) === name) found = true;
  });
  return found;
}

/** 顶层组件(函数声明 / const = 函数或包装调用):[名字, 节点]。 */
function topLevelComponents(ts, sf) {
  const out = [];
  for (const statement of sf.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) out.push([statement.name.text, statement]);
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.initializer) out.push([declaration.name.text, declaration]);
    }
  }
  return out;
}

/** 文件里作为 withFormFieldDefaultSpan 第一个参数出现过的名字(含 `const X = withFormFieldDefaultSpan(function X…)`)。 */
function declaredSpanNames(ctx, isDefaultSpanCall) {
  const { ts, sf } = ctx;
  const names = new Set();
  visit(ts, sf, (node) => {
    if (ts.isCallExpression(node) && isDefaultSpanCall(node)) declaredNamesOf(ts, node).forEach((name) => names.add(name));
  });
  return names;
}

/** 一个 withFormFieldDefaultSpan 调用声明了哪些名字:第一个参数(标识符 / 具名函数)与赋给的变量。 */
function declaredNamesOf(ts, call) {
  const first = call.arguments[0];
  const names = [];
  if (first && ts.isIdentifier(first)) names.push(first.text);
  if (first && ts.isFunctionExpression(first) && first.name) names.push(first.name.text);
  if (ts.isVariableDeclaration(call.parent) && ts.isIdentifier(call.parent.name)) names.push(call.parent.name.text);
  return names;
}

const WRAPPER_INFO = (name) =>
  `宿主包装件 ${name} 包 EntityPicker,没有声明缺省跨度:0.44 起是 1 列(原 Field 缺省 md 3 条轨道);客户等长名称挂 withFormFieldDefaultSpan(${name}, 2)(from "@easy-enterprise/ui/antd")`;

/** 没声明缺省跨度的 EntityPicker 宿主包装件:每个一条「注意」。 */
export function planEntityPickerWrappers(ctx, isDefaultSpanCall, out) {
  const { ts, sf } = ctx;
  const declared = declaredSpanNames(ctx, isDefaultSpanCall);
  for (const [name, node] of topLevelComponents(ts, sf)) {
    if (!/^[A-Z]/.test(name) || declared.has(name) || !containsLibraryTag(ctx, node, "EntityPicker")) continue;
    out.notes.push({ line: lineOf(sf, node.getStart(sf)), kind: "info", message: WRAPPER_INFO(name) });
  }
}
