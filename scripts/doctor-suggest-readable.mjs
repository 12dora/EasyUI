// `easyui-doctor --suggest`:检测在 万 / 亿 / 吨 附近手写 toFixed / Intl.NumberFormat 的代码,
// 建议改用 Money / Quantity 的 primary="readable" + readable("below" | "inline" | "title")。
import { IGNORE_MARK, finding, findNode, isIgnored, lineOf, walk } from "./doctor-suggest-ast.mjs";

export const READABLE_SCALE_ID = "suggest-readable-scale";

const SKIPPED_FILE = /\.(?:test|spec|stories)\.[^/]+$/;
const WEIGHT_COMPOUND = /万吨/g;
const MONEY_UNIT = /[万亿]/;
const WEIGHT_UNIT = /吨/;
const ANY_SCALE_UNIT = /[万亿吨]/;

function isWeightOnly(unitText) {
  if (!WEIGHT_UNIT.test(unitText)) return false;
  return !MONEY_UNIT.test(unitText.replace(WEIGHT_COMPOUND, ""));
}

function isToFixedCall(ts, node) {
  return ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "toFixed";
}

function isIntlNumberFormat(ts, node) {
  if (!ts.isNewExpression(node) && !ts.isCallExpression(node)) return false;
  const expr = node.expression;
  return ts.isPropertyAccessExpression(expr) && ts.isIdentifier(expr.expression) && expr.expression.text === "Intl" && expr.name.text === "NumberFormat";
}

function isScaleTextNode(ts, node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
    return ANY_SCALE_UNIT.test(node.text);
  }
  return ts.isJsxText(node) && ANY_SCALE_UNIT.test(node.text);
}

/** 向上找到包含该调用的语句或 JSX 元素,在其中查找 万 / 亿 / 吨 字面量。 */
function enclosingUnitText(ts, node) {
  let scope = node.parent;
  while (scope && !ts.isStatement(scope) && !ts.isJsxElement(scope) && !ts.isSourceFile(scope)) {
    scope = scope.parent;
  }
  if (!scope || ts.isSourceFile(scope)) return null;
  const hit = findNode(ts, scope, (child) => isScaleTextNode(ts, child));
  return hit ? hit.text : null;
}

/** 在 万 / 亿 / 吨 附近手写 `toFixed` / `Intl.NumberFormat` → `Money` / `Quantity` 的 `primary="readable"`。 */
export function detectReadableScale(ctx) {
  if (SKIPPED_FILE.test(ctx.file)) return [];
  const { ts } = ctx;
  const out = [];
  const seenLines = new Set();
  walk(ts, ctx.sf, (node) => {
    if (!isToFixedCall(ts, node) && !isIntlNumberFormat(ts, node)) return;
    if (isIgnored(ctx, node, READABLE_SCALE_ID)) return;
    const unitText = enclosingUnitText(ts, node);
    if (!unitText) return;
    const line = lineOf(ctx, node);
    if (seenLines.has(line)) return;
    seenLines.add(line);
    const weightOnly = isWeightOnly(unitText);
    const replacement = weightOnly
      ? '<Quantity value={…} unit="kg" weight="kg" primary="readable" readable="below" />'
      : '<Money value={…} primary="readable" readable="below" />';
    out.push(
      finding(ctx, READABLE_SCALE_ID, node, {
        detail: "手写 toFixed / Intl.NumberFormat 拼接万 / 亿 / 吨,库已有 Money / Quantity 的主单位换算",
        fix: `金额改用 \`<Money primary="readable" readable="below" | "inline" | "title" />\`(列用 \`moneyColumn\`),重量改用 \`<Quantity weight="kg" primary="readable" readable="below" | "inline" | "title" />\`(列用 \`quantityColumn\`),自动遵循账号偏好与舍入规则。确属有意保留的在上一行写 \`// ${IGNORE_MARK} ${READABLE_SCALE_ID}\`。`,
        replacement,
      }),
    );
  });
  return out;
}
