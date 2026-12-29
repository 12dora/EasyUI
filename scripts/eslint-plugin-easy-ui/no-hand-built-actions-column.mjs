// easy-ui/no-hand-built-actions-column:手写的操作列(列对象字面量带 `render`,`key` / `dataIndex` 像操作列)。
//
// 行动作的强调由位置决定:表格操作列只能由 `actionsColumn(col, { items })` / 表格 `actions.items` 生成(库画 xs 文字链接 + 「⋯」,
// 无动作时的说明用 `note`)。宿主自画的格子里放什么按钮,JSX 规则看不见(按钮常在宿主组件里),所以手写操作列本身就报。
//
// 判定:对象字面量带 `render`(内联函数或引用都算),且 `key` 或 `dataIndex` 的静态字符串是
// `action` / `actions` / `op` / `ops` / `operation` / `operations`(大小写不敏感)。列定义常写在 .ts 文件里,所以本规则在 .ts 上也开。
// 测试文件(`*.test.*`)缺省放行:测试夹具常手搭列。
//
// 选项:allow —— 另外整文件放行的 glob。
// 单点例外写 `// eslint-disable-next-line easy-ui/no-hand-built-actions-column -- <理由>`,理由必填。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

export const ACTIONS_KEY = /^(?:actions?|ops?|operations?)$/i;
const TEST_FILE = /\.test\.[^/\\]+$/;
const TYPE_WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression"]);

function propertyName(property) {
  if (property.type !== "Property" || property.computed) return undefined;
  if (property.key.type === "Identifier") return property.key.name;
  return property.key.type === "Literal" ? String(property.key.value) : undefined;
}

function findProperty(object, name) {
  return object.properties.find((property) => propertyName(property) === name);
}

function staticString(node) {
  if (!node) return undefined;
  if (TYPE_WRAPPERS.has(node.type)) return staticString(node.expression);
  if (node.type === "Literal") return typeof node.value === "string" ? node.value : undefined;
  return node.type === "TemplateLiteral" && node.expressions.length === 0 ? node.quasis[0]?.value.cooked : undefined;
}

/** 手写的操作列:带 `render`,且 `key` / `dataIndex` 像操作列。 */
export function isHandBuiltActionsColumn(object) {
  if (!findProperty(object, "render")) return false;
  return ["key", "dataIndex"].some((name) => {
    const text = staticString(findProperty(object, name)?.value);
    return text !== undefined && ACTIONS_KEY.test(text);
  });
}

function filenameOf(context) {
  return context.filename ?? context.getFilename?.() ?? "";
}

export const noHandBuiltActionsColumn = {
  meta: {
    type: "problem",
    docs: { description: "表格操作列只由 actionsColumn(col, { items }) / actions.items 生成,不手写 render。" },
    schema: [{ type: "object", properties: { ...ALLOW_PROPERTY }, additionalProperties: false }],
    messages: {
      handBuiltActions: "操作列不手写 render:用 actionsColumn(col, { items }) / 表格 actions.items(库画 xs 文字链接 + 「⋯」;无动作时的说明用 note)。",
    },
  },
  create(context) {
    if (TEST_FILE.test(filenameOf(context)) || isAllowedFile(context, context.options[0])) return {};
    return {
      ObjectExpression(node) {
        if (isHandBuiltActionsColumn(node)) context.report({ node, messageId: "handBuiltActions" });
      },
    };
  },
};
