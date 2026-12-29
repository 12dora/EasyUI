// easy-ui/no-adhoc-form-spacing:表单 / 模板区块上手写的纵向间距(space-y / gap / mt / mb / my / py)。
//
// 表单的纵向节奏只有一把刻度:Field 之间由 FormGrid / FormLayout / FormSection 给,标签→控件由 Field 给,
// 模板区块之间由模板给,全部读 `--ui-gap-*` / `--ui-field-gap`,跟着「行距」偏好整体切换。在这些位置上手写
// `space-y-4` / `mb-3` / `py-2`,每页松紧就不一样,也不随偏好动。判定见 form-spacing-match.mjs
// (与 `easyui-doctor --suggest` 的 suggest-adhoc-spacing 同一份)。
//
// 不管:横向间距、0 / auto 复位、用刻度变量写的值、非表单的自定义布局。
//
// 选项:
//   allow  —— 整文件放行的 glob,默认无。
// 宿主自封装的字段组件(根元素是 Field 的组件、或声明前有 `/** @easyui-field */`)自动视同 Field,不用登记,见 field-detection.mjs。
// 单点例外写 `// eslint-disable-next-line easy-ui/no-adhoc-form-spacing -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";
import { collectClassText, splitClassTokens } from "./class-tokens.mjs";
import { createFieldDetector } from "./field-detection.mjs";
import { FIELD_NAMES, TEMPLATE_NAME, formSpacingIssue, normalizeName, REASON_FIX } from "./form-spacing-match.mjs";

/** 标签名原文:`Field`、`Ui.Field`、`Form.Item`。 */
function tagText(nameNode) {
  if (nameNode.type === "JSXIdentifier") return nameNode.name;
  if (nameNode.type === "JSXMemberExpression") return `${tagText(nameNode.object)}.${nameNode.property.name}`;
  return nameNode.type === "JSXNamespacedName" ? `${nameNode.namespace.name}:${nameNode.name.name}` : null;
}

function classTokensOf(opening) {
  const attr = opening.attributes.find((item) => item.type === "JSXAttribute" && item.name?.type === "JSXIdentifier" && item.name.name === "className");
  return attr ? splitClassTokens(collectClassText(attr.value)) : [];
}

const TRANSPARENT = new Set(["JSXFragment", "JSXExpressionContainer", "JSXSpreadChild"]);

/** 子节点意义上的父元素:穿透 Fragment / 表达式 / map 回调;途经属性值(槽位)则没有父元素。 */
function parentElement(element) {
  for (let current = element.parent; current; current = current.parent) {
    if (current.type === "JSXElement") return current;
    if (current.type === "JSXAttribute" || current.type === "Program") return null;
  }
  return null;
}

/** 表达式里最外层的 JSX 元素(`{a && <X/>}`、`{list.map(() => <X/>)}`)。 */
function outermostElements(node, out) {
  if (!node || typeof node.type !== "string") return out;
  if (node.type === "JSXElement") {
    out.push(node);
    return out;
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "parent" || !value || typeof value !== "object") continue;
    if (Array.isArray(value)) value.forEach((item) => outermostElements(item, out));
    else outermostElements(value, out);
  }
  return out;
}

function childElements(element) {
  return element.children.flatMap((child) => {
    if (child.type === "JSXElement") return [child];
    return TRANSPARENT.has(child.type) ? outermostElements(child, []).filter((found) => found !== element) : [];
  });
}

function isInsideTemplate(sourceCode, opening) {
  return sourceCode.getAncestors(opening).some((ancestor) => ancestor.type === "JSXElement" && TEMPLATE_NAME.test(normalizeName(tagText(ancestor.openingElement.name)) ?? ""));
}

/** ESTree 元素 → 共用判定的元素描述。 */
export function describeElement(sourceCode, opening) {
  const element = opening.parent;
  const parent = parentElement(element);
  return {
    name: tagText(opening.name),
    tokens: classTokensOf(opening),
    parentName: parent ? tagText(parent.openingElement.name) : null,
    childNames: childElements(element).map((child) => tagText(child.openingElement.name)),
    insideTemplate: isInsideTemplate(sourceCode, opening),
  };
}

const MESSAGES = Object.fromEntries(Object.entries(REASON_FIX).map(([reason, fix]) => [reason, `手写纵向间距 {{tokens}}:${fix}`]));

export const noAdhocFormSpacing = {
  meta: {
    type: "suggestion",
    docs: { description: "表单 / 模板区块的纵向间距走 FormGrid / FormLayout / FormSection / 模板与 --ui-gap-* 刻度,不手写 space-y / gap / mt / mb / my / py。" },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
        },
        additionalProperties: false,
      },
    ],
    messages: MESSAGES,
  },
  create(context) {
    const options = context.options[0];
    if (isAllowedFile(context, options)) return {};
    const detector = createFieldDetector(context, { base: FIELD_NAMES });
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    return {
      JSXOpeningElement(node) {
        if (classTokensOf(node).length === 0) return;
        const found = formSpacingIssue(describeElement(sourceCode, node), (name) => detector.isField(name));
        if (found) context.report({ node, messageId: found.reason, data: { tokens: found.tokens.join(" ") } });
      },
    };
  },
};
