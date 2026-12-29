"use client";

/**
 * 值列预设:日期 / 金额 / 数量 / 数值(整数 · 小数 · 百分比)。约定见 `column-presets.tsx` 头注释。
 *
 * 单独成文件:只依赖格式化、`<Money>` 与列骨架,宿主只要这几种列时经 `@easy-enterprise/ui/table/value-columns`
 * 引入,不加载表格组件与指标 / 状态 / 人员列的依赖。
 */

import type { ReactNode } from "react";

import { roundDecimal } from "../decimal-round";
import { formatDate, formatDateTime, type DateInput } from "../format-date";
import { formatNumber, formatPercent, resolveMoneyDecimals, toFiniteNumber, type MoneyDecimals, type NumericInput, type ReadableWeightFrom } from "../format";
import { Money } from "../primitives/money";
import { Quantity } from "../primitives/quantity";
import { COLUMN_WIDTH, base, placeholder, resolveRow, type EmptyPolicy } from "./column-preset-base";
import type { ColumnKind, MobileColumn } from "./table-columns";

/* ------------------------------------------------------------------ date */

export interface DateColumnOptions<T> {
  pick: (row: T) => DateInput;
  /** "day" → 2026-10-17(缺省);"datetime" → 2026-10-17 14:05。 */
  precision?: "day" | "datetime";
  /** 业务时区,缺省 Asia/Shanghai。 */
  timeZone?: string;
  width?: number;
  /** 仅手机卡片:"hide"(缺省)空值整行丢掉,"show" 保留。桌面永远显示占位。 */
  empty?: EmptyPolicy;
  /** 空值占位文字,缺省「—」。 */
  fallback?: string;
}

/** 日期列:不换行、等宽数字;不带区间筛选(那是 `dateRangeColumn` 的事)。 */
export function dateColumn<T>(column: MobileColumn<T>, options: DateColumnOptions<T>): MobileColumn<T> {
  const { pick, precision = "day", timeZone, empty, fallback } = options;
  const kind: ColumnKind = precision === "datetime" ? "datetime" : "date";
  const format = precision === "datetime" ? formatDateTime : formatDate;
  return {
    ...base(column, kind, options.width ?? COLUMN_WIDTH[kind], empty),
    render: (_value: unknown, row: T) => {
      // fallback 传空串:解析失败时得到 "",据此判空,不依赖占位文案本身。
      const text = format(pick(row), { timeZone, fallback: "" });
      if (!text) return placeholder(fallback);
      return (
        <span data-part="date-cell" className="whitespace-nowrap tabular-nums">
          {text}
        </span>
      );
    },
  };
}

/* ----------------------------------------------------------------- money */

export interface MoneyColumnOptions<T> {
  pick: (row: T) => NumericInput;
  /** 币种代码,或按行取(多币种表)。缺省不带币种符号。 */
  currency?: string | ((row: T) => string | undefined);
  /** 万 / 亿紧凑显示(完整金额进 title)。表格缺省 false。 */
  compact?: boolean;
  /** 小数位:固定值,或 `(row, currency, value) => number`(按行 / 币种 / 数值,如单价 USD 4 位)。 */
  decimals?: number | ((row: T, currency: string | undefined, value: number) => number);
  /** 计价单位(如 `/kg`),淡色小字接在金额后;可按行取。0 按占位显示时不带单位。 */
  unit?: ReactNode | ((row: T) => ReactNode);
  /** 0 的显示:缺省 `"show"`(0.00);`"fallback"` 时 0 显示空值占位。null / 无法解析始终是占位。 */
  zero?: "show" | "fallback";
  width?: number;
  /** 仅手机卡片:"hide"(缺省)空值整行丢掉,"show" 保留。桌面永远显示占位。 */
  empty?: EmptyPolicy;
  /** 空值占位文字,缺省「—」。 */
  fallback?: string;
  /** 单元格的主显示口径:默认 `"exact"`;`"readable"` 时主文为万 / 亿,次要为精确值。 */
  primary?: "exact" | "readable";
  /** 合计格的主显示口径;不传则跟随单元格的 `primary`。 */
  totalPrimary?: "exact" | "readable";
  /** 单元格的万 / 亿换算(`<Money readable>`):长列表用 `"title"`;单价列不用。缺省不加。 */
  readable?: "below" | "title" | "inline";
  /** 合计格的万 / 亿换算,合计一般用 `"below"`。缺省不加。 */
  totalReadable?: "below" | "title" | "inline";
}

