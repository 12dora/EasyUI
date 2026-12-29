// `easyui-doctor --suggest` 的间距检测器:表单 / 模板区块上手写的纵向间距(space-y / gap / mt / mb / my / py)。
// 与 eslint 规则 easy-ui/no-adhoc-form-spacing 同一份判定(eslint-plugin-easy-ui/form-spacing-match.mjs):
// 这里只把 TypeScript 语法树归一成判定需要的元素描述,存量代码先看建议,新代码由 lint 拦。
import { classTokens, finding, jsxOpening, tagName, walk } from "./doctor-suggest-ast.mjs";
import { describeIssue, formSpacingIssue, normalizeName, REASON_FIX, TEMPLATE_NAME } from "./eslint-plugin-easy-ui/form-spacing-match.mjs";

/** 子节点意义上的父元素:穿透 Fragment / `{表达式}` / map 回调;途经属性值(槽位)则没有父元素。 */
function parentElement({ ts }, node) {
  for (let current = node.parent; current; current = current.parent) {
    if (ts.isJsxElement(current)) return current;
    if (ts.isJsxAttribute(current) || ts.isSourceFile(current)) return null;
  }
  return null;
}

/** 表达式里最外层的 JSX 元素。 */
function outermostElements(ctx, root) {
  const out = [];
  walk(ctx.ts, root, (node) => {
    if (node === root) return true;
    if (!jsxOpening(ctx, node) || ctx.ts.isJsxOpeningElement(node)) return true;
    out.push(node);
    return false;
  });
  return out;
}

function childElements(ctx, node) {
  if (!ctx.ts.isJsxElement(node)) return [];
  return node.children.flatMap((child) => {
    if (ctx.ts.isJsxElement(child) || ctx.ts.isJsxSelfClosingElement(child)) return [child];
    return ctx.ts.isJsxFragment(child) || ctx.ts.isJsxExpression(child) ? outermostElements(ctx, child) : [];
  });
}

function nameOf(ctx, node) {
  return tagName(ctx, jsxOpening(ctx, node));
}

function isInsideTemplate(ctx, node) {
  for (let current = node.parent; current; current = current.parent) {
    const opening = ctx.ts.isJsxElement(current) || ctx.ts.isJsxSelfClosingElement(current) ? jsxOpening(ctx, current) : null;
    if (opening && TEMPLATE_NAME.test(normalizeName(tagName(ctx, opening)) ?? "")) return true;
  }
  return false;
}

/** TypeScript 的 JSX 元素 → 共用判定的元素描述。 */
function describeElement(ctx, node) {
  const parent = parentElement(ctx, node);
  return {
    name: nameOf(ctx, node),
    tokens: classTokens(ctx, jsxOpening(ctx, node)),
    parentName: parent ? nameOf(ctx, parent) : null,
    childNames: childElements(ctx, node).map((child) => nameOf(ctx, child)),
    insideTemplate: isInsideTemplate(ctx, node),
  };
}

/** 可直接照抄的替换写法;没有现成替换的就是删掉那几个类。 */
const REPLACEMENT = {
  fieldWrapper: "<FormGrid>…</FormGrid>",
  templateStack: 'className="ui-stack-lg"(多列用 <CardGrid>)',
};

function replacementOf(found) {
  return REPLACEMENT[found.reason] ?? `删掉 ${found.tokens.join(" ")}`;
}

/** 每处手写纵向间距一条建议;判定与 lint 规则一致,修法同 lint 消息。 */
export function detectAdhocSpacing(ctx) {
  if (!/\.(?:tsx|jsx)$/.test(ctx.file)) return [];
  const out = [];
  walk(ctx.ts, ctx.sf, (node) => {
    if (!ctx.ts.isJsxElement(node) && !ctx.ts.isJsxSelfClosingElement(node)) return;
    if (classTokens(ctx, jsxOpening(ctx, node)).length === 0) return;
    const found = formSpacingIssue(describeElement(ctx, node));
    if (!found) return;
    out.push(
      finding(ctx, "suggest-adhoc-spacing", jsxOpening(ctx, node), {
        detail: describeIssue(found),
        fix: `${REASON_FIX[found.reason]}(新代码由 lint 规则 easy-ui/no-adhoc-form-spacing 拦截。)`,
        replacement: replacementOf(found),
      }),
    );
  });
  return out;
}
