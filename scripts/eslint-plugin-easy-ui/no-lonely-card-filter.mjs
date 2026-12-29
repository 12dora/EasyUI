// easy-ui/no-lonely-card-filter:带 CardHeader 的 Card 内,禁止把 FilterBar / SegmentedToggle / FilterToggleChip
// (以及宿主配置的包装组件,如 ListFilterBar、MoneyModeToggle)作为 CardBody / CardInset 的首个子节点单独占一行 ——
// 快筛应放到「CardHeader filters(靠左紧跟标题)」,搜索和视图切换放到「CardHeader toolbar(靠右)」,与标题同行。
//
// 选项:
//   allow            —— 整文件放行的 glob,默认无;
//   cardComponents   —— 视为卡片容器的组件名,替换默认 ["Card"];
//   headerComponents —— 视为卡片标题带的组件名,替换默认 ["CardHeader"];
//   bodyComponents   —— 视为卡片正文 / 内边距容器的组件名,替换默认 ["CardBody", "CardInset"];
//   filterComponents —— 视为筛选 / 切换控件的组件名,替换默认 ["FilterBar", "SegmentedToggle", "FilterToggleChip", "ListFilterBar", "MoneyModeToggle"];
//   extraComponents  —— 在默认(或替换后)筛选控件名单外追加宿主包装名,如 ["ViewToggle", "LineFilter"]。
// 单点例外写 `// eslint-disable-next-line easy-ui/no-lonely-card-filter -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

export const DEFAULT_CARD_COMPONENTS = ["Card"];
export const DEFAULT_HEADER_COMPONENTS = ["CardHeader"];
export const DEFAULT_BODY_COMPONENTS = ["CardBody", "CardInset"];
export const DEFAULT_CARD_FILTER_COMPONENTS = ["FilterBar", "SegmentedToggle", "FilterToggleChip", "ListFilterBar", "MoneyModeToggle"];

const TYPE_WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression", "ParenthesizedExpression"]);

function elementName(nameNode) {
  if (!nameNode) return undefined;
  if (nameNode.type === "JSXIdentifier") return nameNode.name;
  return nameNode.type === "JSXMemberExpression" ? nameNode.property.name : undefined;
}

function isBlankChild(child) {
  if (!child) return true;
  if (child.type === "JSXText") return child.value.trim() === "";
  return child.type === "JSXExpressionContainer" && child.expression.type === "JSXEmptyExpression";
}

function meaningfulChildren(children) {
  return (children ?? []).filter((child) => !isBlankChild(child));
}

function buildRule(options = {}) {
  const baseFilters = options.filterComponents ?? DEFAULT_CARD_FILTER_COMPONENTS;
  const extraFilters = options.extraComponents ?? [];
  return {
    cards: new Set(options.cardComponents ?? DEFAULT_CARD_COMPONENTS),
    headers: new Set(options.headerComponents ?? DEFAULT_HEADER_COMPONENTS),
    bodies: new Set(options.bodyComponents ?? DEFAULT_BODY_COMPONENTS),
    filters: new Set([...baseFilters, ...extraFilters]),
  };
}

function unwrapExpression(node) {
  let current = node;
  while (current && (TYPE_WRAPPERS.has(current.type) || current.type === "JSXExpressionContainer")) {
    current = current.expression;
  }
  return current;
}

function headerBranchNodes(node) {
  if (node.type === "JSXFragment") return meaningfulChildren(node.children);
  if (node.type === "ConditionalExpression") return [node.consequent, node.alternate];
  if (node.type === "LogicalExpression") return [node.left, node.right];
  return node.type === "ArrayExpression" ? node.elements : [];
}

/** 展开卡片直属层级的 Fragment / 表达式 / 条件分支,检查是否存在 CardHeader。 */
function containsHeaderNode(rawNode, rule) {
  const node = unwrapExpression(rawNode);
  if (!node) return false;
  if (node.type === "JSXElement") return rule.headers.has(elementName(node.openingElement.name) ?? "");
  return headerBranchNodes(node).some((child) => containsHeaderNode(child, rule));
}

function cardHasHeader(cardElement, rule) {
  return meaningfulChildren(cardElement.children).some((child) => containsHeaderNode(child, rule));
}

