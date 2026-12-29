/**
 * FormField 里的裸 antd 控件:读不到库的 FieldControlContext,也不再拿到 antd 具名 Form.Item 的状态,
 * 出错时由 FormField 补 `status="error"`。只认接受 `status` 的 antd 组件(库的 `Field*` 适配件自己接错误态,
 * 函数型适配件会把多余 props 展开到 DOM,不能一律注入)。
 *
 * 不为认控件去引日期 / 级联 / 树选择 / 提及 / 颜色这些重控件(只用 `FormField` + `FieldInput` 的页面不该加载它们):
 * - `Input` 一族(含 TextArea / Password / Search / OTP)直接比对:很轻,表单页本来就有;
 * - 其余按 antd 的公开静态成员认(生产构建里 antd 不带 displayName):Select、AutoComplete、Cascader、TreeSelect、Mentions、
 *   DatePicker、TimePicker。只认 antd 自己的 forwardRef 对象,宿主函数组件即使挂了同名静态成员也不算。
 * 没有可辨认静态成员的(`InputNumber`、`DatePicker.RangePicker` 等子选择器)不补:换成对应的 `Field*`
 * (`FieldInputNumber` / `FieldRangePicker`)或 `withField` 包一次。`ColorPicker` 不认 `status` prop(只读 Form 上下文),补了也无效。
 */
import { Input } from "antd";

const INPUT_FAMILY: ReadonlySet<unknown> = new Set<unknown>([Input, Input.TextArea, Input.Password, Input.Search, Input.OTP]);

const FORWARD_REF = Symbol.for("react.forward_ref");

type Statics = Readonly<Record<string, unknown>>;

const has = (type: Statics, key: string): boolean => Object.prototype.hasOwnProperty.call(type, key);

/** antd 控件 → 只有它带的公开静态成员组合(按序判断:Mentions / Select 先于同样带 `Option` 的 AutoComplete)。 */
const FINGERPRINTS: ReadonlyArray<(type: Statics) => boolean> = [
  (type) => has(type, "generatePicker") && has(type, "RangePicker") && has(type, "WeekPicker"), // DatePicker
  (type) => has(type, "RangePicker") && !has(type, "generatePicker") && has(type, "_InternalPanelDoNotUseOrYouWillBeFired"), // TimePicker
  (type) => has(type, "SHOW_CHILD") && has(type, "Panel"), // Cascader
  (type) => has(type, "SHOW_ALL") && has(type, "TreeNode"), // TreeSelect
  (type) => has(type, "getMentions") && has(type, "Option"), // Mentions
  (type) => has(type, "SECRET_COMBOBOX_MODE_DO_NOT_USE") && has(type, "OptGroup"), // Select
  (type) => has(type, "Option") && !has(type, "OptGroup") && !has(type, "getMentions") && has(type, "_InternalPanelDoNotUseOrYouWillBeFired"), // AutoComplete
];

function isAntdForwardRef(type: unknown): type is Statics {
  return typeof type === "object" && type !== null && (type as { $$typeof?: unknown }).$$typeof === FORWARD_REF;
}

export function isBareStatusControl(type: unknown): boolean {
  if (INPUT_FAMILY.has(type)) return true;
  if (!isAntdForwardRef(type)) return false;
  return FINGERPRINTS.some((matches) => matches(type));
}
