// easy-ui/field-help-text:字段解释写成了控件下方的一行字,应收进 Field `description` 或 `help`;
// 勾选项(Checkbox)的解释同样用 Checkbox 自己的 `help`(同一浮层与读屏接线),不另配 InfoTooltip。
//
// 控件下方多一行解释 = 这一格比邻居高一截,整行表单高低不齐;解释本身也只在第一次填写时有用,
// 常驻占位不值。库的口径:`hint` 只放格式 / 单位短提示;`description` 放可换行的解释性短句;
// `help` 放更长的说明(? + 浮层)。
//
// 三类写法:
//   (a) hintTooLong —— `<Field hint="…">` / `<FormField hint="…">` 的静态文本超过上限:
//       汉字 / 全角按 2、其余按 1 计宽,默认上限 24(≈ 12 个汉字 / 24 个拉丁字符)。`hint={t("…")}` 量不到,放行;
//       解释性句子(≤ 40 个汉字)改用 `description`,更长的说明改用 `help`;
//   (a2) descriptionTooLong —— `<Field description="…">` / `<FormField description="…">` 静态文本超过上限,默认 80(≈ 40 个汉字),可换行;
//        更长的说明改用 `help`。动态值量不到,放行;
//   (b) textAfterControl —— 表单里(祖先有 form / Form / FormGrid / FormLayout / FormSection / Field / Form.Item),
//       紧跟在控件或 Field 后面的兄弟元素是 p / span / div / small,带小字类(text-[10–12px] / text-xs / text-caption /
//       text-ink-soft / text-ink-faint),且内容只有纯文字(文字、字符串、无插值模板串、`t(…)` / `formatMessage(…)` 调用)。
//       纯静态文字短于 6 个计宽单位(如「kg」「元」「%」这类单位尾缀)放行;父元素是横排 flex(控件 + 尾缀同一行)放行;
//       手写的错误文字放行(`role="alert"`、带 `aria-live`、或带 signal / danger 颜色类):那是校验反馈,不是解释。
//
// 选项:
//   allow           —— 整文件放行的 glob,默认无;
//   hintMax         —— (a) 的计宽上限,默认 24;
//   descriptionMax  —— (a2) 的计宽上限,默认 80;
//   controls        —— 在默认控件名单之外追加的控件名。
// 库的 FormField(含 `import { FormField as X } from "@easy-enterprise/ui/antd"`)与 Field 走同一套识别,见 field-detection.mjs。
// 宿主自封装的字段组件(根元素是 Field 的组件、或声明前有 `/** @easyui-field */`)自动按 Field 处理,不用登记。
// 单点例外写 `// eslint-disable-next-line easy-ui/field-help-text -- <理由>`,理由必填(例:说明含链接、必须常驻可见)。
import { ALLOW_PROPERTY, isAllowedFile } from "./allow-globs.mjs";
import { baseUtility, collectClassText, isClassAttribute, splitClassTokens } from "./class-tokens.mjs";
import { createFieldDetector } from "./field-detection.mjs";

