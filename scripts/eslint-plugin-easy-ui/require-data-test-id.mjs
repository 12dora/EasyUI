// easy-ui/require-data-test-id:可交互元素缺少 data-test-id。
//
// e2e 与对齐回归靠 `data-test-id` 定位控件;宿主手写的 <button> / <a href> / 表单控件 / role=button 节点
// 没有稳定锚点,改一次文案或结构测试就碎。EasyUI 组件统一用 `testId` 属性映射成 `data-test-id`。
//
// 盯的元素(JSX 开标签):
//   · 原生 `button` / `select` / `textarea` / `input`(type="hidden" 除外),`a` 仅限带 href 的;
//     最后一段小写的成员写法(`motion.button`、`styled.a`)同样按原生标签检查;
//   · `role` 为 button | link | tab | menuitem | checkbox | switch | option 的任意元素;
//   · `components` 选项里的组件(默认 Button / GuardedButton / GuardedLink / RouterLink / Link / IconButton,含 `Ui.Button`);
//   · 任何从 `next/link` 默认导入的组件(不论本地起什么名字)。
// 锚点:`components` 名单里、且从 `@easy-enterprise/ui*` 导入的 EasyUI 组件(`testId` 映射成 `data-test-id`)只认 `testId`,
// 写原生 `data-test-id` 报 `nativeTestId`(库按钮的链接模式不透传它,只有 `testId` 在两种模式下都生效);
// 同名但不是从库导入的组件(antd 的 Button、宿主自己的 Button)没有 `testId` 属性,写 `data-test-id` 才是对的,不报;
// 原生元素、`next/link` 的 Link 与 `domComponents` 里把属性原样落到 DOM 的组件(默认 Link —— 宿主路由 Link)
// 必须写 `data-test-id`:`testId` 到这里只会变成无效的 DOM 属性,不会渲染成锚点。对这类组件写了 `testId` 报 `domTestId`,
// 站内链接改用库的 `RouterLink`(`@easy-enterprise/ui/router`,`testId` 自动落到 `data-test-id`,Next 宿主见 docs/NEXT.md)。
// 从 `@easy-enterprise/ui*` 导入的同名组件(如 `import { RouterLink as Link }`)是库组件,`testId` 照常算。
// 出现 JSX 展开 `{...props}` 时无法静态判断,放行。
// `aria-hidden` 为 true 的元素不是交互入口,跳过。
//
// 选项:
//   allow      —— 整文件放行的 glob;测试 / 故事文件(`**/*.test.*` `**/*.spec.*` `**/*.stories.*`)始终放行,无需配置;
//   components —— 整体替换默认组件名单(传 [] 即只查原生元素);
//   domComponents —— 整体替换「属性直落 DOM、只认 data-test-id」的组件名单(默认 Link)。
// 单点例外写 `// eslint-disable-next-line easy-ui/require-data-test-id -- <理由>`,理由必填。
import { ALLOW_PROPERTY, globToRegExp, isAllowedFile, relativeFilename } from "./allow-globs.mjs";

export const DEFAULT_COMPONENTS = ["Button", "GuardedButton", "GuardedLink", "RouterLink", "Link", "IconButton"];
/** 默认导出就是「属性直落 DOM 的链接」的模块。 */
const DOM_LINK_MODULES = new Set(["next/link"]);
const LIBRARY_MODULE = /^@easy-enterprise\/ui(?:\/|$)/;
/** 属性直接展开到 DOM 的组件:`testId` 渲染不出锚点,只认 `data-test-id`。 */
export const DEFAULT_DOM_COMPONENTS = ["Link"];
/** 默认放行的文件:测试与故事不是产品界面。 */
export const DEFAULT_ALLOW = ["**/*.test.*", "**/*.spec.*", "**/*.stories.*"];

const ALWAYS_INTERACTIVE = new Set(["button", "select", "textarea"]);
const INTERACTIVE_ROLES = new Set(["button", "link", "tab", "menuitem", "checkbox", "switch", "option"]);
const DEFAULT_ALLOW_PATTERNS = DEFAULT_ALLOW.map(globToRegExp);

