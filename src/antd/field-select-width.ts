/**
 * `FieldSelect` 在按内容定宽的控件区里(`ContentSizedScope`:FilterBar 控件行、BlockHeader / CardHeader 工具条、宿主显式开启的一行)按内容定宽:宽 = 占位与最长选项文字取宽者
 * (`controlContentWidth`),`max-width: 100%`。选中前后、换选项都不改宽度,已选值不出省略号。
 *
 * 不定宽(维持原状,宽度归容器):在 Field / FormField 里(表单栅格的格子、明细表格单元格、带标签的筛选字段 —— 宽度归 Field 的控件槽)、
 * 标签隐藏的紧凑行(EditableTable 单元格)、表单栅格位置;多选 / 标签模式;选项会随输入或父值变(`loading`、宿主接管搜索、
 * 搜索中、`parentValue`);只读;宿主显式给了宽(`style.width` 或 `w-*` 类名);有选项拿不到文字(ReactNode 名字且无字符串 `title`)。
 *
 * 多选 / 标签模式在区内不定宽(标签块随选择增减),但给 `min-width` = 占位文字宽(0.70;Latin 文字按 1.15 倍估宽,占位是节点时取 `aria-label`):没有宽度的多选在 flex 控件行里会收缩到
 * 几个像素,占位「状态」被截成一条缝。宿主给了宽(同上)、拿不到文字、宿主 `min-w-*` 类时不加;宿主 `max-w-*` 类时不写行内 `max-width`。
 */
import type { SelectProps } from "antd";
import type { CSSProperties, ReactNode } from "react";

import { useControlSize, type ControlSize } from "../control-size";
import { useContentSizedControls } from "../primitives/content-sized";
import { controlContentWidth, controlMinWidth } from "../primitives/content-width";
import { useFieldContext, useFieldLabelPlacementOverride } from "../primitives/field-context";
import { useInFormGrid } from "../primitives/form-grid-frame";
import type { ResolvedOption } from "./field-select-options";

export interface SelectContentWidthInput {
  select: SelectProps;
  options: readonly ResolvedOption[];
  /** 已解析的占位(缺省「请选择」)。 */
  placeholder: ReactNode;
  /** `parentValue`、只读、搜索中:不定宽。 */
  skip: boolean;
  /** 多选 / 标签模式:不定宽,只给占位宽的 `min-width`。 */
  multiple?: boolean;
}

const ANTD_TO_SIZE: Record<string, ControlSize> = { small: "sm", middle: "md", medium: "md", large: "lg" };

function textOf(node: unknown): string | null {
  if (typeof node === "number") return String(node);
  return typeof node === "string" ? node : null;
}

/** 已选值框里显示的文字:`optionLabelProp` → label → 选项对象的字符串 `title`;拿不到为 null。 */
function optionText(option: ResolvedOption, labelProp: string | undefined): string | null {
  const raw = (option.raw ?? {}) as Record<string, unknown>;
  const shown = labelProp ? raw[labelProp] : option.label;
  return textOf(shown) ?? textOf(raw.title);
}

/** 宿主给了宽:内联 `width`,或类名里有 `w-*`(含变体前缀,如 `md:w-48`)。`min-w-*` / `max-w-*` 与内容宽并存。 */
function hostWidth(select: SelectProps): boolean {
  if (select.style?.width !== undefined) return true;
  return (select.className ?? "").split(/\s+/).some((token) => /^!?w-/.test(token.split(":").pop() ?? ""));
}

/** 选项会变(异步 / 远程搜索):宽度跟着跳,不定宽。 */
function dynamicOptions(select: SelectProps): boolean {
  const config = typeof select.showSearch === "object" ? select.showSearch : undefined;
  return select.loading === true || Boolean(config?.onSearch ?? select.onSearch);
}

/** 有静态选项、宿主没给宽度、选项不随输入变:才按内容定宽。 */
function sizable(select: SelectProps, options: readonly unknown[]): boolean {
  return options.length > 0 && !hostWidth(select) && !dynamicOptions(select);
}

/** 在按内容定宽的控件区里、且不在字段 / 紧凑行 / 表单栅格里。 */
function sizedHere(at: { skip: boolean; scoped: boolean; inField: boolean; compactRow: boolean; inGrid: boolean }): boolean {
  return !at.skip && at.scoped && !at.inField && !at.compactRow && !at.inGrid;
}

/** 内容宽的 `style`(合并宿主 `style`);不定宽时为空对象。 */
export function useSelectContentWidth({ select, options, placeholder, skip, multiple = false }: SelectContentWidthInput): Pick<SelectProps, "style"> {
  const scoped = useContentSizedControls();
  const inField = useFieldContext() !== null;
  const compactRow = useFieldLabelPlacementOverride() === "hidden";
  const inGrid = useInFormGrid();
  const size = useControlSize(select.size ? ANTD_TO_SIZE[select.size] : undefined);
  if (!sizedHere({ skip, scoped, inField, compactRow, inGrid })) return {};
  if (multiple) return multipleMinWidth(select, placeholder, size);
  if (!sizable(select, options)) return {};
  const texts = options.map((option) => optionText(option, select.optionLabelProp));
  if (texts.some((text) => text === null)) return {};
  const width = controlContentWidth([textOf(placeholder) ?? "", ...(texts as string[])], size);
  return { style: { width, maxWidth: "100%", ...select.style } };
}

/** 宿主类名里有某个前缀的 Tailwind 类(含变体前缀与 `!`),如 `min-w-` / `max-w-`。 */
function hostClass(select: SelectProps, prefix: string): boolean {
  return (select.className ?? "").split(/\s+/).some((token) => (token.split(":").pop() ?? "").replace(/^!/, "").startsWith(prefix));
}

/** 多选的最小宽文字:字符串占位;占位是 ReactNode 时退回字符串 `aria-label`。 */
function minWidthText(select: SelectProps, placeholder: ReactNode): string | null {
  const label = (select as { "aria-label"?: unknown })["aria-label"];
  return textOf(placeholder) ?? (typeof label === "string" && label.trim() ? label : null);
}

/**
 * 区内多选:`min-width` = 占位宽(宿主 `style` 优先;宿主 `min-w-*` / `max-w-*` 类名不被行内值盖掉);
 * 宿主给了宽、拿不到文字时为空对象。
 */
function multipleMinWidth(select: SelectProps, placeholder: ReactNode, size: ControlSize): Pick<SelectProps, "style"> {
  const text = minWidthText(select, placeholder);
  if (hostWidth(select) || !text) return {};
  const style: CSSProperties = {};
  if (!hostClass(select, "min-w-")) style.minWidth = controlMinWidth(text, size);
  if (!hostClass(select, "max-w-")) style.maxWidth = "100%";
  if (style.minWidth === undefined) return {};
  return { style: { ...style, ...select.style } };
}
