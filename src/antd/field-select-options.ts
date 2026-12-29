import type { SelectProps } from "antd";
import { Children, isValidElement, type ReactNode } from "react";

import { nodeText } from "../primitives/help-popover";
import type { ChineseQuerySubject } from "../search/chinese-query";

/** 解析后的一个选项(含禁用项):取值 / 名字按 `fieldNames` 读,`raw` 是宿主给的原对象(onChange 的第二个参数)。 */
export interface ResolvedOption {
  value: unknown;
  label: ReactNode;
  disabled: boolean;
  /** 下拉里的第二行说明(选项对象的 `description`);已选值框里不显示。 */
  description?: ReactNode;
  /** 下拉里右对齐的附注槽(选项对象的 `meta`,如宿主渲染的指标值);已选值框里不显示。 */
  meta?: ReactNode;
  /** 搜索用的检索主体(选项对象的 `subject`,含拼音 / 首字母列)。 */
  subject?: ChineseQuerySubject;
  raw: unknown;
}

export interface FieldNames {
  value: string;
  label: string;
  options: string;
}

export function fieldNamesOf(names: SelectProps["fieldNames"]): FieldNames {
  return { value: names?.value ?? "value", label: names?.label ?? "label", options: names?.options ?? "options" };
}

function fromData(options: SelectProps["options"], names: FieldNames, out: ResolvedOption[]): void {
  for (const option of options ?? []) {
    const record = option as Record<string, unknown>;
    const group = record[names.options];
    if (Array.isArray(group)) fromData(group, names, out);
    else {
      out.push({
        value: record[names.value],
        label: record[names.label] as ReactNode,
        disabled: record.disabled === true,
        description: record.description as ReactNode,
        meta: record.meta as ReactNode,
        subject: record.subject as ChineseQuerySubject | undefined,
        raw: option,
      });
    }
  }
}

interface ChildProps {
  value?: unknown;
  label?: ReactNode;
  disabled?: boolean;
  description?: ReactNode;
  meta?: ReactNode;
  subject?: ChineseQuerySubject;
  children?: ReactNode;
}

/** `<Select.Option>` / `<Select.OptGroup>` 子节点(没有 `options` 时的写法)。 */
function fromChildren(children: ReactNode, out: ResolvedOption[]): void {
  Children.forEach(children, (child) => {
    if (!isValidElement<ChildProps>(child)) return;
    if ((child.type as { isSelectOptGroup?: boolean }).isSelectOptGroup) {
      fromChildren(child.props.children, out);
      return;
    }
    const { value, label, disabled, description, meta, subject, children: content } = child.props;
    out.push({ value, label: label ?? content, disabled: disabled === true, description, meta, subject, raw: { ...child.props } });
  });
}

/** 全部选项(含禁用项:只读回显历史值时仍要靠它们取名字)。支持 `options` / `fieldNames` / 子节点三种写法。 */
export function resolveOptions(select: SelectProps): ResolvedOption[] {
  const out: ResolvedOption[] = [];
  if (select.options) fromData(select.options, fieldNamesOf(select.fieldNames), out);
  else fromChildren(select.children, out);
  return out;
}

/** 可选的选项(自动选中只看这些)。 */
export function selectableOf(options: readonly ResolvedOption[]): ResolvedOption[] {
  return options.filter((option) => !option.disabled);
}

/** 当前值为空:多选空数组;单选 null / undefined / "";`labelInValue` 的 `{ value }` 里没有值。 */
export function isEmptyValue(value: unknown, multiple: boolean, labelInValue: boolean): boolean {
  if (multiple) return !Array.isArray(value) || value.length === 0;
  if (value === undefined || value === null || value === "") return true;
  if (!labelInValue || typeof value !== "object") return false;
  const inner = (value as { value?: unknown }).value;
  return inner === undefined || inner === null || inner === "";
}

/** 自动选中时交给 `onChange` 的参数:与用户手动选这一项时 antd 给的形状一致(`labelInValue` → `{ value, label }`,多选 → 数组)。 */
export function autoSelectArgs(option: ResolvedOption, multiple: boolean, labelInValue: boolean): [unknown, unknown] {
  const value = labelInValue ? { value: option.value, label: option.label } : option.value;
  return multiple ? [[value], [option.raw]] : [value, option.raw];
}

/** 空值的 onChange 参数(父值变了清空)。 */
export function clearArgs(multiple: boolean): [unknown, unknown] {
  return [multiple ? [] : undefined, []];
}

function hasText(label: ReactNode): boolean {
  return label !== undefined && label !== null && label !== "";
}

/** 宿主已知的显示名(如快照里的名称):单个名字(单选),或按值取名字的函数(单选 / 多选)。 */
export type FieldSelectValueLabel = ReactNode | ((value: unknown) => ReactNode | undefined);

/** 已选值名字的来源(除选项与缓存外)。 */
export interface LabelFallback {
  /** 宿主已知的名字(`valueLabel` 归一成按值取)。 */
  host?: (value: unknown) => ReactNode | undefined;
  /** 仍查不到时的文字(加载中 / 已删除或无权限);null = 自由输入的 tags,取值本身就是名字。 */
  text: string | null;
}

