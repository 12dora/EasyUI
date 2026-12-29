// 表单 / 内容区「手写纵向间距」的判定核心 —— eslint 规则 easy-ui/no-adhoc-form-spacing 与
// `easyui-doctor --suggest` 的 suggest-adhoc-spacing 共用同一份判定,两边只负责把各自的语法树
// 归一成下面这个元素描述:
//
//   { name, tokens, parentName, childNames, insideTemplate }
//     name           —— JSX 标签名原文(`Field`、`Ui.Field`、`Form.Item`、`div`);
//     tokens         —— 该元素 className 里的静态类名;
//     parentName     —— 作为「子节点」所在的最近 JSX 元素名(经 Fragment / {条件} / {map} 穿透;
//                       在属性值里的 JSX 没有父元素,为 null);
//     childNames     —— 直接 JSX 子元素名(同样穿透 Fragment 与表达式);
//     insideTemplate —— 是否处在页面模板(`*PageTemplate` / `WorkbenchTemplate`)里,含其属性槽。
//
// 纵向节奏只有一把刻度(theme.css 的 `--ui-gap-*` / `--ui-field-gap` / `--ui-section-gap`,随「行距」
// 偏好切换):Field 之间由 FormGrid / FormLayout / FormSection 给,模板区块之间由模板给。在这些位置上
// 手写 space-y / gap / mt / mb / my / py 就是「每页松紧不一样」的来源。
//
// 不管的东西:横向间距(gap-x、横向 flex 的 gap)、0 / auto 复位、用刻度变量写的值
// (`gap-[var(--ui-gap-md,16px)]`)、以及不在上述位置的自定义布局(非表单区域随便排)。
import { baseUtility } from "./class-tokens.mjs";

/** 与 Field 同位的元素:一个「标签 + 控件」单元。 */
export const FIELD_NAMES = ["Field", "Form.Item"];
/** 自己给出子元素纵向节奏的表单容器。 */
export const FORM_CONTAINERS = ["Form", "FormGrid", "FormLayout", "FormSection"];
/**
 * 子元素间距由容器给出、子元素连内边距都不该用来撑间距的容器。
 * Field 不在其中:Field 的子元素是控件,控件自己的 py(textarea / 紧凑输入框的内边距)是控件尺寸,不是间距。
 */
export const RHYTHM_OWNERS = ["FormGrid", "FormLayout"];
/** 模板里互为兄弟的区块。 */
export const BLOCK_NAMES = ["Section", "Card", "FormSection", "ChartCard", "StatCard"];
/** 页面模板:根节点自带区块之间的 gap。 */
export const TEMPLATE_NAME = /(?:PageTemplate|^WorkbenchTemplate)$/;