/** 向上找最近的 Card(遇到另一层 Card 即停):若该 Card 含 CardHeader 则返回 true。 */
function inCardWithHeader(node, rule) {
  let current = node.parent;
  while (current) {
    if (current.type === "JSXElement") {
      const name = elementName(current.openingElement.name);
      if (name && rule.cards.has(name)) return cardHasHeader(current, rule);
    }
    current = current.parent;
  }
  return false;
}

function firstBranchNodes(node) {
  if (node.type === "JSXFragment") return meaningfulChildren(node.children).slice(0, 1);
  if (node.type === "ConditionalExpression") return [node.consequent, node.alternate];
  if (node.type === "LogicalExpression") return node.operator === "&&" ? [node.right] : [node.left, node.right];
  return node.type === "ArrayExpression" ? [node.elements.find(Boolean)] : [];
}

/** 提取作为「首个子节点」渲染出的 JSX 元素分支(穿透 Fragment、条件表达式、逻辑与/或)。 */
function firstLeafElements(rawNode, out = []) {
  const node = unwrapExpression(rawNode);
  if (!node) return out;
  if (node.type === "JSXElement") {
    out.push(node);
    return out;
  }
  for (const branch of firstBranchNodes(node)) firstLeafElements(branch, out);
  return out;
}

const stringList = { type: "array", items: { type: "string" }, uniqueItems: true };
const FILTER_SLOT_COMPONENTS = new Set(["FilterToggleChip", "FilterBar", "ListFilterBar"]);
const TOOLBAR_SLOT_COMPONENTS = new Set(["SegmentedToggle", "MoneyModeToggle"]);

function targetSlotOf(name) {
  if (FILTER_SLOT_COMPONENTS.has(name)) return "CardHeader filters（快筛，靠左紧跟标题）";
  if (TOOLBAR_SLOT_COMPONENTS.has(name)) return "CardHeader toolbar（搜索 / 视图切换，靠右）";
  return "CardHeader filters（快筛）或 toolbar（搜索 / 视图切换）";
}

export const noLonelyCardFilter = {
  meta: {
    type: "problem",
    docs: {
      description:
        "带 CardHeader 的 Card 内,禁止将 FilterBar / SegmentedToggle / FilterToggleChip(或宿主筛选包装组件)作为 CardBody / CardInset 的首个子节点单独占一行;快筛放 CardHeader filters,搜索和视图切换放 CardHeader toolbar,与标题同行。",
    },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          cardComponents: { ...stringList, description: "视为 Card 的组件名,替换默认 Card。" },
          headerComponents: { ...stringList, description: "视为 CardHeader 的组件名,替换默认 CardHeader。" },
          bodyComponents: { ...stringList, description: "视为 CardBody / CardInset 的容器名,替换默认名单。" },
          filterComponents: { ...stringList, description: "视为筛选 / 切换控件的组件名,替换默认 FilterBar / SegmentedToggle / FilterToggleChip / ListFilterBar / MoneyModeToggle。" },
          extraComponents: { ...stringList, description: "追加宿主筛选 / 切换包装组件名(如 ViewToggle、LineFilter)。" },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      lonelyCardFilter: "{{found}} 请放到 {{target}}，与标题同行，不要作为 <{{container}}> 的首个子节点单独占一行。",
    },
  },
  create(context) {
    const options = context.options[0];
    if (isAllowedFile(context, options)) return {};
    const rule = buildRule(options);
    return {
      JSXElement(node) {
        const container = elementName(node.openingElement.name);
        if (!container || !rule.bodies.has(container)) return;
        if (!inCardWithHeader(node, rule)) return;
        const firstChild = meaningfulChildren(node.children)[0];
        if (!firstChild) return;
        for (const leaf of firstLeafElements(firstChild)) {
          const name = elementName(leaf.openingElement.name);
          if (name && rule.filters.has(name)) {
            context.report({
              node: leaf.openingElement,
              messageId: "lonelyCardFilter",
              data: { found: `<${name}>`, container, target: targetSlotOf(name) },
            });
          }
        }
      },
    };
  },
};
