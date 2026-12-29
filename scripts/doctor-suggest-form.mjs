// `easyui-doctor --suggest` 的手写表单校验检测器(suggest-form-engine):
// 同一函数里有错误映射 useState({})、手动必填判断(`if (!x)` / `!x.trim()`)、以及库 `Field`,
// 且没有 antd `Form` / 库 `FormField` → 迁到 antd Form + FormField。
// 启发式保守:简单受控输入、只有错误态展示、已经在 antd Form 里的都不报。
import { IGNORE_MARK, calleeName, finding, findNode, isIgnored, jsxOpening, tagName, unwrap, walk } from "./doctor-suggest-ast.mjs";
import { ANTD_ENTRY } from "./doctor-suggest-antd-map.mjs";

export const FORM_ENGINE_ID = "suggest-form-engine";

const SKIPPED_FILE = /\.(?:test|spec|stories)\.[^/]+$/;
const ANTD_MODULE = /^antd(?:\/(?:es|lib)\/[\w./-]+)?$/;
const ERROR_NAME = /error/i;
const FORM_FIX =
  `改用 antd \`Form\` + \`<FormField name label help>\`(\`${ANTD_ENTRY}\`):取值、规则、校验、服务端回填交给 antd Form,标签 / 必填 / 帮助 / 报错用 FormField。不要自造校验仓库,也不要从 antd Form 迁走。确属有意保留的在上一行写 \`// ${IGNORE_MARK} ${FORM_ENGINE_ID}\`。`;

function isFunctionLike({ ts }, node) {
  return ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node);
}

function bindingName(ctx, element) {
  return element && ctx.ts.isBindingElement(element) ? element.name : null;
}

function identText(ctx, node) {
  return node && ctx.ts.isIdentifier(node) ? node.text : null;
}

function arrayBinding(ctx, name) {
  if (!ctx.ts.isArrayBindingPattern(name) || name.elements.length < 1) return null;
  const value = identText(ctx, bindingName(ctx, name.elements[0]));
  if (!value) return null;
  return { value, setter: identText(ctx, bindingName(ctx, name.elements[1])) };
}

function isUseStateObject(ctx, node) {
  if (!ctx.ts.isCallExpression(node) || calleeName(ctx, node) !== "useState") return false;
  const arg = node.arguments[0];
  return Boolean(arg && ctx.ts.isObjectLiteralExpression(unwrap(ctx, arg)));
}

function errorStateIn(ctx, fn) {
  let found = null;
  walk(ctx.ts, fn, (node) => {
    if (found) return false;
    if (!ctx.ts.isVariableDeclaration(node) || !node.initializer) return true;
    const call = unwrap(ctx, node.initializer);
    if (!isUseStateObject(ctx, call)) return true;
    const names = arrayBinding(ctx, node.name);
    if (names && ERROR_NAME.test(names.value)) found = names;
    return found === null;
  });
  return found;
}

function isNegatedEmpty(ctx, node) {
  if (!ctx.ts.isPrefixUnaryExpression(node) || node.operator !== ctx.ts.SyntaxKind.ExclamationToken) return false;
  const expr = unwrap(ctx, node.operand);
  if (ctx.ts.isIdentifier(expr) || ctx.ts.isPropertyAccessExpression(expr)) return true;
  return ctx.ts.isCallExpression(expr) && ctx.ts.isPropertyAccessExpression(expr.expression) && expr.expression.name.text === "trim";
}

function isOwnedAssign(ctx, left, value) {
  if (!ctx.ts.isPropertyAccessExpression(left) && !ctx.ts.isElementAccessExpression(left)) return false;
  return ctx.ts.isIdentifier(left.expression) && left.expression.text === value;
}

function writesError(ctx, fn, value, setter) {
  return (
    findNode(ctx.ts, fn, (node) => {
      if (setter && ctx.ts.isCallExpression(node) && calleeName(ctx, node) === setter) return true;
      if (!ctx.ts.isBinaryExpression(node) || node.operatorToken.kind !== ctx.ts.SyntaxKind.EqualsToken) return false;
      return isOwnedAssign(ctx, node.left, value);
    }) !== null
  );
}

function openingName(ctx, node) {
  const opening = jsxOpening(ctx, node);
  return opening ? tagName(ctx, opening) : "";
}

function isAntdForm(ctx, opening) {
  const text = tagName(ctx, opening);
  if (text.includes(".")) return false;
  const info = ctx.imports.get(text);
  return Boolean(info && ANTD_MODULE.test(info.module) && info.name === "Form");
}

function hasField(ctx, fn) {
  return findNode(ctx.ts, fn, (node) => openingName(ctx, node) === "Field" || openingName(ctx, node).endsWith(".Field")) !== null;
}

function hasFormEngine(ctx, fn) {
  return (
    findNode(ctx.ts, fn, (node) => {
      const opening = jsxOpening(ctx, node);
      if (!opening) return false;
      const name = tagName(ctx, opening);
      return name === "FormField" || name.endsWith(".FormField") || isAntdForm(ctx, opening);
    }) !== null
  );
}

function isHandForm(ctx, fn) {
  const state = errorStateIn(ctx, fn);
  if (!state || hasFormEngine(ctx, fn) || !hasField(ctx, fn)) return false;
  if (findNode(ctx.ts, fn, (node) => isNegatedEmpty(ctx, node)) === null) return false;
  return writesError(ctx, fn, state.value, state.setter);
}

/** 手写错误映射 + 必填判断 + Field,没有 antd Form / FormField:每处函数一条。 */
export function detectHandForm(ctx) {
  if (SKIPPED_FILE.test(ctx.file)) return [];
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (!isFunctionLike(ctx, node) || !isHandForm(ctx, node) || isIgnored(ctx, node, FORM_ENGINE_ID)) return;
    out.push(
      finding(ctx, FORM_ENGINE_ID, node, {
        detail: "手写校验状态(useState 错误映射 + 手动必填判断)配 `Field`,库以 antd `Form` + `FormField` 为表单引擎",
        fix: FORM_FIX,
        replacement: `import { FormField } from "${ANTD_ENTRY}";`,
      }),
    );
  });
  return out;
}
