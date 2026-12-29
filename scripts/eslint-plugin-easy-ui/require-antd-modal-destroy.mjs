// easy-ui/require-antd-modal-destroy:antd Modal / Drawer 须写 destroyOnHidden(与库模态层同为 z 1000,不卸载 portal 则重开时压在侧滑下)。
// 只认 `antd` 具名引入;`{false}` 也报;有展开属性放行;测试 / 故事文件放行。选项 allow:整文件 glob。
import { ALLOW_PROPERTY, globToRegExp, isAllowedFile, relativeFilename } from "./allow-globs.mjs";

const DEFAULT_ALLOW_PATTERNS = ["**/*.test.*", "**/*.spec.*", "**/*.stories.*"].map(globToRegExp);

const TARGETS = new Set(["Modal", "Drawer"]);

function antdLocals(node, locals) {
  if (node.source.value !== "antd") return;
  for (const spec of node.specifiers) {
    if (spec.type === "ImportSpecifier" && TARGETS.has(spec.imported.name)) locals.set(spec.local.name, spec.imported.name);
  }
}

function isFalseValue(attr) {
  const expr = attr.value?.type === "JSXExpressionContainer" ? attr.value.expression : null;
  return expr?.type === "Literal" && expr.value === false;
}

function satisfied(attributes) {
  if (attributes.some((attr) => attr.type === "JSXSpreadAttribute")) return true;
  const attr = attributes.find((item) => item.type === "JSXAttribute" && item.name.name === "destroyOnHidden");
  return attr !== undefined && !isFalseValue(attr);
}

export const requireAntdModalDestroy = {
  meta: {
    type: "problem",
    docs: { description: "antd Modal / Drawer 必须写 destroyOnHidden。" },
    schema: [{ type: "object", properties: { ...ALLOW_PROPERTY }, additionalProperties: false }],
    messages: {
      missing: "antd {{name}} 缺少 destroyOnHidden:重开时会压在 SlideOver / Dialog 下面。",
    },
  },
  create(context) {
    const file = relativeFilename(context);
    if (isAllowedFile(context, context.options[0]) || DEFAULT_ALLOW_PATTERNS.some((pattern) => pattern.test(file))) return {};
    const locals = new Map();
    return {
      ImportDeclaration(node) {
        antdLocals(node, locals);
      },
      JSXOpeningElement(node) {
        if (node.name.type !== "JSXIdentifier") return;
        const name = locals.get(node.name.name);
        if (!name || satisfied(node.attributes)) return;
        context.report({ node, messageId: "missing", data: { name } });
      },
    };
  },
};
