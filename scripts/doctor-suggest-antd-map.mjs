// `easyui-doctor --suggest` 的 antd 件 → 库件对照表,以及按用法落到不同件的变体(Table / Tooltip / Popover / Radio / Select tags)。
// 检测循环在 doctor-suggest-antd-shell.mjs;这里只放表与纯函数,不扫文件。
import { attrLiterals, attrOf, jsxOpening, stringValue, tagName, unwrap } from "./doctor-suggest-ast.mjs";
import { versionAtLeast } from "./doctor-suggest-lib.mjs";

export const PRIMITIVES = "@easy-enterprise/ui/primitives";
export const ANTD_ENTRY = "@easy-enterprise/ui/antd";
export const TABLE_ENTRY = "@easy-enterprise/ui/table";
export const IMAGE_PREVIEW_ENTRY = "@easy-enterprise/ui/upload/preview";
export const WATERMARK_ENTRY = "@easy-enterprise/ui/watermark/react";

export const FORMFIELD_SINCE = [0, 17, 0];
export const HOVER_SINCE = [0, 17, 0];
const TRUNCATED_SINCE = [0, 14, 0];

/**
 * 外壳件:antd 名(可带成员,如 `Radio.Group`)→ 库名、库入口与首次出现的库版本。
 * `requireAttr` 有该 JSX 属性才报;`skipInside` 落在该 antd 件内部时不报(子项随父件迁)。
 */
export const SHELL = {
  Drawer: { to: "SlideOver", from: PRIMITIVES, since: [0, 8, 0] },
  Descriptions: { to: "DescriptionList", from: PRIMITIVES, since: [0, 14, 0] },
  Segmented: { to: "SegmentedToggle", from: PRIMITIVES, since: [0, 2, 0] },
  Switch: { to: "Switch", from: PRIMITIVES, since: [0, 14, 0] },
  Tabs: { to: "TabList", from: PRIMITIVES, since: [0, 8, 0] },
  Popconfirm: { to: "ConfirmAction", from: PRIMITIVES, since: [0, 3, 0] },
  Collapse: { to: "CollapseReveal", from: PRIMITIVES, since: [0, 2, 0] },
  Modal: {
    to: "Dialog",
    from: PRIMITIVES,
    since: [0, 3, 0],
    note: "`open` / `onClose` / `title` 直接对应;`okText` / `cancelText` / `onOk` / `confirmLoading` 改成 `footer={<DialogFormActions … busy />}`,危险操作用 `submitVariant=\"danger\"`",
  },
  Table: {
    to: "ClientTable",
    from: TABLE_ENTRY,
    since: [0, 8, 0],
    note: "`columns` / `rowKey` / 分页按表格 API 迁移",
  },
  Popover: {
    to: "AnchoredPopover",
    from: PRIMITIVES,
    since: [0, 12, 0],
    note: "触发与内容不再由件托管,宿主管 `open` + `anchorRef`;操作列表用 `ActionMenu`",
  },
  Tooltip: {
    to: "InfoTooltip",
    from: PRIMITIVES,
    since: [0, 13, 0],
    note: "`InfoTooltip` 自带 ⓘ 触发:`label` 填说明对象、正文放 children;包裹禁用按钮的原因说明改 `HoverCard disabledReason`(库 ≥ 0.17),更早版本保留 antd 并豁免",
  },
  TreeSelect: {
    to: "TreePicker",
    from: ANTD_ENTRY,
    since: [0, 14, 0],
    note: "`treeData` 改成 `data` + `getLabel`(或 `load`),搜索内置;`treeDefaultExpandAll` 用较大的 `defaultExpandLevel`",
  },
  Radio: { to: "ChoiceList", from: PRIMITIVES, since: [0, 17, 0], skipInside: "Radio.Group" },
  "Radio.Group": { to: "ChoiceList", from: PRIMITIVES, since: [0, 17, 0] },
  Image: { to: "ImagePreview", from: IMAGE_PREVIEW_ENTRY, since: [0, 17, 0], skipInside: "Image.PreviewGroup" },
  "Image.PreviewGroup": { to: "ImagePreview", from: IMAGE_PREVIEW_ENTRY, since: [0, 17, 0] },
  QRCode: { to: "QrCode", from: ANTD_ENTRY, since: [0, 17, 0] },
  Breadcrumb: { to: "Breadcrumb", from: ANTD_ENTRY, since: [0, 17, 0] },
  Tour: { to: "GuideTour", from: ANTD_ENTRY, since: [0, 17, 0] },
  Carousel: { to: "Carousel", from: ANTD_ENTRY, since: [0, 17, 0] },
  FloatButton: { to: "FloatAction", from: ANTD_ENTRY, since: [0, 17, 0] },
  "FloatButton.Group": { to: "FloatAction", from: ANTD_ENTRY, since: [0, 17, 0] },
  "FloatButton.BackTop": { to: "BackToTop", from: ANTD_ENTRY, since: [0, 17, 0] },
  BackTop: { to: "BackToTop", from: ANTD_ENTRY, since: [0, 17, 0] },
  Watermark: { to: "EasyWatermark", from: WATERMARK_ENTRY, since: [0, 17, 0] },
  List: { to: "LoadMore", from: PRIMITIVES, since: [0, 17, 0], requireAttr: "loadMore" },
};

