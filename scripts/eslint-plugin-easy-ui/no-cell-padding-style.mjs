// easy-ui/no-cell-padding-style:列的 `onCell` / `onHeaderCell` 返回带水平内边距的内联 `style`。
//
// 内联样式压过 table.css 的表格边距(首 / 末数据列外侧的 `--eui-table-edge`,常规 16、紧凑 12):
// 写 `style: { paddingInline: 2 }` 想收窄格子,首列文字就贴到卡片边框。
// 收窄格子用表格的 `cellPaddingInline`(只改中间格,表格边距保留)。
//
// 判定(同一文件里的静态信息):
//   1. 对象字面量里名为 `onCell` / `onHeaderCell` 的属性,值是函数(或指向同文件里函数的标识符,可带 `as` 断言);
//   2. 函数返回的对象(箭头表达式体 / return,穿透条件式、`as` / `satisfies`;返回同文件 const 对象的标识符同样追)里有 `style`,
//      `style` 是对象字面量(或指向同文件 const 对象字面量的标识符;条件式的每一支都看),含 `padding` / `paddingInline` / `paddingLeft` /
//      `paddingInlineStart` / `paddingRight` / `paddingInlineEnd` 之一;
//   3. 返回值是对同文件里另一个函数的调用(`onCell: (row) => shade(row)`)时,往下追一层。
// 追不到的写法(跨文件的帮手函数、计算键、展开)放行。
//
// 选项:allow —— 整文件放行的 glob,默认无。
// 单点例外写 `// eslint-disable-next-line easy-ui/no-cell-padding-style -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

export const CELL_HOOKS = new Set(["onCell", "onHeaderCell"]);
export const PADDING_KEYS = new Set(["padding", "paddingInline", "paddingLeft", "paddingInlineStart", "paddingRight", "paddingInlineEnd"]);

const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration"]);
const TYPE_WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression", "ParenthesizedExpression"]);
/** 帮手函数往下追的层数:`onCell` 本身是第 0 层。 */
const MAX_HOPS = 1;

function propertyName(property) {
  if (property.type !== "Property" || property.computed) return undefined;
  if (property.key.type === "Identifier") return property.key.name;
  return property.key.type === "Literal" ? String(property.key.value) : undefined;
}

function unwrap(node) {
  let current = node;
  while (current && TYPE_WRAPPERS.has(current.type)) current = current.expression;
  return current;
}

/** 标识符在当前作用域链上的定义节点(VariableDeclarator 的 init / FunctionDeclaration),找不到 undefined。 */
function definitionOf(sourceCode, identifier) {
  for (let scope = sourceCode.getScope(identifier); scope; scope = scope.upper) {
    const variable = scope.set.get(identifier.name);
    if (!variable) continue;
    const def = variable.defs[0];
    if (!def) return undefined;
    if (def.type === "FunctionName") return def.node;
    return def.type === "Variable" && def.node.type === "VariableDeclarator" ? unwrap(def.node.init) : undefined;
  }
  return undefined;
}

/** 函数返回的表达式:表达式体,或函数体里(不进嵌套函数)的 return 实参。 */
/** AST 节点的直接子节点(跳过 `parent` 回指)。 */
function childNodes(node) {
  const children = [];
  for (const key of Object.keys(node)) {
    if (key === "parent") continue;
    const value = node[key];
    if (Array.isArray(value)) children.push(...value);
    else children.push(value);
  }
  return children.filter((child) => child && typeof child.type === "string");
}

function returnedExpressions(fn) {
  if (fn.body.type !== "BlockStatement") return [fn.body];
  const found = [];
  const walk = (node) => {
    if (!node || FUNCTIONS.has(node.type)) return;
    if (node.type !== "ReturnStatement") {
      childNodes(node).forEach(walk);
      return;
    }
    if (node.argument) found.push(node.argument);
  };
  fn.body.body.forEach(walk);
  return found;
}

/** 条件式 / 逻辑式两侧都算返回值。 */
function branches(node) {
  const value = unwrap(node);
  if (!value) return [];
  if (value.type === "ConditionalExpression") return [...branches(value.consequent), ...branches(value.alternate)];
  if (value.type === "LogicalExpression") return [...branches(value.left), ...branches(value.right)];
  return [value];
}

/** 去掉 `as` / `satisfies` / 括号后,标识符换成同文件里的定义(const 的初值 / 函数声明);追不到 undefined。 */
function resolve(sourceCode, node) {
  const target = unwrap(node);
  return target?.type === "Identifier" ? definitionOf(sourceCode, target) : target;
}

function createChecker(context, sourceCode) {
  /** 同一个 style 被 onCell 与 onHeaderCell 共用(帮手函数 / 共享常量)时只报一次。 */
  const reported = new Set();
  const reportObject = (style) => {
    for (const property of style.properties) {
      const name = propertyName(property);
      if (!name || !PADDING_KEYS.has(name) || reported.has(property)) continue;
      reported.add(property);
      context.report({ node: property, messageId: "cellPadding", data: { name } });
    }
  };
  /** style 值:对象字面量 / 同文件 const;条件式、逻辑式的每一支都看(`dense ? { paddingInline: 2 } : undefined`)。 */
  const reportStyle = (styleValue) => {
    for (const branch of branches(styleValue)) {
      const style = resolve(sourceCode, branch);
      if (style?.type === "ObjectExpression") reportObject(style);
    }
  };
  const checkCall = (node, hops) => {
    if (node.callee.type !== "Identifier" || hops >= MAX_HOPS) return;
    const target = definitionOf(sourceCode, node.callee);
    if (target && FUNCTIONS.has(target.type)) checkFunction(target, hops + 1);
  };
  /** 返回值:对象字面量、指向同文件 const 对象的标识符(`() => COMPACT_CELL`)、同文件帮手函数的调用。 */
  const checkReturned = (returned, hops) => {
    const node = resolve(sourceCode, returned);
    if (node?.type === "ObjectExpression") {
      const style = node.properties.find((property) => propertyName(property) === "style");
      if (style) reportStyle(style.value);
      return;
    }
    if (node?.type === "CallExpression") checkCall(node, hops);
  };
  const checkFunction = (fn, hops) => {
    for (const returned of returnedExpressions(fn)) for (const node of branches(returned)) checkReturned(node, hops);
  };
  return (value) => {
    const fn = resolve(sourceCode, value);
    if (fn && FUNCTIONS.has(fn.type)) checkFunction(fn, 0);
  };
}

export const noCellPaddingStyle = {
  meta: {
    type: "problem",
    docs: { description: "列的 onCell / onHeaderCell 不返回水平 padding 内联样式(会压掉表格边距),收窄格子用表格的 cellPaddingInline。" },
    schema: [{ type: "object", properties: { ...ALLOW_PROPERTY }, additionalProperties: false }],
    messages: {
      cellPadding:
        "onCell / onHeaderCell 的 style 里不要写 {{name}}:内联样式压掉表格边距,首列会贴到卡片边。收窄格子用表格的 cellPaddingInline(表格边距保留)。",
    },
  },
  create(context) {
    if (isAllowedFile(context, context.options[0])) return {};
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    const check = createChecker(context, sourceCode);
    return {
      Property(node) {
        const name = propertyName(node);
        if (name && CELL_HOOKS.has(name)) check(node.value);
      },
    };
  },
};