export const DEFAULT_HINT_MAX = 24;
/** `description` 解释性短句的计宽上限,默认 80(≈ 40 个汉字)。 */
export const DEFAULT_DESCRIPTION_MAX = 80;
/** 纯静态文字短于这个计宽时视为单位尾缀,(b) 放行。 */
export const MIN_TEXT_WIDTH = 6;
/** 视为 Field 的基础名(含库的 FormField);宿主包装组件由 field-detection 自动识别。 */
export const FIELD_BASE_NAMES = ["Field", "FormField"];
export const DEFAULT_CONTROLS = [
  "Input",
  "Textarea",
  "TextArea",
  "Select",
  "Checkbox",
  "Switch",
  "EntityPicker",
  "AttachmentField",
  "SearchInput",
  "PeriodPicker",
  "DatePicker",
  "RangePicker",
  "InputNumber",
  "Radio",
  "Cascader",
  "TreeSelect",
  "AutoComplete",
  "input",
  "select",
  "textarea",
];
/** (b) 的「表单里」:元素有这些祖先之一。 */
export const FORM_CONTAINERS = new Set(["form", "Form", "FormGrid", "FormLayout", "FormSection", "Field", "FormField", "Form.Item"]);
const TEXT_TAGS = new Set(["p", "span", "div", "small"]);
const SMALL_TEXT_CLASS = /^text-(?:\[1[0-2]px\]|xs|caption|ink-soft|ink-faint)$/;
const TEXT_CALLS = new Set(["t", "formatMessage"]);
const WIDE_CHAR = /[ᄀ-ᅟ⺀-〿぀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/u;

/** 计宽:汉字 / 全角 2,其余 1;空白折叠、首尾去掉。 */
export function textWidth(text) {
  let width = 0;
  for (const char of text.replace(/\s+/g, " ").trim()) width += WIDE_CHAR.test(char) ? 2 : 1;
  return width;
}

/** JSX 元素名全称:`Form.Item`、`Ui.Field`;命名空间名 `a:b` 不管。 */
function fullName(nameNode) {
  if (nameNode.type === "JSXIdentifier") return nameNode.name;
  if (nameNode.type !== "JSXMemberExpression") return undefined;
  const object = fullName(nameNode.object);
  return object ? `${object}.${nameNode.property.name}` : undefined;
}

/** 名字(或 `Ns.X` 的首段 / 末段)是否在名单里。 */
function nameIn(name, names) {
  if (!name) return false;
  const parts = name.split(".");
  return names.has(name) || names.has(parts[0]) || names.has(parts.at(-1));
}

/** 静态文字:字符串、无插值模板串、表达式容器、JSX 里的文字(递归);量不到返回 undefined。 */
function staticText(node) {
  const read = node ? TEXT_READERS[node.type] : undefined;
  return read ? read(node) : undefined;
}

const TEXT_READERS = {
  Literal: (node) => (typeof node.value === "string" ? node.value : undefined),
  TemplateLiteral: (node) => (node.expressions.length === 0 ? (node.quasis[0]?.value.cooked ?? "") : undefined),
  JSXExpressionContainer: (node) => staticText(node.expression),
  JSXText: (node) => node.value,
  JSXElement: (node) => jsxText(node.children),
  JSXFragment: (node) => jsxText(node.children),
};

function jsxText(children) {
  const pieces = children.map(staticText).filter((piece) => piece !== undefined);
  return pieces.length > 0 ? pieces.join("") : undefined;
}

function isBlank(child) {
  if (child.type === "JSXText") return child.value.trim() === "";
  return child.type === "JSXExpressionContainer" && child.expression.type === "JSXEmptyExpression";
}

/** 紧挨着的前一个有意义的兄弟(跳过空白文字与注释)。 */
function previousSibling(node) {
  const siblings = node.parent?.children;
  if (!Array.isArray(siblings)) return undefined;
  for (let index = siblings.indexOf(node) - 1; index >= 0; index -= 1) {
    if (!isBlank(siblings[index])) return siblings[index];
  }
  return undefined;
}

function calleeName(callee) {
  if (callee.type === "Identifier") return callee.name;
  return callee.type === "MemberExpression" && !callee.computed ? callee.property.name : undefined;
}

/** 子节点是否「纯文字」;返回 { ok, width, dynamic }。 */
function textChild(child) {
  if (isBlank(child)) return { ok: true, width: 0, dynamic: false };
  const text = staticText(child);
  if (text !== undefined && child.type !== "JSXElement" && child.type !== "JSXFragment") return { ok: true, width: textWidth(text), dynamic: false };
  const expression = child.type === "JSXExpressionContainer" ? child.expression : undefined;
  const isTextCall = expression?.type === "CallExpression" && TEXT_CALLS.has(calleeName(expression.callee));
  return { ok: isTextCall, width: 0, dynamic: isTextCall };
}

/** 元素内容只有文字,且不是单位尾缀那种短字。 */
function isPlainExplanation(element) {
  const parts = element.children.map(textChild);
  if (parts.length === 0 || !parts.every((part) => part.ok)) return false;
  const width = parts.reduce((sum, part) => sum + part.width, 0);
  return parts.some((part) => part.dynamic) || width >= MIN_TEXT_WIDTH;
}

/** 元素 className 里的工具类本体(去掉变体前缀);没有 className 为空数组。 */
function classUtilities(opening) {
  const attribute = opening.attributes.find((item) => item.type === "JSXAttribute" && isClassAttribute(item) && item.name.name === "className");
  if (!attribute?.value) return [];
  return splitClassTokens(collectClassText(attribute.value)).map(baseUtility);
}

const ERROR_COLOR_CLASS = /(?:^|-)(?:signal|danger)(?:-|\/|$)/;

function hasAttribute(opening, name) {
  return opening.attributes.some((item) => item.type === "JSXAttribute" && item.name.name === name);
}

/** 手写的错误 / 校验反馈:role="alert"、aria-live,或 signal / danger 颜色类。 */
function isErrorText(opening) {
  const role = opening.attributes.find((item) => item.type === "JSXAttribute" && item.name.name === "role");
  if (staticText(role?.value) === "alert" || hasAttribute(opening, "aria-live")) return true;
  return classUtilities(opening).some((utility) => ERROR_COLOR_CLASS.test(utility));
}

function hasSmallTextClass(opening) {
  return classUtilities(opening).some((utility) => SMALL_TEXT_CLASS.test(utility));
}

/** 父元素是横排 flex(控件 + 尾缀同一行):那是行内尾缀,不是控件下方多出的一行。 */
function inRow(element) {
  const parent = element.parent;
  if (parent?.type !== "JSXElement") return false;
  const utilities = classUtilities(parent.openingElement);
  const isFlex = utilities.some((utility) => utility === "flex" || utility === "inline-flex");
  return isFlex && !utilities.some((utility) => utility.startsWith("flex-col"));
}

function insideForm(node) {
  for (let current = node.parent; current; current = current.parent) {
    if (current.type === "JSXElement" && FORM_CONTAINERS.has(fullName(current.openingElement.name))) return true;
  }
  return false;
}

function isExplanationAfterControl(element, isControl) {
  const opening = element.openingElement;
  if (!TEXT_TAGS.has(fullName(opening.name))) return false;
  const previous = previousSibling(element);
  if (previous?.type !== "JSXElement" || !isControl(fullName(previous.openingElement.name))) return false;
  if (!hasSmallTextClass(opening) || isErrorText(opening)) return false;
  return isPlainExplanation(element) && !inRow(element) && insideForm(element);
}

const SCHEMA = [
  {
    type: "object",
    properties: {
      ...ALLOW_PROPERTY,
      hintMax: { type: "integer", minimum: 1, description: "hint 静态文字的计宽上限(汉字 2、其余 1),默认 24。" },
      descriptionMax: { type: "integer", minimum: 1, description: "description 静态文字的计宽上限(汉字 2、其余 1),默认 80。" },
      controls: { type: "array", items: { type: "string" }, uniqueItems: true, description: "在默认名单之外追加的控件名。" },
    },
    additionalProperties: false,
  },
];

export const fieldHelpText = {
  meta: {
    type: "suggestion",
    docs: { description: "字段解释放 Field `description`(短句,可换行)或 `help`(标签后的 ?),`hint` 只放格式 / 单位短提示,控件下方不另写说明文字。" },
    schema: SCHEMA,
    messages: {
      hintTooLong: "hint 只放格式 / 单位短提示（≤ {{han}} 个汉字 / 约 {{max}} 个拉丁字符，这里计宽 {{width}}）；解释性句子（≤ {{descriptionHan}} 个汉字）请改用 Field 的 description，更长的说明改用 help（标签后的 ?）。",
      descriptionTooLong: "description 只放解释性句子（≤ {{han}} 个汉字 / 约 {{max}} 个拉丁字符，这里计宽 {{width}}）；更长的说明请改用 Field 的 help（标签后的 ?）。",
      textAfterControl: "控件下方不另写说明文字：多占一行、同排字段高低不齐。格式 / 单位短提示用 hint；解释性句子用 Field 的 description（可换行）；更长的说明用 help（标签后的 ?；勾选项用 Checkbox 的 help）。",
    },
  },
  create(context) {
    const options = context.options[0];
    if (isAllowedFile(context, options)) return {};
    const hintMax = options?.hintMax ?? DEFAULT_HINT_MAX;
    const descriptionMax = options?.descriptionMax ?? DEFAULT_DESCRIPTION_MAX;
    const detector = createFieldDetector(context, { base: FIELD_BASE_NAMES });
    const controls = new Set([...DEFAULT_CONTROLS, ...(options?.controls ?? [])]);
    const isControl = (name) => nameIn(name, controls) || detector.isField(name);
    const reportOverMax = (node, max, messageId) => {
      const text = staticText(node.value);
      const width = text === undefined ? 0 : textWidth(text);
      if (width > max) {
        context.report({
          node,
          messageId,
          data: {
            width: String(width),
            han: String(Math.floor(max / 2)),
            max: String(max),
            descriptionHan: String(Math.floor(descriptionMax / 2)),
          },
        });
      }
    };
    return {
      JSXAttribute(node) {
        if (node.name.type !== "JSXIdentifier" || !detector.isField(fullName(node.parent.name))) return;
        if (node.name.name === "hint") reportOverMax(node, hintMax, "hintTooLong");
        if (node.name.name === "description") reportOverMax(node, descriptionMax, "descriptionTooLong");
      },
      JSXElement(node) {
        if (isExplanationAfterControl(node, isControl)) context.report({ node: node.openingElement, messageId: "textAfterControl" });
      },
    };
  },
};