export const FIELD_ROOTS = {
  Input: "FieldInput",
  InputNumber: "FieldInputNumber",
  Select: "FieldSelect",
  DatePicker: "FieldDatePicker",
  TimePicker: "FieldTimePicker",
  AutoComplete: "FieldAutoComplete",
  Slider: "FieldSlider",
  ColorPicker: "FieldColorPicker",
  Transfer: "FieldTransfer",
};

export const FIELD_MEMBERS = {
  "Input.TextArea": "FieldTextArea",
  "DatePicker.RangePicker": "FieldRangePicker",
  "DatePicker.TimePicker": "FieldTimePicker",
};

export const FIELD_ADAPTER_SINCE = {
  FieldTagInput: [0, 17, 0],
  FieldTimePicker: [0, 17, 0],
  FieldAutoComplete: [0, 17, 0],
  FieldSlider: [0, 17, 0],
  FieldColorPicker: [0, 17, 0],
  FieldTransfer: [0, 17, 0],
  FieldCheckbox: [0, 18, 0],
  FieldCheckboxGroup: [0, 18, 0],
};

/** `Form.Item` 里仍要报的适配件(不只在表单外)。 */
export const FIELD_IN_FORM = new Set(["FieldTagInput"]);

export const FORM_CHOICE = { Segmented: "FieldSegmented", Switch: "FieldSwitch" };
export const FORM_CHOICE_SINCE = [0, 15, 0];
export const FORM_CHOICE_ADAPTERS = new Set([...Object.values(FORM_CHOICE), "FieldCheckbox", "FieldCheckboxGroup"]);
export const FIELD_PARTS = new Set(["Select.Option", "Select.OptGroup", "Input.Group"]);

const TABLE_MOBILE_NOTE = "`columns` / `rowKey` / 分页按表格 API 迁移;密集的内存编辑表加 `mobile=\"table\"`(默认窄屏转卡片)";
const TABLE_QUERY = /\b(?:useTableQuery|TableQuery)\b/;
const TABLE_CLIENT = /\b(?:withClientSort|clientPagination)\b/;
const ICON_TAG = /(?:Icon|Outlined|Filled|TwoTone)$/;
const ICON_DOM = new Set(["i", "svg"]);
const HOVER_CARD = {
  names: ["HoverCard"],
  hint: "悬停触发且不是图标触发",
  note: "`content` 放浮层正文,触发元素作 children;禁用原因用 `disabledReason`",
};

export function isIconName(name) {
  const short = name.split(".").pop() ?? name;
  return ICON_DOM.has(short) || ICON_TAG.test(short);
}

function exprKey(ctx, expr) {
  const text = stringValue(ctx, expr);
  return text !== null ? `s:${text}` : `e:${expr.getText(ctx.sf)}`;
}

function titleKey(ctx, opening) {
  const init = attrOf(ctx, opening, "title")?.initializer;
  if (!init) return null;
  if (ctx.ts.isStringLiteral(init)) return `s:${init.text}`;
  return ctx.ts.isJsxExpression(init) && init.expression ? exprKey(ctx, init.expression) : null;
}

function childKey(ctx, children, depth = 0) {
  const parts = children.filter((child) => !(ctx.ts.isJsxText(child) && child.text.trim() === ""));
  const only = parts.length === 1 ? parts[0] : null;
  if (!only) return null;
  if (ctx.ts.isJsxText(only)) return `s:${only.text.trim()}`;
  if (ctx.ts.isJsxExpression(only)) return only.expression ? exprKey(ctx, only.expression) : null;
  const dom = ctx.ts.isJsxElement(only) && /^[a-z]/.test(tagName(ctx, only.openingElement));
  return dom && depth < 1 ? childKey(ctx, only.children, depth + 1) : null;
}