/** 金额列:右对齐、等宽数字、不换行,渲染 `<Money>`。 */
export function moneyColumn<T>(column: MobileColumn<T>, options: MoneyColumnOptions<T>): MobileColumn<T> {
  const { pick, compact, empty, fallback } = options;
  const zero = options.zero ?? "show";
  return {
    ...base(column, "money", options.width ?? COLUMN_WIDTH.money, empty),
    align: "right",
    ...moneyAggregate(options),
    render: (_value: unknown, row: T) => {
      const value = pick(row);
      const currency = resolveRow<T, string | undefined>(options.currency, row);
      const decimals = moneyDecimalsOf(options.decimals, row);
      // 缺省 0 照常渲染;zero="fallback" 时 0 走空值占位,卡片是否露出由 emptyValue 决定。
      if (isEmptyMoney(value, decimals, currency, zero)) return placeholder(fallback);
      const unit = resolveRow<T, ReactNode>(options.unit, row);
      return <Money value={value} currency={currency} compact={compact} decimals={decimals} unit={unit} primary={options.primary} readable={options.readable} />;
    },
  };
}

/**
 * 合计要用的三样:取值、币种(`currency` 给了函数才分币种)、格式化(单元格同一个 `<Money>`)。
 * `decimals` 给了函数是按行的精度(外币单价一类),合计没有行可绑,退回缺省 2 位。
 */
function moneyAggregate<T>(options: MoneyColumnOptions<T>): Pick<MobileColumn<T>, "aggregateValue" | "aggregateCurrency" | "formatTotal"> {
  const { currency, compact, decimals, unit, totalReadable } = options;
  const totalPrimary = options.totalPrimary ?? options.primary;
  const fixed = typeof decimals === "number" ? decimals : undefined;
  return {
    aggregateValue: options.pick,
    ...(typeof currency === "function" ? { aggregateCurrency: currency } : {}),
    formatTotal: (total, code) => (
      <Money
        value={total}
        currency={code ?? (typeof currency === "string" ? currency : undefined)}
        compact={compact}
        decimals={fixed}
        unit={typeof unit === "function" ? undefined : unit}
        primary={totalPrimary}
        readable={totalReadable}
      />
    ),
  };
}

/** 列的 `decimals` → `<Money decimals>`:函数绑定当前行,转成 `MoneyDecimals`。 */
function moneyDecimalsOf<T>(source: MoneyColumnOptions<T>["decimals"], row: T): MoneyDecimals | undefined {
  if (typeof source !== "function") return source;
  return (currency, value) => source(row, currency, value);
}

/** 无法解析,或(zero="fallback" 时)按显示精度四舍五入后为 0。 */
function isEmptyMoney(value: NumericInput, decimals: MoneyDecimals | undefined, currency: string | undefined, zero: "show" | "fallback"): boolean {
  const n = toFiniteNumber(value);
  if (n === null) return true;
  return zero === "fallback" && roundDecimal(n, resolveMoneyDecimals(decimals, currency, n)) === 0;
}

/* -------------------------------------------------------------- quantity */

export interface QuantityColumnOptions<T> {
  pick: (row: T) => NumericInput;
  /** 最多几位小数,缺省按 `formatQuantity`(3 位,只写有效小数)。 */
  decimals?: number;
  /** 单位(吨 / 件),作为淡色小字接在数字后;可按行取。 */
  unit?: string | ((row: T) => string | undefined);
  /**
   * 显示值是重量时给出**显示出来**的单位(`"kg"` / `"t"`),吨 / 万吨提示才可能出现;可按行取(混合单位的表按行判断,
   * 不是重量的行返回 undefined)。不给 = 永远没有提示(件数 / 体积 / 里程 / 百分比列不要传)。合计只认定值,按行取的不出提示。
   */
  weight?: ReadableWeightFrom | ((row: T) => ReadableWeightFrom | undefined);
  /** 单元格的主显示口径:默认 `"exact"`;`"readable"` 时主文为吨 / 万吨,次要为精确值。 */
  primary?: "exact" | "readable";
  /** 合计格的主显示口径;不传则跟随单元格的 `primary`。 */
  totalPrimary?: "exact" | "readable";
  /** 单元格的吨 / 万吨换算(`<Quantity readable>`,需 `weight`):长列表用 `"title"`。缺省不加。 */
  readable?: "below" | "title" | "inline";
  /** 合计格的吨 / 万吨换算,合计一般用 `"below"`。缺省不加。 */
  totalReadable?: "below" | "title" | "inline";
  width?: number;
  /** 仅手机卡片:"hide"(缺省)空值整行丢掉,"show" 保留。桌面永远显示占位。 */
  empty?: EmptyPolicy;
  fallback?: string;
}

