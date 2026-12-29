// easy-ui/no-layout-animation:宿主动画化布局属性。
//
// 对 width / height / top / left / margin / padding 做过渡,每一帧都触发布局重排:
// 下方内容跟着抖、长列表掉帧,还会把"出现 / 折叠"做成与其它页不一致的手感。
// 出入场用 opacity + transform(Reveal),折叠展开用 CollapseReveal,不要自己动画尺寸。
//   (a) motion 风格 props(animate / initial / exit / while* / transition)的对象字面量里出现布局属性键;
//   (b) className 里的 `transition-all`,以及 `transition-[…]` 方括号里含布局属性;
//   (c) 内联 `style={{ transition: "height .2s" }}`(含 transitionProperty)的字符串里有布局属性或 all。
// 确有需要走 options.allow;单点例外写
// `// eslint-disable-next-line easy-ui/no-layout-animation -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";
import { baseUtility, collectClassText, isClassAttribute, splitClassTokens } from "./class-tokens.mjs";

const MOTION_PROPS = new Set([
  "animate",
  "initial",
  "exit",
  "whileHover",
  "whileTap",
  "whileFocus",
  "whileInView",
  "transition",
]);

/** camelCase / kebab-case 的布局属性键:width height top left right bottom margin* padding* min/max-width|height。 */
const LAYOUT_KEY =
  /^(?:width|height|top|left|right|bottom|(?:min|max)(?:Width|Height|-width|-height)|(?:margin|padding)(?:[A-Z].*|-.+)?)$/;

const LAYOUT_PROPERTY_WORD =
  "(?:min-|max-)?(?:width|height)|top|left|right|bottom|margin(?:-[a-z]+)?|padding(?:-[a-z]+)?";

/** `transition-[…]` 方括号内的 CSS 属性名(逗号 / 下划线 / 空白分隔)里的布局属性。 */
const LAYOUT_PROPERTY_IN_BRACKETS = new RegExp(`(?:^|[,_\\s(])(?:${LAYOUT_PROPERTY_WORD})(?=$|[,_\\s)])`);

/** 内联 style 的 `transition` 简写 / `transitionProperty` 字符串里的布局属性或 `all`。 */
const LAYOUT_PROPERTY_IN_STYLE = new RegExp(`(?:^|[,\\s])(?:all|${LAYOUT_PROPERTY_WORD})(?=$|[,\\s;])`, "i");
const STYLE_TRANSITION_KEYS = new Set(["transition", "transitionProperty"]);

/** 对象字面量里的键名(标识符 / 字符串),其余(计算键、展开)返回 undefined。 */
function propertyName(property) {
  if (property.type !== "Property" || property.computed) return undefined;
  const { key } = property;
  if (key.type === "Identifier") return key.name;
  return key.type === "Literal" ? String(key.value) : undefined;
}

/** 一个对象字面量里命中的布局属性键。 */
export function layoutKeys(objectNode) {
  return objectNode.properties.map(propertyName).filter((name) => name !== undefined && LAYOUT_KEY.test(name));
}

/** className token 是否在动画化布局:`transition-all` 或 `transition-[…布局属性…]`。 */
export function isLayoutTransitionToken(token) {
  const utility = baseUtility(token);
  if (utility === "transition-all") return true;
  const match = /^transition-\[(.*)\]$/.exec(utility);
  return Boolean(match) && LAYOUT_PROPERTY_IN_BRACKETS.test(match[1]);
}

function unwrap(node) {
  let current = node;
  while (current && (current.type === "TSAsExpression" || current.type === "TSSatisfiesExpression")) {
    current = current.expression;
  }
  return current;
}

/** motion 风格 props(animate / initial …)对象字面量里的布局属性键;不是这类 prop 返回空。 */
export function motionPropLayoutKeys(attribute) {
  if (attribute.name?.type !== "JSXIdentifier" || !MOTION_PROPS.has(attribute.name.name)) return [];
  const { value } = attribute;
  const expression = value?.type === "JSXExpressionContainer" ? unwrap(value.expression) : undefined;
  return expression?.type === "ObjectExpression" ? layoutKeys(expression) : [];
}

/** `style={{ transition: "height .2s" }}` 里写了布局属性(或 all)的那些字符串。 */
export function styleTransitionValues(attribute) {
  if (attribute.name?.type !== "JSXIdentifier" || attribute.name.name !== "style") return [];
  const container = attribute.value;
  const expression = container?.type === "JSXExpressionContainer" ? unwrap(container.expression) : undefined;
  if (expression?.type !== "ObjectExpression") return [];
  return expression.properties
    .filter((property) => STYLE_TRANSITION_KEYS.has(propertyName(property)))
    .flatMap((property) => collectClassText(property.value))
    .map((text) => text.trim())
    .filter((text) => LAYOUT_PROPERTY_IN_STYLE.test(text));
}

export const noLayoutAnimation = {
  meta: {
    type: "suggestion",
    docs: { description: "宿主不要动画化 width / height / margin / padding 等布局属性(含 transition-all)。" },
    schema: [{ type: "object", properties: ALLOW_PROPERTY, additionalProperties: false }],
    messages: {
      layoutProp:
        "动画化布局属性 `{{name}}` 会逐帧触发重排:出入场用 opacity / transform(Reveal),折叠展开用 CollapseReveal。",
      layoutTransition:
        "`{{token}}` 会对布局属性做过渡:只过渡 opacity / transform / 颜色(transition-colors、transition-opacity、transition-transform)。",
      layoutStyleTransition:
        "内联 style 的 transition `{{value}}` 会对布局属性(或 all)做过渡:只过渡 opacity / transform / 颜色。",
    },
  },
  create(context) {
    if (isAllowedFile(context, context.options[0])) return {};
    const checkClassName = (node) => {
      for (const token of splitClassTokens(collectClassText(node.value)).filter(isLayoutTransitionToken)) {
        context.report({ node, messageId: "layoutTransition", data: { token } });
      }
    };
    const checkMotionProp = (node) => {
      for (const name of motionPropLayoutKeys(node)) context.report({ node, messageId: "layoutProp", data: { name } });
    };
    const checkStyle = (node) => {
      for (const value of styleTransitionValues(node)) {
        context.report({ node, messageId: "layoutStyleTransition", data: { value } });
      }
    };
    return {
      JSXAttribute(node) {
        if (isClassAttribute(node)) checkClassName(node);
        else if (node.name?.name === "style") checkStyle(node);
        else checkMotionProp(node);
      },
    };
  },
};