/** JSX 元素名;`Ns.Button` 取最后一段,命名空间名(svg:a)返回 undefined。 */
function elementName(nameNode) {
  if (nameNode.type === "JSXIdentifier") return nameNode.name;
  return nameNode.type === "JSXMemberExpression" ? nameNode.property.name : undefined;
}

/** 原生元素:首字母小写的 JSXIdentifier,或最后一段小写的成员写法(`motion.button`、`styled.a`,按原生标签对待)。 */
function isNative(nameNode) {
  if (nameNode.type === "JSXMemberExpression") return /^[a-z]/.test(nameNode.property.name);
  return nameNode.type === "JSXIdentifier" && /^[a-z]/.test(nameNode.name);
}

function attributeName(attribute) {
  if (attribute.type !== "JSXAttribute") return undefined;
  return attribute.name.type === "JSXNamespacedName" ? `${attribute.name.namespace.name}:${attribute.name.name.name}` : attribute.name.name;
}

function findAttribute(node, name) {
  return node.attributes.find((attribute) => attributeName(attribute) === name);
}

/** 表达式的静态字符串值:字面量与无插值模板串,其余 undefined。 */
function expressionText(expression) {
  if (expression.type === "Literal") return String(expression.value);
  if (expression.type !== "TemplateLiteral" || expression.expressions.length > 0) return undefined;
  return expression.quasis[0]?.value.cooked ?? undefined;
}

/** 属性的静态字符串值(`"x"`、`{"x"}`、无插值模板串);裸属性返回 "true";动态返回 undefined。 */
function staticValue(attribute) {
  const value = attribute?.value;
  if (value === undefined) return undefined;
  if (value === null) return "true";
  if (value.type === "Literal") return String(value.value);
  return value.type === "JSXExpressionContainer" ? expressionText(value.expression) : undefined;
}

function hasSpread(node) {
  return node.attributes.some((attribute) => attribute.type === "JSXSpreadAttribute");
}

/**
 * 锚点状态:ok = 有可用的锚点;domTestId = 属性直落 DOM 的组件上只写了 `testId`;
 * nativeTestId = 只认 `testId` 的 EasyUI 组件上写了原生 `data-test-id`;none = 没有。
 */
function anchorState(node, domOnly, testIdOnly) {
  const names = node.attributes.map(attributeName);
  if (names.includes("data-test-id")) return testIdOnly ? "nativeTestId" : "ok";
  if (!names.includes("testId")) return "none";
  return domOnly ? "domTestId" : "ok";
}

/** 原生元素是否可交互。 */
function isInteractiveNative(node, name) {
  if (ALWAYS_INTERACTIVE.has(name)) return true;
  if (name === "a") return findAttribute(node, "href") !== undefined;
  if (name === "input") return staticValue(findAttribute(node, "type")) !== "hidden";
  return false;
}

function isInteractive(node, components, nextLinks) {
  const role = staticValue(findAttribute(node, "role"));
  if (role !== undefined && INTERACTIVE_ROLES.has(role)) return true;
  const name = elementName(node.name);
  if (!name) return false;
  if (isNative(node.name)) return isInteractiveNative(node, name);
  return components.has(name) || (node.name.type === "JSXIdentifier" && nextLinks.has(name));
}

function importedName(specifier) {
  if (specifier.type === "ImportDefaultSpecifier") return "default";
  return specifier.type === "ImportSpecifier" ? (specifier.imported.name ?? specifier.imported.value) : undefined;
}

/** 本文件里的导入分类:`next/link` 的默认导入、库自己的组件绑定。 */
function importBindings(declaration, bindings) {
  const source = String(declaration.source.value);
  for (const specifier of declaration.specifiers) {
    if (importedName(specifier) === "default" && DOM_LINK_MODULES.has(source)) bindings.nextLinks.add(specifier.local.name);
    else if (LIBRARY_MODULE.test(source)) bindings.library.add(specifier.local.name);
  }
}

/** 这个元素的属性会不会原样落到 DOM(testId 渲染不出锚点)。 */
function isDomOnly(node, domComponents, bindings) {
  if (isNative(node.name)) return true;
  const name = elementName(node.name);
  if (name === undefined) return false;
  if (node.name.type === "JSXIdentifier") {
    if (bindings.nextLinks.has(name)) return true;
    if (bindings.library.has(name)) return false;
  }
  return domComponents.has(name);
}

