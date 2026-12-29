// easy-ui/no-container-key-remount:页面容器上挂 `key`。
//
// `<ListPageTemplate key={tab} />` 会在 key 变化时把整个页面容器卸载再重建:滚动位置、
// 输入焦点、骨架与过渡全部丢失,表现为"整页闪一下"。切换内容应交给 TabSwitch / DataRegion /
// KeepPreviousFrame 这类原语(它们在容器不变的前提下换内容、保留上一帧)。DataRegion 确需重演首载
// (骨架 → 淡入)时用 `resetKeys`,不用 key。
// 列表渲染里的 key 是 React 要求的,不报:`.map` / `.flatMap` 回调、`Children.map(children, cb)`、
// `Array.from(xs, cb)`,以及同文件声明后按名字传给 `.map(renderX)` 的函数。
// 确有需要走 options.allow;单点例外写
// `// eslint-disable-next-line easy-ui/no-container-key-remount -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

/** 默认盯的页面容器组件名;`components` 选项在此基础上追加。 */
export const DEFAULT_CONTAINER_COMPONENTS = [
  "ListPageTemplate",
  "DetailPageTemplate",
  "WorkbenchTemplate",
  "SettingsPageTemplate",
  "FormPageTemplate",
  "AppShell",
  "TabSwitch",
  "DataRegion",
  "KeepPreviousFrame",
  "PageHeader",
];

const LIST_METHODS = new Set(["map", "flatMap"]);
const PASS_THROUGH = new Set([
  "ReturnStatement",
  "BlockStatement",
  "IfStatement",
  "ConditionalExpression",
  "LogicalExpression",
  "SequenceExpression",
  "ChainExpression",
  "TSAsExpression",
  "TSNonNullExpression",
]);
const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration"]);

/** JSX 元素名;`Ns.Component` 取最后一段。 */
export function jsxElementName(nameNode) {
  if (nameNode?.type === "JSXIdentifier") return nameNode.name;
  if (nameNode?.type === "JSXMemberExpression") return nameNode.property.name;
  return undefined;
}

/** `Children.map` / `React.Children.map` 的被调对象。 */
function isChildrenObject(node) {
  if (node?.type === "Identifier") return node.name === "Children";
  return node?.type === "MemberExpression" && node.property?.name === "Children";
}

/** 下标 1 的逐项回调:`Children.map(children, cb)`、`Array.from(xs, cb)`。 */
function isSecondArgCallback({ object, property }) {
  const name = property.name;
  if (name === "map") return isChildrenObject(object);
  return name === "from" && object.name === "Array";
}

/**
 * `arg` 是不是 `call` 的"逐项回调"实参:
 * `xs.map(cb)` / `xs.flatMap(cb)`(下标 0)、`Children.map(children, cb)` 与 `Array.from(xs, cb)`(下标 1)。
 */
function isListCallArg(call, arg) {
  if (call?.type !== "CallExpression" || call.callee.type !== "MemberExpression") return false;
  const index = call.arguments.indexOf(arg);
  if (index === 0) return LIST_METHODS.has(call.callee.property.name);
  return index === 1 && isSecondArgCallback(call.callee);
}

/** 函数的声明变量:`function renderX(){}` 或 `const renderX = () => …`。 */
function declaredVariables(fn, sourceCode) {
  if (fn.type === "FunctionDeclaration") return sourceCode.getDeclaredVariables(fn);
  const declarator = fn.parent;
  return declarator?.type === "VariableDeclarator" && declarator.init === fn ? sourceCode.getDeclaredVariables(declarator) : [];
}

/** 函数本身是逐项回调,或者同文件里有人把它(按名字)传给了 `.map(renderX)` 这类调用。 */
function isListCallback(fn, sourceCode) {
  if (isListCallArg(fn.parent, fn)) return true;
  return declaredVariables(fn, sourceCode).some((variable) =>
    variable.references.some((ref) => isListCallArg(ref.identifier.parent, ref.identifier)),
  );
}

/** 元素是不是列表回调直接产出的列表项(沿 return / 三元 / && 往上走到回调)。 */
export function isListItem(element, sourceCode) {
  let current = element;
  while (current.parent) {
    const { parent } = current;
    if (FUNCTIONS.has(parent.type)) return isListCallback(parent, sourceCode);
    if (!PASS_THROUGH.has(parent.type)) return false;
    current = parent;
  }
  return false;
}

export const noContainerKeyRemount = {
  meta: {
    type: "problem",
    docs: { description: "页面容器组件上不要挂 key(会整页卸载重建),切换内容交给 TabSwitch / DataRegion。" },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          components: { type: "array", items: { type: "string" }, uniqueItems: true },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      containerKey:
        "`{{name}}` 上的 key 会让整个页面容器卸载重建(滚动 / 焦点 / 过渡全丢):内容切换改用 TabSwitch / DataRegion / KeepPreviousFrame;DataRegion 要重演首载用 `resetKeys`。",
    },
  },
  create(context) {
    const options = context.options[0] ?? {};
    if (isAllowedFile(context, options)) return {};
    const names = new Set([...DEFAULT_CONTAINER_COMPONENTS, ...(options.components ?? [])]);
    return {
      JSXOpeningElement(node) {
        const name = jsxElementName(node.name);
        if (!name || !names.has(name) || isListItem(node.parent, context.sourceCode)) return;
        const key = node.attributes.find((attr) => attr.type === "JSXAttribute" && attr.name?.name === "key");
        if (key) context.report({ node: key, messageId: "containerKey", data: { name } });
      },
    };
  },
};
