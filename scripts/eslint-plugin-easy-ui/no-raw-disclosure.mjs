// easy-ui/no-raw-disclosure:宿主不要手写裸露的展开/收起切换或原生 <details>。
//
// 1. 原生 `<details>` 展开收起无动效且样式不跟随主题:改用 `Disclosure` 或 `FormSection collapsible`。
// 2. 带有 `aria-expanded={x}` 的触发元素(排除弹层 / 菜单 / 组合框等),同级(或其直接父容器的同级)
//    出现 `{x && …}` 或 `{x ? … : null}` 条件渲染且未包在 `CollapseReveal` / `Disclosure` 等原语中时,
//    内容会直接闪现 / 消失:改用 `Disclosure` 或 `CollapseReveal`。
// 单点例外写 `// eslint-disable-next-line easy-ui/no-raw-disclosure -- <理由>`,整文件放行走 options.allow。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

const EXCLUDED_ROLES = new Set(["combobox", "menuitem", "menuitemcheckbox", "menuitemradio", "tab", "treeitem"]);

const EXCLUDED_TRIGGERS = new Set([
  "ActionMenu",
  "AnchoredPopover",
  "Card",
  "Disclosure",
  "ExpandableList",
  "ExpandableListToggle",
  "FormSection",
  "HoverCard",
  "MenuButton",
  "SplitButton",
]);

const ALLOWED_WRAPPERS = new Set([
  "ActionMenu",
  "AnchoredPopover",
  "CollapseReveal",
  "ConditionalReveal",
  "Dialog",
  "Disclosure",
  "ExpandableList",
  "HoverCard",
  "Menu",
  "PopoverSurface",
  "Portal",
  "SlideOver",
]);

function jsxName(nameNode) {
  if (!nameNode) return "";
  if (nameNode.type === "JSXIdentifier") return nameNode.name;
  if (nameNode.type === "JSXMemberExpression") return jsxName(nameNode.property);
  return "";
}

function findAttribute(opening, name) {
  return opening.attributes.find(
    (attr) => attr.type === "JSXAttribute" && attr.name?.type === "JSXIdentifier" && attr.name.name === name,
  );
}

function hasActiveHasPopup(opening) {
  const attr = findAttribute(opening, "aria-haspopup");
  if (!attr) return false;
  if (!attr.value) return true;
  if (attr.value.type === "Literal") return attr.value.value !== "false" && attr.value.value !== false;
  if (attr.value.type === "JSXExpressionContainer") {
    const expr = attr.value.expression;
    if (expr.type === "Literal") return expr.value !== false && expr.value !== "false";
    return true;
  }
  return true;
}

function isExcludedRole(opening) {
  const attr = findAttribute(opening, "role");
  if (!attr?.value) return false;
  const val = attr.value.type === "Literal" ? attr.value.value : attr.value.type === "JSXExpressionContainer" && attr.value.expression.type === "Literal" ? attr.value.expression.value : "";
  return typeof val === "string" && EXCLUDED_ROLES.has(val);
}

function unwrapExpr(node) {
  let current = node;
  while (current) {
    if (current.type === "TSAsExpression" || current.type === "TSSatisfiesExpression" || current.type === "TSNonNullExpression") {
      current = current.expression;
    } else if (current.type === "CallExpression" && current.callee.type === "Identifier" && current.callee.name === "Boolean" && current.arguments.length === 1) {
      current = current.arguments[0];
    } else {
      break;
    }
  }
  return current;
}

/** 提取可匹配的表达式键(如 `open`、`fold.open`、`!collapsed`);字面量或复杂调用返回 null。 */
function exprKey(node, sourceCode) {
  const expr = unwrapExpr(node);
  if (!expr) return null;
  if (expr.type === "Identifier" || expr.type === "MemberExpression") return sourceCode.getText(expr).replace(/\s+/g, "");
  if (expr.type === "UnaryExpression" && expr.operator === "!" && (expr.argument.type === "Identifier" || expr.argument.type === "MemberExpression")) {
    return `!${sourceCode.getText(expr.argument).replace(/\s+/g, "")}`;
  }
  return null;
}