function isDefaultAllowed(context) {
  const file = relativeFilename(context);
  return DEFAULT_ALLOW_PATTERNS.some((pattern) => pattern.test(file));
}

/** 标签名最左边的标识符(`Ui.Button` 取 `Ui`);命名空间名没有。 */
function rootIdentifier(nameNode) {
  let current = nameNode;
  while (current.type === "JSXMemberExpression") current = current.object;
  return current.type === "JSXIdentifier" ? current.name : undefined;
}

/** 这个标签是不是库自己的组件:绑定来自 `@easy-enterprise/ui*` 的导入(具名、改名或命名空间)。同名的 antd / 宿主自己的组件不算。 */
function isLibraryBound(nameNode, library) {
  const root = rootIdentifier(nameNode);
  return root !== undefined && library.has(root);
}

/** 锚点状态 -> 消息 id。原生元素上写 testId 同样没用,但那是「缺 data-test-id」的老问题;DOM 直落的组件才指向 RouterLink。 */
function messageFor(state, native) {
  if (state === "domTestId") return native ? "missing" : "domTestId";
  return state === "nativeTestId" ? "nativeTestId" : "missing";
}

/** 这个开标签有没有锚点问题:返回消息 id,没问题返回 undefined。 */
function anchorProblem(node, { components, domComponents, bindings }) {
  if (hasSpread(node) || staticValue(findAttribute(node, "aria-hidden")) === "true") return undefined;
  if (!isInteractive(node, components, bindings.nextLinks)) return undefined;
  const native = isNative(node.name);
  const domOnly = isDomOnly(node, domComponents, bindings);
  const testIdOnly = !native && !domOnly && components.has(elementName(node.name) ?? "") && isLibraryBound(node.name, bindings.library);
  const state = anchorState(node, domOnly, testIdOnly);
  return state === "ok" ? undefined : messageFor(state, native);
}

export const requireDataTestId = {
  meta: {
    type: "problem",
    docs: { description: "可交互元素(button / a[href] / 表单控件 / role=button 等 / EasyUI 按钮)必须带 data-test-id 或 testId。" },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          components: {
            type: "array",
            items: { type: "string" },
            uniqueItems: true,
            description: "要盯的组件名,整体替换默认 Button / GuardedButton / GuardedLink / Link / IconButton。",
          },
          domComponents: {
            type: "array",
            items: { type: "string" },
            uniqueItems: true,
            description: "属性直落 DOM、只认 data-test-id 的组件名,整体替换默认 Link。",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      missing: "可交互元素缺少 data-test-id(EasyUI 组件传 testId;原生元素与宿主 Link 写 data-test-id)。",
      domTestId:
        "`<{{name}}>` 把属性原样落到 DOM,`testId` 不会变成 data-test-id(next/link 与宿主 Link 同理):改写 `data-test-id`;站内链接建议改用库的 `RouterLink`(`@easy-enterprise/ui/router`),`testId` 自动落到 data-test-id。",
      nativeTestId: "`<{{name}}>` 是 EasyUI 组件,测试锚点只认 `testId`(链接模式不透传原生 data-test-id):把 `data-test-id=` 改成 `testId=`(`easyui-codemod test-id-props` 可批量改)。",
    },
  },
  create(context) {
    const options = context.options[0];
    if (isDefaultAllowed(context) || isAllowedFile(context, options)) return {};
    const components = new Set(options?.components ?? DEFAULT_COMPONENTS);
    const domComponents = new Set(options?.domComponents ?? DEFAULT_DOM_COMPONENTS);
    const rules = { components, domComponents, bindings: { nextLinks: new Set(), library: new Set() } };
    return {
      ImportDeclaration(node) {
        importBindings(node, rules.bindings);
      },
      JSXOpeningElement(node) {
        const messageId = anchorProblem(node, rules);
        if (messageId) context.report({ node, messageId, data: { name: elementName(node.name) ?? "" } });
      },
    };
  },
};