const STACK = /^-?space-y-(.+)$/;
const GAP = /^gap-(?!x-)(?:y-)?(.+)$/;
const MARGIN_Y = /^-?m[tby]-(.+)$/;
const PADDING_Y = /^py-(.+)$/;
/** 复位与刻度变量:`0` / `auto` / `reverse`,以及 `[var(--ui-…)]` / `(--ui-…)` 写法。 */
const ALLOWED_VALUE = /^(?:0|auto|reverse|\[var\(--ui-[\w-]+.*\]|\(--ui-[\w-]+\))$/;

/** 库自己的 Field 名单;eslint 规则另传一个会自动识别宿主包装组件的判定函数(见 field-detection.mjs)。 */
function isBuiltinField(name) {
  return FIELD_NAMES.includes(normalizeName(name));
}

/** 标签名归一:`Ui.Field` → `Field`;`Form.Item`(含 `Antd.Form.Item`)保留两段。 */
export function normalizeName(name) {
  if (!name) return null;
  if (name === "Form.Item" || name.endsWith(".Form.Item")) return "Form.Item";
  return name.split(".").pop();
}

function matching(tokens, patterns) {
  return tokens.filter((token) => {
    const utility = baseUtility(token);
    return patterns.some((pattern) => {
      const match = pattern.exec(utility);
      return match !== null && !ALLOWED_VALUE.test(match[1]);
    });
  });
}

/** 横向 flex(`flex` 且没有 `flex-col`)上的 gap 只是横向间距。 */
function isHorizontalFlex(tokens) {
  const utilities = tokens.map(baseUtility);
  const flex = utilities.includes("flex") || utilities.includes("inline-flex");
  return flex && !utilities.includes("flex-col") && !utilities.includes("flex-col-reverse");
}

/** 元素自身的纵向栈间距(space-y、非横向 flex 上的 gap)。 */
function stackTokens(tokens) {
  const stack = matching(tokens, [STACK]);
  return isHorizontalFlex(tokens) ? stack : [...stack, ...matching(tokens, [GAP])];
}

function outerTokens(tokens, withPadding) {
  return matching(tokens, withPadding ? [MARGIN_Y, PADDING_Y] : [MARGIN_Y]);
}

function countIn(names, set) {
  return names.filter((name) => set.includes(name)).length;
}

/**
 * 判定顺序 = 优先级;每个元素最多一条。返回 `{ reason, tokens }` 或 null。
 *   field          Field 自己身上的 mt / mb / my / py;
 *   container      Form / FormGrid / FormLayout / FormSection 自己身上的 space-y / gap;
 *   formChild      Form / FormGrid / FormLayout / FormSection / Field 的直接子元素上的 mt / mb / my
 *                  (FormGrid / FormLayout 的子元素连 py 也算;Field 的子元素是控件,只查外边距);
 *   fieldWrapper   直接子元素里有 Field 的普通包裹层上的 space-y / gap;
 *   templateBlock  模板里 Section / Card 等区块、或模板根的直接子元素上的 mt / mb / my;
 *   templateStack  模板里装着两个以上区块的包裹层上的 space-y / gap。
 */
export function formSpacingIssue(element, isFieldName = isBuiltinField) {
  const rawChildren = element.childNames ?? [];
  const name = normalizeName(element.name);
  const parent = normalizeName(element.parentName);
  const children = rawChildren.map(normalizeName);
  const tokens = element.tokens ?? [];
  if (tokens.length === 0) return null;
  const checks = [
    () => isFieldName(element.name) && issue("field", outerTokens(tokens, true)),
    () => FORM_CONTAINERS.includes(name) && issue("container", matching(tokens, [STACK, GAP])),
    () => formChildIssue(parent, element.parentName, tokens, isFieldName),
    () => rawChildren.some((child) => isFieldName(child)) && issue("fieldWrapper", stackTokens(tokens)),
    () => element.insideTemplate && templateIssue(name, parent, children, tokens),
  ];
  for (const check of checks) {
    const found = check();
    if (found) return found;
  }
  return null;
}

function issue(reason, tokens) {
  return tokens.length > 0 ? { reason, tokens } : null;
}

function formChildIssue(parent, rawParent, tokens, isFieldName) {
  if (!parent) return null;
  const owner = FORM_CONTAINERS.includes(parent) || isFieldName(rawParent);
  if (!owner) return null;
  const withPadding = RHYTHM_OWNERS.includes(parent);
  return issue("formChild", outerTokens(tokens, withPadding));
}

function templateIssue(name, parent, children, tokens) {
  const isBlock = BLOCK_NAMES.includes(name) || (parent !== null && TEMPLATE_NAME.test(parent));
  if (isBlock) {
    const found = issue("templateBlock", outerTokens(tokens, false));
    if (found) return found;
  }
  return countIn(children, BLOCK_NAMES) >= 2 ? issue("templateStack", stackTokens(tokens)) : null;
}

/** 每种原因的修法(eslint 消息与 doctor 建议共用)。 */
export const REASON_FIX = {
  field: "Field 之间的距离由 FormGrid / FormLayout / FormSection 统一给出,删掉 Field 上的纵向间距;确需分组用 FormSection。",
  container: "表单容器自带纵向节奏:FormGrid / FormLayout 用 `gap` 属性(sm / md / lg),Form / FormSection 删掉 space-y / gap。",
  formChild: "表单容器的子元素不写外边距:间距由容器给出;要分段用 FormSection,要整行用 Field `span=\"full\"`(非字段子项用 `FormGridItem`)。",
  fieldWrapper: "装 Field 的包裹层换成 `<FormGrid>`(或 FormLayout / FormSection),不要手写 space-y / gap。",
  templateBlock: "页面模板已经给区块之间留了间距,删掉区块上的 mt / mb / my;Section 末尾不要间距时传 `flush`。",
  templateStack: "模板里一摞卡片 / 分区用 `ui-stack-lg`(纵向)或 CardGrid(多列),不要手写 space-y / gap。",
};

/** 一条完整说明:出问题的类名 + 修法。 */
export function describeIssue(found) {
  return `手写纵向间距 ${found.tokens.join(" ")}:${REASON_FIX[found.reason]}`;
}