function isNullishLiteral(node) {
  if (!node) return false;
  if (node.type === "Literal") return node.value === null || node.value === false;
  if (node.type === "Identifier") return node.name === "undefined";
  return false;
}

function isAllowedRevealNode(node) {
  const expr = unwrapExpr(node);
  if (!expr || expr.type !== "JSXElement") return false;
  return ALLOWED_WRAPPERS.has(jsxName(expr.openingElement.name));
}

function negateKey(key) {
  return key.startsWith("!") ? key.slice(1) : `!${key}`;
}

function isConditionalRawDisclosure(expr, key, sourceCode) {
  const testKey = exprKey(expr.test, sourceCode);
  if (testKey === key && isNullishLiteral(expr.alternate)) return !isAllowedRevealNode(expr.consequent);
  if (testKey === negateKey(key) && isNullishLiteral(expr.consequent)) return !isAllowedRevealNode(expr.alternate);
  return false;
}

/** 判断一个兄弟 JSXExpressionContainer 是否是 `{x && …}` / `{x ? … : null}` 形式的裸披露内容。 */
function isRawDisclosureSibling(sibling, key, sourceCode) {
  if (sibling.type !== "JSXExpressionContainer") return false;
  const expr = unwrapExpr(sibling.expression);
  if (!expr) return false;
  if (expr.type === "LogicalExpression" && expr.operator === "&&") {
    return exprKey(expr.left, sourceCode) === key && !isAllowedRevealNode(expr.right);
  }
  if (expr.type === "ConditionalExpression") return isConditionalRawDisclosure(expr, key, sourceCode);
  return false;
}

function siblingCandidates(triggerEl) {
  const parent = triggerEl.parent;
  if (!parent || (parent.type !== "JSXElement" && parent.type !== "JSXFragment")) return [];
  const direct = parent.children.filter((child) => child !== triggerEl);
  // 常见写法:按钮与右侧附加元素包在一层标题行 div 里,展开内容紧跟在标题行之后。
  if (parent.type === "JSXElement" && parent.parent && (parent.parent.type === "JSXElement" || parent.parent.type === "JSXFragment")) {
    return [...direct, ...parent.parent.children.filter((child) => child !== parent)];
  }
  return direct;
}

export const noRawDisclosure = {
  meta: {
    type: "suggestion",
    docs: { description: "禁止原生 <details> 与手写 aria-expanded + 条件渲染的裸披露切换,改用 Disclosure / CollapseReveal。" },
    schema: [{ type: "object", properties: ALLOW_PROPERTY, additionalProperties: false }],
    messages: {
      rawDetails: "原生 <details> 展开收起无动效且样式不跟随主题：改用 Disclosure 或 FormSection collapsible。",
      rawDisclosure: "手写 aria-expanded + 条件渲染会直接闪现/消失：改用 Disclosure（自带旋转箭头与 CollapseReveal）或 CollapseReveal。",
    },
  },
  create(context) {
    if (isAllowedFile(context, context.options[0])) return {};
    const { sourceCode } = context;

    return {
      JSXElement(node) {
        const opening = node.openingElement;
        const name = jsxName(opening.name);
        if (name === "details") {
          context.report({ node: opening, messageId: "rawDetails" });
          return;
        }
        if (EXCLUDED_TRIGGERS.has(name) || hasActiveHasPopup(opening) || isExcludedRole(opening)) return;
        const expandedAttr = findAttribute(opening, "aria-expanded");
        if (!expandedAttr?.value || expandedAttr.value.type !== "JSXExpressionContainer") return;
        const key = exprKey(expandedAttr.value.expression, sourceCode);
        if (!key) return;
        const hit = siblingCandidates(node).find((sibling) => isRawDisclosureSibling(sibling, key, sourceCode));
        if (hit) context.report({ node: hit, messageId: "rawDisclosure" });
      },
    };
  },
};
