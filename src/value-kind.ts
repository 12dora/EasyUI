/**
 * 值类型 → 默认列宽 / 控件宽:`EditableTable` 的列 `kind`、字段预设(金额 / 数量输入)共用这一张表,
 * 同一种值在表格列、明细单元格、表单里宽度一致。数字 / 日期类沿用 `COLUMN_WIDTH`(`DataTable` 列预设同源)。
 *
 * - `{ fixed }`:定宽(px),不随容器伸缩;
 * - `{ min }`:弹性列(选择器 / 文字),至少 `min`,容器有余量时均分余量(见 `table-scroll.ts`;列写了 `grow` 时按权重分)。
 *
 * 显式 `width` 永远优先于这里的默认值;`EditableTable` 列的 `fit` 按内容定宽时,这里的下限 / 定宽是它的缺省下限。
 */
import { COLUMN_WIDTH } from "./table/column-preset-base";
import type { ColumnKind } from "./table/table-columns";

/** 值类型:表格列形态(`ColumnKind`)加明细表常用的三类 —— 单号 / 短码、短字典下拉、实体选择器。 */
export type ValueKind = ColumnKind | "code" | "select" | "picker";

export type ValueKindWidth = { readonly fixed: number } | { readonly min: number };

export const VALUE_KIND_WIDTH: Readonly<Record<ValueKind, ValueKindWidth>> = {
  money: { fixed: COLUMN_WIDTH.money },
  quantity: { fixed: COLUMN_WIDTH.quantity },
  number: { fixed: COLUMN_WIDTH.number },
  percent: { fixed: COLUMN_WIDTH.percent },
  date: { fixed: COLUMN_WIDTH.date },
  datetime: { fixed: COLUMN_WIDTH.datetime },
  status: { fixed: COLUMN_WIDTH.status },
  person: { fixed: COLUMN_WIDTH.person },
  actions: { fixed: COLUMN_WIDTH.actions.oneMenu },
  code: { fixed: 136 },
  // 短字典下拉:扣掉单元格与下拉框内边距、箭头后放得下 4 个汉字(「我司承担」「对方承担」),典型 6 列明细仍在 900px 内;更长的选项给列写 `width`。
  select: { fixed: 124 },
  picker: { min: 168 },
  text: { min: 144 },
};

/** 定宽值类型的默认宽(px);弹性类型 / 没写 `kind` 为 `undefined`。 */
export function fixedWidthOfKind(kind: ValueKind | undefined): number | undefined {
  const spec = kind ? VALUE_KIND_WIDTH[kind] : undefined;
  return spec && "fixed" in spec ? spec.fixed : undefined;
}

/** 弹性值类型的下限(px);定宽类型 / 没写 `kind` 为 `undefined`。 */
export function minWidthOfKind(kind: ValueKind | undefined): number | undefined {
  const spec = kind ? VALUE_KIND_WIDTH[kind] : undefined;
  return spec && "min" in spec ? spec.min : undefined;
}

const NUMERIC_VALUE_KINDS: ReadonlySet<ValueKind> = new Set(["quantity", "money", "percent", "number"]);

/** 数字类值类型(数量 / 金额 / 百分比 / 数字):编辑器文字右对齐、粘贴按数字收。唯一的数字类清单。 */
export function isNumericValueKind(kind: ValueKind | undefined): boolean {
  return kind !== undefined && NUMERIC_VALUE_KINDS.has(kind);
}