/** 数量列:右对齐、等宽数字,单位是数字后的小字。0 是真实数量,照常显示。 */
export function quantityColumn<T>(column: MobileColumn<T>, options: QuantityColumnOptions<T>): MobileColumn<T> {
  const { pick, decimals, empty, fallback } = options;
  const cell = (
    value: NumericInput,
    cfg: { unit?: string; weight?: ReadableWeightFrom; primary?: "exact" | "readable"; readable?: "below" | "title" | "inline" },
  ): ReactNode =>
    toFiniteNumber(value) === null ? (
      placeholder(fallback)
    ) : (
      <Quantity value={value} decimals={decimals} unit={cfg.unit} weight={cfg.weight} primary={cfg.primary} readable={cfg.readable} />
    );
  return {
    ...base(column, "quantity", options.width ?? COLUMN_WIDTH.quantity, empty),
    align: "right",
    aggregateValue: pick,
    formatTotal: (total) => {
      // 按行单位的列合计不带单位(各行单位可能不同),不附注换算;单位固定或整列无单位时照常附注
      const unit = typeof options.unit === "string" ? options.unit : undefined;
      const weight = typeof options.unit === "function" || typeof options.weight === "function" ? undefined : options.weight;
      return cell(total, { unit, weight, primary: options.totalPrimary ?? options.primary, readable: options.totalReadable });
    },
    render: (_value: unknown, row: T) =>
      cell(pick(row), {
        unit: resolveRow<T, string | undefined>(options.unit, row),
        weight: resolveRow<T, ReadableWeightFrom | undefined>(options.weight, row),
        primary: options.primary,
        readable: options.readable,
      }),
  };
}

/* --------------------------------------------------------------- numeric */

/** `"integer"` 0 位;`"number"` 固定小数位(缺省 2);`"percent"` 输入是比值(`0.123` → `12.3%`)。 */
export type NumericColumnFormat = "integer" | "number" | "percent";

export interface NumericColumnOptions<T> {
  pick: (row: T) => NumericInput;
  /** 缺省 `"number"`。金额不走这里,用 `moneyColumn`。 */
  format?: NumericColumnFormat;
  /** 小数位:integer 0、number 2、percent 1。 */
  decimals?: number;
  /** 正数前加 `+`(涨跌幅 / 差值);0 不带符号。三种格式都生效。 */
  signed?: boolean;
  /** 单位,淡色小字接在数字后;可按行取(同 `moneyColumn`)。 */
  unit?: ReactNode | ((row: T) => ReactNode);
  width?: number;
  /** 仅手机卡片:"hide"(缺省)空值整行丢掉,"show" 保留。桌面永远显示占位。 */
  empty?: EmptyPolicy;
  fallback?: string;
}

function formatNumeric(value: NumericInput, format: NumericColumnFormat, options: { decimals?: number; signed?: boolean }): string {
  if (format === "percent") return formatPercent(value, options);
  const text = formatNumber(value, { decimals: options.decimals ?? (format === "integer" ? 0 : 2) });
  return options.signed && /^[1-9]|^0[.,]\d*[1-9]/.test(text) ? `+${text}` : text;
}

/** 数值列(整数 / 小数 / 百分比):右对齐、等宽数字;0 是真实值,照常显示。 */
export function numericColumn<T>(column: MobileColumn<T>, options: NumericColumnOptions<T>): MobileColumn<T> {
  const { pick, format = "number", decimals, signed, empty, fallback } = options;
  const kind: ColumnKind = format === "percent" ? "percent" : "number";
  return {
    ...base(column, kind, options.width ?? COLUMN_WIDTH[kind], empty),
    align: "right",
    ...numericAggregate(options, format),
    render: (_value: unknown, row: T) => {
      const value = pick(row);
      if (toFiniteNumber(value) === null) return placeholder(fallback);
      return numericCell(value, format, { decimals, signed }, resolveRow<T, ReactNode>(options.unit, row));
    },
  };
}

/** 合计的取值与格式化;比值(百分比)相加没有意义,不写。 */
function numericAggregate<T>(options: NumericColumnOptions<T>, format: NumericColumnFormat): Pick<MobileColumn<T>, "aggregateValue" | "formatTotal"> {
  if (format === "percent") return {};
  const { decimals, signed, unit } = options;
  return {
    aggregateValue: options.pick,
    formatTotal: (total) => numericCell(total, format, { decimals, signed }, typeof unit === "function" ? undefined : unit),
  };
}

/** 数值单元格(行与合计共用):数字 + 淡色小字单位。 */
function numericCell(value: NumericInput, format: NumericColumnFormat, shape: { decimals?: number; signed?: boolean }, unit: ReactNode): ReactNode {
  return (
    <span data-part="numeric-cell" className="whitespace-nowrap tabular-nums">
      <span data-part="numeric-value">{formatNumeric(value, format, shape)}</span>
      {unit ? (
        <span data-part="numeric-unit" className="ml-1 text-caption text-ink-faint">
          {unit}
        </span>
      ) : null}
    </span>
  );
}
