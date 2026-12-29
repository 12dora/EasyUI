// easy-ui/no-direct-antd-form:宿主不直接从 antd 引入 `Form`(含只用 `Form.Item` / `Form.useForm` 的写法)。
// EasyUI 的表单入口 `@easy-enterprise/ui/antd/form-field`(`@easy-enterprise/ui/antd` 同名再导出)给 antd Form 加了库级默认值
// (`<form autoComplete="off">`,不弹浏览器输入历史);直接用 antd 的 Form 就绕过了这些默认值。
// 报:`import { Form } from "antd"`(含别名)、`export { Form } from "antd"`、`export * from "antd"`、`antd/es/form` / `antd/lib/form` 的默认引入与
// `export { default as Form } from "antd/es/form"`、`import * as antd from "antd"` 或默认引入后的 `antd.Form` / `<antd.Form>` / `const { Form } = antd`。
// 只引类型(`type FormInstance` 等)放行。选项 allow:整文件 glob。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";

const ANTD = "antd";
const FORM_SUBPATH = /^antd\/(?:es|lib)\/form(?:\/index(?:\.js)?)?$/;
const ENTRY = "@easy-enterprise/ui/antd/form-field";

const specifierName = (node) => node.name ?? node.value;
const isTypeOnly = (declaration, specifier) => declaration.importKind === "type" || declaration.exportKind === "type" || specifier?.importKind === "type" || specifier?.exportKind === "type";

/** 一条 import 里要报的说明符;顺带记下 antd 的命名空间 / 默认引入本地名(后面查 `X.Form`)。 */
function formSpecifiers(node, antdLocals) {
  const source = String(node.source.value);
  if (source === ANTD) {
    return node.specifiers.filter((spec) => {
      if (spec.type !== "ImportSpecifier") {
        if (!isTypeOnly(node, spec)) antdLocals.add(spec.local.name);
        return false;
      }
      return specifierName(spec.imported) === "Form" && !isTypeOnly(node, spec);
    });
  }
  if (FORM_SUBPATH.test(source)) return node.specifiers.filter((spec) => spec.type === "ImportDefaultSpecifier" && !isTypeOnly(node, spec));
  return [];
}

/** `export { … } from` 里要报的说明符:antd 的 `Form`,或 form 子路径的 `default`。 */
function reexportedForms(node) {
  const source = String(node.source?.value ?? "");
  const target = source === ANTD ? "Form" : FORM_SUBPATH.test(source) ? "default" : null;
  if (!target || isTypeOnly(node)) return [];
  return node.specifiers.filter((spec) => specifierName(spec.local) === target && !isTypeOnly(node, spec));
}

const isFormMember = (object, property, antdLocals) => object.type.endsWith("Identifier") && antdLocals.has(object.name) && specifierName(property) === "Form";

export const noDirectAntdForm = {
  meta: {
    type: "problem",
    docs: { description: `宿主不直接从 antd 引入 Form,改用 ${ENTRY}。` },
    schema: [{ type: "object", properties: ALLOW_PROPERTY, additionalProperties: false }],
    messages: {
      directForm: `不要从 \`{{source}}\` 直接引入 Form:改从 \`${ENTRY}\`(或 \`@easy-enterprise/ui/antd\`)引入 \`Form\`,\`Form.Item\` / \`Form.useForm\` 等用法不变,表单默认不弹浏览器输入历史。`,
    },
  },
  create(context) {
    if (isAllowedFile(context, context.options[0])) return {};
    const antdLocals = new Set();
    const report = (node, source = ANTD) => context.report({ node, messageId: "directForm", data: { source } });
    return {
      ImportDeclaration(node) {
        for (const spec of formSpecifiers(node, antdLocals)) report(spec, String(node.source.value));
      },
      ExportNamedDeclaration(node) {
        for (const spec of reexportedForms(node)) report(spec, String(node.source.value));
      },
      ExportAllDeclaration(node) {
        if (node.source.value === ANTD && !node.exported && !isTypeOnly(node)) report(node);
      },
      VariableDeclarator(node) {
        if (node.id.type !== "ObjectPattern" || node.init?.type !== "Identifier" || !antdLocals.has(node.init.name)) return;
        for (const prop of node.id.properties) if (prop.type === "Property" && !prop.computed && specifierName(prop.key) === "Form") report(prop);
      },
      MemberExpression(node) {
        if (!node.computed && isFormMember(node.object, node.property, antdLocals)) report(node);
      },
      JSXMemberExpression(node) {
        if (isFormMember(node.object, node.property, antdLocals)) report(node);
      },
    };
  },
};
