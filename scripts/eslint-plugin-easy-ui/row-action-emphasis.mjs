// easy-ui/row-action-emphasis:行动作(列表行 / 表格行)的按钮强调由位置决定 —— 一律文字链接,宿主不选填充 / 描边。
//
// 页面 / 浮层的提交 = 主按钮(一区一个);卡片标题带 = 描边(命令)/ 链接(跳转);**列表与表格的每个行动作 = 文字链接**(删除 `ghost-danger`)。
// 表格只有 `actions={{ title, items: (row) => [...] }}` / `actionsColumn(col, { items })`(类型上没有宿主 render)、列表用 `ListRow actions`
// (`RowAction[]`,没有 variant),库画 xs 链接与「⋯」。
//
// 手写的操作列本身由 `easy-ui/no-hand-built-actions-column` 报(.ts 列文件同样要管)。
// 报:`<Button>` 的变体不是 `link` / `ghost-danger` —— 静态取值(含三元 / 逻辑式各分支);没写 `variant` 按缺省算(`iconOnly` 为 ghost,其余 outline)——
// 且落在下列位置之一:
//   1. 列对象(有 `title` / `dataIndex` / `key` 且 `render` 是函数)的 `render` 里 —— 含 `DataTable` / `ClientTable` 的 `actions={{ title, render }}`;
//   2. `actionsColumn(…)` 实参对象的 `render` 里;
//   3. `<ListRow>` 的 `actions` / `below` 属性值里。
// 不报:中间隔着浮层 / 表单底栏(`Dialog` / `SlideOver` / `Drawer` / `Modal` / `Popover` / `FormFooter` / `SaveBar` 等,行里点开的对话框照常有主按钮);
// 动态取值(`variant={v}`)追不到,放行;别处(对话框底栏、页头、工具条)的按钮不管。
// 选项 components:另外按 Button 处理的组件名;allow:整文件 glob。
// 单点例外写 `// eslint-disable-next-line easy-ui/row-action-emphasis -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

export const DEFAULT_COMPONENTS = ["Button", "GuardedButton"];
/** 行动作允许的变体:文字链接与破坏性文字按钮。 */
export const ALLOWED_VARIANTS = new Set(["link", "ghost-danger"]);
/** 隔开行动作位置的容器(行里点开的浮层 / 表单底栏):里面的按钮按所在浮层的规则走。 */
const BOUNDARY_ELEMENT = /(?:Dialog|SlideOver|Drawer|Modal|Popover|Popconfirm|FormFooter|SaveBar|DialogFormActions)$/;

const COLUMN_IDENTITY_KEYS = new Set(["title", "dataIndex", "key"]);
const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression"]);
const TYPE_WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression"]);
const ROW_SLOTS = new Set(["actions", "below"]);

function propertyName(property) {
  if (property.type !== "Property" || property.computed) return undefined;
  if (property.key.type === "Identifier") return property.key.name;
  return property.key.type === "Literal" ? String(property.key.value) : undefined;
}

function findProperty(object, name) {
  return object.properties.find((property) => propertyName(property) === name);
}

function calleeName(callee) {
  if (callee.type === "Identifier") return callee.name;
  return callee.type === "MemberExpression" && !callee.computed ? callee.property.name : undefined;
}

function isActionsColumnArgument(object) {
  const parent = object.parent;
  return parent?.type === "CallExpression" && parent.arguments.includes(object) && calleeName(parent.callee) === "actionsColumn";
}

/** 列对象 / `actionsColumn` 实参的 `render` 函数节点,否则 undefined。 */
function columnRender(object) {
  const value = findProperty(object, "render")?.value;
  if (!value || !FUNCTIONS.has(value.type)) return undefined;
  const columnLike = object.properties.some((property) => COLUMN_IDENTITY_KEYS.has(propertyName(property)));
  return columnLike || isActionsColumnArgument(object) ? value : undefined;
}

function elementName(nameNode) {
  if (nameNode.type === "JSXIdentifier") return nameNode.name;
  return nameNode.type === "JSXMemberExpression" ? nameNode.property.name : undefined;
}

