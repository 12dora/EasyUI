/**
 * 表格数据 → CSV 文本(纯函数,无 React / DOM,服务端也可用)。
 * RFC 4180:字段含分隔符、双引号、换行时加双引号并把 `"` 写成 `""`,记录之间用 CRLF,末行不加换行。
 * 公式注入防护(OWASP CSV Injection):文本以 `= + - @ \t \r` 开头时前置 `'`,Excel / Sheets 不会把它当公式执行。
 */

export interface CsvColumn<T> {
  header: string;
  /** 取值:行上的键,或访问函数。 */
  value: keyof T | ((row: T) => unknown);
  /**
   * 声明为数值列:形如 `-12.5` / `+3` / `1e3` 的字符串保持数值原样(不加 `'`),Excel 里仍是数字。
   * 数值列里不是数字的文本(如 `-cmd|...`)照样被防护。
   */
  numeric?: boolean;
}

export interface CsvOptions {
  /** 在开头写 UTF-8 BOM(`﻿`),Excel 直接双击打开中文不乱码。默认 true;交给程序解析的文本传 false。 */
  bom?: boolean;
  /** 是否输出表头行,默认 true。 */
  header?: boolean;
  /** 字段分隔符,单个字符,默认 `,`(部分地区的 Excel 期望 `;`)。 */
  delimiter?: string;
}

const UTF8_BOM = "﻿";
const CRLF = "\r\n";
const FORMULA_LEAD = /^[=+\-@\t\r]/;
const NUMERIC_TEXT = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

function plainText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  if (typeof value === "object") return JSON.stringify(value) ?? "";
  return String(value);
}

/** 数值类型的 `String()` 只会是数字字面量,无法夹带公式,因此不加前缀。 */
function isTypedNumber(value: unknown): boolean {
  return (typeof value === "number" && Number.isFinite(value)) || typeof value === "bigint";
}

function neutralize(text: string, value: unknown, numeric: boolean): string {
  if (!FORMULA_LEAD.test(text)) return text;
  if (isTypedNumber(value)) return text;
  if (numeric && NUMERIC_TEXT.test(text.trim())) return text;
  return `'${text}`;
}

function quote(text: string, delimiter: string): string {
  const needsQuote = text.includes('"') || text.includes(delimiter) || text.includes("\n") || text.includes("\r");
  return needsQuote ? `"${text.replace(/"/g, '""')}"` : text;
}

function cellOf<T>(row: T, column: CsvColumn<T>, delimiter: string): string {
  const raw = typeof column.value === "function" ? column.value(row) : (row as Record<keyof T, unknown>)[column.value];
  const value = typeof raw === "number" && !Number.isFinite(raw) ? "" : raw;
  return quote(neutralize(plainText(value), value, column.numeric === true), delimiter);
}

function assertDelimiter(delimiter: string): void {
  if (delimiter.length !== 1 || delimiter === '"' || delimiter === "\n" || delimiter === "\r") {
    throw new RangeError("rowsToCsv: delimiter must be a single character other than a quote or a line break");
  }
}

/** 把行按列定义写成 CSV 文本。列顺序即输出顺序;`null` / `undefined` / `NaN` 输出空字段,`Date` 输出 ISO 时间。 */
export function rowsToCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[], options: CsvOptions = {}): string {
  const { bom = true, header = true, delimiter = "," } = options;
  assertDelimiter(delimiter);
  const lines: string[] = [];
  if (header) lines.push(columns.map((column) => quote(neutralize(column.header, column.header, false), delimiter)).join(delimiter));
  for (const row of rows) lines.push(columns.map((column) => cellOf(row, column, delimiter)).join(delimiter));
  return (bom ? UTF8_BOM : "") + lines.join(CRLF);
}
