import type { InputNumberProps } from "antd/es/input-number";

import type { ValueKind } from "../value-kind";

/**
 * `FieldInputNumber` 的数值类别预设。类别名取自共用的值类型(`value-kind.ts` 的 `ValueKind`,与表格列 / 明细单元格同一套),只取数字类的三种。
 *
 * - `money`:后缀缺省「元」(给 `currency` 用它,如「美元」),小数位 2,千分位,数值右对齐;
 * - `quantity`:后缀取 `unit`(千克 / 吨 / 件…),千分位,右对齐,小数位由宿主 `precision` 定;
 * - `percent`:后缀「%」,右对齐。
 */
export type FieldNumberKind = Extract<ValueKind, "money" | "quantity" | "percent">;

export interface NumberKindOptions {
  currency?: string;
  unit?: string;
}

export interface NumberKindPreset {
  /** 千分位显示 / 解析。 */
  grouped: boolean;
  /** 预设小数位(宿主显式 `precision` 优先)。 */
  precision?: number;
  suffix?: string;
  className?: string;
}

const RIGHT_ALIGN = "[&_input]:text-right";

/** 整数部分每 3 位加千分位逗号;小数部分(含输入中的「1.」)原样保留。 */
export function groupDigits(value: string | number): string {
  const text = String(value);
  const dot = text.indexOf(".");
  const integer = dot < 0 ? text : text.slice(0, dot);
  const rest = dot < 0 ? "" : text.slice(dot);
  return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${rest}`;
}

/** 补足 / 截到 `precision` 位小数(rc-input-number 给了 `formatter` 就不再自己补位,这里补)。 */
function fixedTo(text: string, precision: number): string {
  const number = Number(text);
  return Number.isFinite(number) ? number.toFixed(precision) : text;
}

/** 千分位的 `formatter` / `parser`;输入过程中(`userTyping`)原样显示键入的文字,只加逗号。 */
export function groupedProps(precision: number | undefined): Partial<InputNumberProps> {
  return {
    formatter: (value, info) => {
      if (value === undefined || value === "") return "";
      const text = String(value);
      return groupDigits(info.userTyping || precision === undefined ? text : fixedTo(text, precision));
    },
    parser: (text) => (text ?? "").replace(/,/g, ""),
  };
}

const EMPTY: NumberKindPreset = { grouped: false };

/** 某个类别的预设;没有 `kind` 时不加任何东西。 */
export function numberKindProps(kind: FieldNumberKind | undefined, options: NumberKindOptions): NumberKindPreset {
  if (kind === "money") return { grouped: true, precision: 2, suffix: options.currency ?? options.unit ?? "元", className: RIGHT_ALIGN };
  if (kind === "quantity") return { grouped: true, suffix: options.unit, className: RIGHT_ALIGN };
  if (kind === "percent") return { grouped: false, suffix: options.unit ?? "%", className: RIGHT_ALIGN };
  return EMPTY;
}