/** 单个节点的静态字符串(字面量 / 无插值模板串),否则 undefined。 */
function literalString(node) {
  if (node.type === "Literal") return typeof node.value === "string" ? node.value : undefined;
  if (node.type === "TemplateLiteral" && node.expressions.length === 0) return node.quasis[0]?.value.cooked ?? "";
  return undefined;
}

/** 需要往下看的分支:类型包裹 / 表达式容器的内层,三元的两支,逻辑式的两侧;其余没有分支。 */
function branchesOf(node) {
  if (TYPE_WRAPPERS.has(node.type) || node.type === "JSXExpressionContainer") return [node.expression];
  if (node.type === "ConditionalExpression") return [node.consequent, node.alternate];
  if (node.type === "LogicalExpression") return [node.left, node.right];
  return [];
}

/** `variant` 的全部静态字符串取值(三元 / 逻辑式各分支、穿透类型包裹);追不到的分支不计。 */
function staticVariants(node, out = []) {
  if (!node) return out;
  const text = literalString(node);
  if (text !== undefined) out.push(text);
  for (const branch of branchesOf(node)) staticVariants(branch, out);
  return out;
}

function namedAttribute(opening, name) {
  return opening.attributes.find((attribute) => attribute.type === "JSXAttribute" && attribute.name.type === "JSXIdentifier" && attribute.name.name === name);
}

/** 第一个不允许的变体:没写 `variant` 时按 Button 缺省(`iconOnly` → ghost,其余 outline);动态取值追不到时 undefined。 */
function badVariant(opening) {
  const attribute = namedAttribute(opening, "variant");
  if (!attribute) return namedAttribute(opening, "iconOnly") ? "ghost" : "outline";
  return staticVariants(attribute.value).find((variant) => !ALLOWED_VARIANTS.has(variant));
}

/** 自内向外找:先碰到浮层 / 表单底栏就不算,先碰到行动作位置才算。 */
function inRowScope(ancestors, scopes) {
  for (let index = ancestors.length - 1; index >= 0; index -= 1) {
    const ancestor = ancestors[index];
    if (isBoundary(ancestor)) return false;
    if (scopes.has(ancestor)) return true;
  }
  return false;
}

/** 是不是隔开行动作位置的 JSX 元素(浮层 / 表单底栏)。 */
function isBoundary(node) {
  if (node.type !== "JSXElement") return false;
  const name = elementName(node.openingElement.name);
  return Boolean(name && BOUNDARY_ELEMENT.test(name));
}

export const rowActionEmphasis = {
  meta: {
    type: "problem",
    docs: { description: "列表 / 表格行动作的按钮一律文字链接(link / ghost-danger);强调由位置决定,行里不放填充 / 描边按钮。" },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          components: {
            type: "array",
            items: { type: "string" },
            uniqueItems: true,
            description: "除 Button / GuardedButton 外按按钮处理的组件名。",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      rowEmphasis:
        "行动作一律文字链接:这里的 <{{name}} variant=\"{{variant}}\"> 改成 link(删除用 ghost-danger)。表格用 actions.items / actionsColumn(col, { items }),列表用 ListRow actions。",
    },
  },
  create(context) {
    const options = context.options[0];
    if (isAllowedFile(context, options)) return {};
    const buttons = new Set([...DEFAULT_COMPONENTS, ...(options?.components ?? [])]);
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    /** 行动作位置的根节点(列 render 函数 / ListRow 的 actions·below 属性值);祖先先于后代被访问,JSX 到达时集合已就绪。 */
    const scopes = new Set();
    return {
      ObjectExpression(node) {
        const render = columnRender(node);
        if (render) scopes.add(render);
      },
      JSXAttribute(node) {
        if (node.name.type !== "JSXIdentifier" || !ROW_SLOTS.has(node.name.name) || !node.value) return;
        const owner = node.parent?.type === "JSXOpeningElement" ? elementName(node.parent.name) : undefined;
        if (owner === "ListRow") scopes.add(node.value);
      },
      JSXOpeningElement(node) {
        if (scopes.size === 0) return;
        const name = elementName(node.name);
        if (!name || !buttons.has(name)) return;
        const bad = badVariant(node);
        if (bad === undefined || !inRowScope(sourceCode.getAncestors(node), scopes)) return;
        context.report({ node: namedAttribute(node, "variant") ?? node, messageId: "rowEmphasis", data: { name, variant: bad } });
      },
    };
  },
};
