// 转换 `field-0.34`(0.34.0):Field / FormField / FormFieldGroup 删除 `controlHeight`、`labelBand` 两个 prop。
//   <Field controlHeight="inline" label="启用">  → <Field label="启用">
//   <FormField labelBand="auto" name="x">         → <FormField name="x">
// 为什么可以直接删:0.34 起控件槽的最小高 = 控件尺寸、内容垂直居中(开关 / 勾选与输入框同一条中线),栅格里每个字段
// 都留一行标签带、长标签单行截断,这两个开关背后的两套版式都没有了。只改标签确认来自 @easy-enterprise/ui 的组件。
// 不能机械改的标「待办」:
//   - 宿主自己的组件上的 `controlHeight` / `labelBand`(多半转发给 Field,改它的 props 类型并删掉转发);
//   - 已删除的类型 `FieldLabelBand`;
//   - 标签里写了单位的(`（毫秒）` `(%)`):改成 FieldInputNumber 的 `unit`,标签只留名称(新巡检 field-label-unit 会判失败)。
import { isLibrarySpecifier, lineOf, removeRangeWithLeadingSpace, visit } from "./codemod-ast.mjs";
import { attributeName, libraryExportName } from "./codemod-test-id-props.mjs";

export const FIELD_COMPONENTS = new Set(["Field", "FormField", "FormFieldGroup"]);
export const REMOVED_PROPS = new Set(["controlHeight", "labelBand"]);
export const REMOVED_TYPE = "FieldLabelBand";
const THIRD_PARTY = /^(?:antd|@ant-design\/|rc-|@rc-component\/|react$|react-dom)/;
const UNIT_IN_LABEL = /label=(?:"[^"]*[（(](?:毫秒|秒|分钟|小时|天|%|％|个|篇|页|条|MB|GB|ms|s|min|h)[）)]"|\{"[^"]*[（(](?:毫秒|秒|分钟|小时|天|%|％|个|篇|页|条|MB|GB|ms|s|min|h)[）)]"\})/;

const HOST_TODO = (tag, name) => `<${tag} ${name}> 是宿主组件:若它把 ${name} 转发给 Field,请删掉这个 prop 与转发(0.34 起 Field 已无此 prop)`;
const TYPE_TODO = `${REMOVED_TYPE} 已删除(标签带不再有 fixed / auto 之分),删掉它的引用`;
const UNIT_TODO = (tag) => `<${tag}> 的标签带了单位:单位改写到数字框的 unit(FieldInputNumber unit="ms")或 hint,标签只留名称`;

function tagRoot(ts, tagName) {
  if (ts.isIdentifier(tagName)) return tagName.text;
  return ts.isPropertyAccessExpression(tagName) && ts.isIdentifier(tagName.expression) ? tagName.expression.text : null;
}

function isPackageImport(binding) {
  return binding?.kind === "import" && (isLibrarySpecifier(binding.module) || THIRD_PARTY.test(binding.module));
}

function tagOrigin(ts, bindings, tagName) {
  const exported = libraryExportName(ts, bindings, tagName);
  if (exported !== null) return { kind: "library", exported };
  const root = tagRoot(ts, tagName);
  if (root === null || !/^[A-Z]/.test(root) || isPackageImport(bindings.get(root))) return { kind: "other" };
  return { kind: "host" };
}

function planAttribute(ctx, opening, attribute, name, out) {
  const { ts, sf, text } = ctx;
  const origin = tagOrigin(ts, ctx.bindings, opening.tagName);
  if (origin.kind === "library" && FIELD_COMPONENTS.has(origin.exported)) {
    out.edits.push(removeRangeWithLeadingSpace(text, attribute.getStart(sf), attribute.getEnd()));
  } else if (origin.kind === "host") {
    out.notes.push({ line: lineOf(sf, attribute.getStart(sf)), kind: "manual", message: HOST_TODO(opening.tagName.getText(sf), name) });
  }
}

function planLabelUnit(ctx, opening, attribute, out) {
  const { ts, sf } = ctx;
  const exported = libraryExportName(ts, ctx.bindings, opening.tagName);
  if (exported === null || !FIELD_COMPONENTS.has(exported) || !attribute.initializer) return;
  if (UNIT_IN_LABEL.test(attribute.getText(sf))) {
    out.notes.push({ line: lineOf(sf, attribute.getStart(sf)), kind: "manual", message: UNIT_TODO(opening.tagName.getText(sf)) });
  }
}

function isJsxTag(ts, node) {
  return ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node);
}

function planNode(ctx, node, out) {
  const { ts, sf } = ctx;
  if (isJsxTag(ts, node)) {
    for (const attribute of node.attributes.properties) {
      const name = attributeName(ts, attribute);
      if (name !== null && REMOVED_PROPS.has(name)) planAttribute(ctx, node, attribute, name, out);
      else if (name === "label") planLabelUnit(ctx, node, attribute, out);
    }
  } else if (ts.isIdentifier(node) && node.text === REMOVED_TYPE) {
    out.notes.push({ line: lineOf(sf, node.getStart(sf)), kind: "manual", message: TYPE_TODO });
  }
}

export function planFieldRemovedProps(ctx) {
  const out = { edits: [], notes: [] };
  visit(ctx.ts, ctx.sf, (node) => {
    planNode(ctx, node, out);
  });
  return out;
}

export const fieldRemovedPropsTransform = {
  name: "field-0.34",
  summary: "Field / FormField / FormFieldGroup 删除 controlHeight、labelBand;宿主组件转发、FieldLabelBand、标签里的单位标待办(0.34.0)",
  triggers: ["controlHeight", "labelBand", REMOVED_TYPE, "label="],
  transform(ctx) {
    return planFieldRemovedProps(ctx);
  },
};
