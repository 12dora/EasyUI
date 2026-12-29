// easy-ui/no-badge-in-numeric-column:数值列的 render 里放了 Badge。
//
// 数值列(金额 / 数量 / 计数)右对齐、等宽,让人纵向扫读、比大小;塞进 `<Badge>` 后数字被色块包住,
// 对不齐也比不出大小,还把"状态"和"数量"两件事混在一列。状态请放独立的状态列(StatusBadge)。
// 数值列(含 `align: "right"` 的列)永远不放徽标;日期这类非数值单元格确需标记时,徽标放在值的左侧(规则不管)。
//
// 判定分三步,都是同一个对象字面量上的静态信息:
//   1. 像列:有 `title` / `dataIndex` / `key` 之一,且有 `render`;
//   2. 是数值列:`align: "right"`,或作为 `moneyColumn(…)` / `quantityColumn(…)` / `numericColumn(…)` / `metricColumn(…)` 的第一个实参,
//      或 `dataIndex` / `key` 的字符串命中 `numericKeys`(数组形式的 dataIndex 取最后一段);
//   3. `render` 函数体里出现名为 `Badge` / `StatusBadge` / `components` 选项里的 JSX 元素(含 `Ui.Badge`)。
// `render: renderCell` 这种引用别处函数的写法追不到,放行。
//
// 选项:
//   allow       —— 整文件放行的 glob,默认无;
//   components  —— 在 Badge / StatusBadge 之外追加要盯的组件名;
//   numericKeys —— 判定数值列键名的正则**源码**(大小写不敏感),整体替换默认
//                  `(amount|qty|quantity|(?<!ac)count|price|balance|total|hours|score|weight)$`。
// 单点例外写 `// eslint-disable-next-line easy-ui/no-badge-in-numeric-column -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

export const DEFAULT_COMPONENTS = ["Badge", "StatusBadge"];
// `(?<!ac)count`:排除 account / bankAccount / userAccount(账户不是计数),overdueCount / headcount 仍命中。
export const DEFAULT_NUMERIC_KEYS = "(amount|qty|quantity|(?<!ac)count|price|balance|total|hours|score|weight)$";
/** 作为列预设:第一个实参就是列定义。 */
export const NUMERIC_COLUMN_FACTORIES = new Set(["moneyColumn", "quantityColumn", "numericColumn", "metricColumn"]);

const COLUMN_IDENTITY_KEYS = new Set(["title", "dataIndex", "key"]);
const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression"]);

/** 属性名;计算键与展开返回 undefined。 */
function propertyName(property) {
  if (property.type !== "Property" || property.computed) return undefined;
  if (property.key.type === "Identifier") return property.key.name;
  return property.key.type === "Literal" ? String(property.key.value) : undefined;
}

function findProperty(object, name) {
  return object.properties.find((property) => propertyName(property) === name);
}

/** `"right" as const` / `satisfies` / `!` 这类只影响类型的包裹。 */
const TYPE_WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression"]);

/** 无插值的字符串字面量 / 模板串取值(穿透类型包裹),其余 undefined。 */
function staticString(node) {
  if (!node) return undefined;
  if (TYPE_WRAPPERS.has(node.type)) return staticString(node.expression);
  if (node.type === "Literal") return typeof node.value === "string" ? node.value : undefined;
  return node.type === "TemplateLiteral" ? templateText(node) : undefined;
}

function templateText(node) {
  if (node.expressions.length > 0) return undefined;
  return node.quasis[0]?.value.cooked ?? undefined;
}

/** `dataIndex: "a"` 或 `dataIndex: ["a", "b"]`(取最后一段)的键名。 */
function keyText(node) {
  if (node?.type !== "ArrayExpression") return staticString(node);
  return staticString(node.elements.at(-1) ?? undefined);
}

/** 被调函数名:`moneyColumn(…)` 与 `cols.moneyColumn(…)` 都算。 */
function calleeName(callee) {
  if (callee.type === "Identifier") return callee.name;
  return callee.type === "MemberExpression" && !callee.computed ? callee.property.name : undefined;
}

function isFactoryArgument(object) {
  const parent = object.parent;
  return parent?.type === "CallExpression" && parent.arguments[0] === object && NUMERIC_COLUMN_FACTORIES.has(calleeName(parent.callee));
}

function isRightAligned(object) {
  return staticString(findProperty(object, "align")?.value) === "right";
}

function hasNumericKey(object, pattern) {
  return ["dataIndex", "key"].some((name) => {
    const text = keyText(findProperty(object, name)?.value);
    return text !== undefined && pattern.test(text);
  });
}

function isNumericColumn(object, pattern) {
  return isRightAligned(object) || isFactoryArgument(object) || hasNumericKey(object, pattern);
}

/** 对象字面量的 `render`:函数值(含方法简写),否则 undefined。 */
function renderFunction(object) {
  if (!object.properties.some((property) => COLUMN_IDENTITY_KEYS.has(propertyName(property)))) return undefined;
  const value = findProperty(object, "render")?.value;
  return value && FUNCTIONS.has(value.type) ? value : undefined;
}

/** JSX 元素名;`Ns.Badge` 取最后一段。 */
function elementName(nameNode) {
  if (nameNode.type === "JSXIdentifier") return nameNode.name;
  return nameNode.type === "JSXMemberExpression" ? nameNode.property.name : undefined;
}

function compileNumericKeys(source) {
  try {
    return new RegExp(source, "i");
  } catch (error) {
    throw new Error(`easy-ui/no-badge-in-numeric-column: numericKeys 不是合法正则:${source}(${error.message})`);
  }
}

export const noBadgeInNumericColumn = {
  meta: {
    type: "problem",
    docs: { description: "数值列(右对齐 / 金额 / 数量)的 render 里不放 Badge,状态放独立的状态列。" },
    schema: [
      {
        type: "object",
        properties: {
          ...ALLOW_PROPERTY,
          components: {
            type: "array",
            items: { type: "string" },
            uniqueItems: true,
            description: "除 Badge / StatusBadge 外要盯的组件名。",
          },
          numericKeys: {
            type: "string",
            description: "判定数值列的 dataIndex / key 正则源码(大小写不敏感),替换默认名单。",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      badgeInNumeric: "数值列只放数字;状态请放独立的状态列(StatusBadge)。<{{name}}> 不要出现在数值列的 render 里。",
    },
  },
  create(context) {
    const options = context.options[0];
    if (isAllowedFile(context, options)) return {};
    const watched = new Set([...DEFAULT_COMPONENTS, ...(options?.components ?? [])]);
    const pattern = compileNumericKeys(options?.numericKeys ?? DEFAULT_NUMERIC_KEYS);
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    /** 已判定为数值列的 render 函数节点;对象先于其后代被访问,JSX 到达时集合已就绪。 */
    const numericRenders = new Set();
    return {
      ObjectExpression(node) {
        const render = renderFunction(node);
        if (render && isNumericColumn(node, pattern)) numericRenders.add(render);
      },
      JSXOpeningElement(node) {
        const name = elementName(node.name);
        if (!name || !watched.has(name) || numericRenders.size === 0) return;
        if (sourceCode.getAncestors(node).some((ancestor) => numericRenders.has(ancestor))) {
          context.report({ node, messageId: "badgeInNumeric", data: { name } });
        }
      },
    };
  },
};