/** `valueLabel` 归一成按值取名字;单个名字只用于单选(多选无法知道它属于哪一项)。 */
export function hostLabelOf(valueLabel: FieldSelectValueLabel | undefined, multiple: boolean): LabelFallback["host"] {
  if (valueLabel === undefined || valueLabel === null) return undefined;
  if (typeof valueLabel === "function") return valueLabel;
  return multiple ? undefined : () => valueLabel;
}

/** 取值 → 已选值框里的名字(含禁用项):给了 `optionLabelProp` 先读选项上的那个属性,没有再用 `label`。 */
export function selectedLabelMap(options: readonly ResolvedOption[], optionLabelProp: string | undefined): Map<unknown, ReactNode> {
  const map = new Map<unknown, ReactNode>();
  for (const option of options) {
    const own = optionLabelProp ? ((option.raw as Record<string, unknown> | null)?.[optionLabelProp] as ReactNode) : undefined;
    const label = hasText(own) ? own : option.label;
    if (hasText(label)) map.set(option.value, label);
  }
  return map;
}

/**
 * 名字还没解析出来时的文字:明确 `loading` → 加载中;没给 `loading` 且一个选项都没有(异步选项还没到)→ 也按加载中;
 * 有选项却不含该值、或明确 `loading={false}` → 已删除或无权限。tags 为 null(自由文字)。
 */
export function pendingTextOf(input: { loading: boolean | undefined; optionCount: number; freeText: boolean }, labels: { loading: string; unknown: string }): string | null {
  if (input.freeText) return null;
  const pending = input.loading === true || (input.loading === undefined && input.optionCount === 0);
  return pending ? labels.loading : labels.unknown;
}

function isBlankValue(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

/** 选项名字 → 见过的名字 → 宿主名字,第一个有文字的。 */
function knownName(value: unknown, known: ReadonlyMap<unknown, ReactNode>, seen: ReadonlyMap<unknown, ReactNode>, fallback: LabelFallback): ReactNode | undefined {
  const fromOptions = known.get(value) ?? seen.get(value);
  if (hasText(fromOptions)) return fromOptions;
  const host = fallback.host?.(value);
  return hasText(host) ? host : undefined;
}

/**
 * 已选值显示的名字(只读与可编辑同一套):选项(含禁用项,`optionLabelProp` 优先,见 `selectedLabelMap`)→ 见过的名字缓存 → 宿主 `valueLabel`
 * → antd 给的 label(`labelInValue` 的名字;它在选项缺失时回落成取值本身,那不是名字)→ `fallback.text`(加载中 / 已删除或无权限)。
 * 绝不回退成原始取值(自由输入的 tags 除外:取值本身就是用户输入的文字)。
 */
export function displayLabel(
  item: { value: unknown; label: ReactNode },
  known: ReadonlyMap<unknown, ReactNode>,
  seen: ReadonlyMap<unknown, ReactNode>,
  fallback: LabelFallback,
): ReactNode {
  const name = knownName(item.value, known, seen, fallback);
  if (name !== undefined) return name;
  if (hasText(item.label) && item.label !== item.value) return item.label;
  // 空值没有名字可言(rc-select 照常显示占位),不显示「已删除或无权限」。
  if (isBlankValue(item.value)) return "";
  return fallback.text ?? String(item.value);
}

/**
 * 单选已选值框的 `title`(悬停看全文,字段收成 1 列截断时尤其要):rc-select 只在选项 `label` / `title` 是文字时给 `title`,
 * 选项标签是元素(图标 + 文字、徽标)时没有 —— 这里取元素里的纯文字补上。标签本来就是文字、选项自带 `title`、多选、
 * 宿主自己给了 `title` / `labelRender`、或当前值没有对应选项时 undefined(交还 rc-select)。
 */
export function selectedTitleOf(select: SelectProps, names: SelectedTitleSource, value: unknown, multiple: boolean): string | undefined {
  if (multiple || select.title !== undefined || select.labelRender) return undefined;
  const raw = rawValueOf(value, select.labelInValue === true);
  const option = names.options.find((item) => item.value === raw);
  // 已选值框显示的名字(`optionLabelProp` 优先,见 `selectedLabelMap`),不是下拉里的 `label`。
  const label = names.known.get(raw);
  if (!option || isTitleText(label) || isTitleText((option.raw as { title?: unknown } | null)?.title)) return undefined;
  return nodeText(label).trim() || undefined;
}

/** `selectedTitleOf` 的名字来源:全部选项(读选项自带的 `title`)与已选值名字表。 */
export interface SelectedTitleSource {
  options: readonly ResolvedOption[];
  known: ReadonlyMap<unknown, ReactNode>;
}

/** rc-select 自己会拿来当 `title` 的值(文字 / 数字)。 */
function isTitleText(value: unknown): boolean {
  return typeof value === "string" || typeof value === "number";
}

/** `labelInValue` 时取 `{ value }` 里的值。 */
function rawValueOf(value: unknown, labelInValue: boolean): unknown {
  return labelInValue && typeof value === "object" && value !== null ? (value as { value?: unknown }).value : value;
}