function iconChild(ctx, node) {
  if (!ctx.ts.isJsxElement(node)) return false;
  const parts = node.children.filter((child) => !(ctx.ts.isJsxText(child) && child.text.trim() === ""));
  if (parts.length !== 1) return false;
  const opening = jsxOpening(ctx, parts[0]);
  return Boolean(opening && isIconName(tagName(ctx, opening)));
}

function triggerHover(ctx, opening, defaultHover) {
  const values = attrLiterals(ctx, opening, "trigger");
  return values === null ? defaultHover : values.includes("hover");
}

function hoverCardOf(ctx, node, defaultHover) {
  if (!versionAtLeast(ctx.lib.version, HOVER_SINCE)) return false;
  const opening = jsxOpening(ctx, node);
  return Boolean(opening && triggerHover(ctx, opening, defaultHover) && !iconChild(ctx, node));
}

/** `Table`:文件里有 URL 查询 → DataTable,有内存分页 / 排序 → ClientTable,两者不明说两个都点名。 */
export function tableVariant(ctx) {
  const query = TABLE_QUERY.test(ctx.sf.text);
  const client = TABLE_CLIENT.test(ctx.sf.text);
  if (query && !client) return { names: ["DataTable"], hint: "文件用 URL 查询,对应带查询状态的表格" };
  if (client && !query) return { names: ["ClientTable"], hint: "文件是内存分页 / 排序,对应内存表格", note: TABLE_MOBILE_NOTE };
  return { names: ["ClientTable", "DataTable"], hint: "内存数据用 ClientTable,URL 查询 / 服务端分页用 DataTable", note: TABLE_MOBILE_NOTE };
}

/** `Tooltip`:截断全文 → TruncatedText;悬停非图标 → HoverCard;其余 ⓘ → InfoTooltip。 */
export function tooltipVariant(ctx, node) {
  if (ctx.ts.isJsxElement(node) && versionAtLeast(ctx.lib.version, TRUNCATED_SINCE)) {
    const title = titleKey(ctx, node.openingElement);
    if (title !== null && title === childKey(ctx, node.children)) {
      return {
        names: ["TruncatedText"],
        hint: "标题与唯一的文本子节点相同,是截断文本的完整提示",
        note: "文本直接作为 children,超出自动省略并带完整提示;`lines` 控制行数",
      };
    }
  }
  return hoverCardOf(ctx, node, true) ? HOVER_CARD : null;
}

/** `Popover`:显式 `trigger` 含 hover 且不是图标触发 → HoverCard,其余 AnchoredPopover。 */
export function popoverVariant(ctx, node) {
  return hoverCardOf(ctx, node, false) ? HOVER_CARD : null;
}

/** `Radio` / `Radio.Group`:`optionType="button"` 点名 `variant="button"`。 */
export function radioVariant(ctx, node) {
  const opening = jsxOpening(ctx, node);
  const button = opening && attrLiterals(ctx, opening, "optionType")?.includes("button");
  if (!button) return { names: ["ChoiceList"], note: "选项改成 `options`;按钮式加 `variant=\"button\"`" };
  return {
    names: ["ChoiceList"],
    hint: 'optionType="button" 对应 variant="button"',
    note: '改用 `<ChoiceList variant="button" options …>`',
  };
}

export const VARIANTS = {
  Table: tableVariant,
  Tooltip: tooltipVariant,
  Popover: popoverVariant,
  Radio: radioVariant,
  "Radio.Group": radioVariant,
};

/** `Select mode="tags"` → FieldTagInput;不是 / 没有字面量 mode 返回 null(沿用 FieldSelect)。 */
export function selectFieldOf(ctx, opening) {
  return attrLiterals(ctx, opening, "mode")?.includes("tags") ? "FieldTagInput" : null;
}

export const FIELD_VARIANTS = { Select: selectFieldOf };

/** 该适配件在当前库版本是否已出现。 */
export function adapterAllowed(version, adapter) {
  const since = FIELD_ADAPTER_SINCE[adapter] ?? FIELD_ADAPTER_SINCE[adapter.split(".")[0]];
  return !since || versionAtLeast(version, since);
}
