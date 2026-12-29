/**
 * 图表坐标轴 / 不完整月份的纯函数(无图表库、无 React 依赖,服务端可直接 import)。
 *
 * 约定:
 * - 刻度文字要短,轴宽才不会被截断:`compact` 万 / 亿(英文 K / M / B)默认 0 位小数,
 *   只有换算后 < 10 且除不尽(1.5万)才留 1 位,避免相邻刻度显示成同一个数;
 * - 一根轴只能用一个单位:`axisMoneyTicks` 按整轴最大值选一次单位,不混排「5,000」与「1万」;
 * - 当月数据只到「截至今日」,画成实线会出现断崖,所以拆成实线 + 虚线(或直接丢掉)。
 * - 负号与 `format.ts` 一致,用真正的减号 `−`;无法解析(NaN / Infinity)返回空串,让图表库自己跳过该刻度。
 */
import { EN_MONTHS_SHORT } from "./calendar-names";
import { roundDecimal } from "./decimal-round";
import { MINUS_SIGN, clampDecimals, formatNumber } from "./format";
import { isChineseLocale } from "./label-locale";

export type AxisMoneyMode = "compact" | "wan";

export interface AxisTickOptions {
  /** 默认 `zh-CN`;以 `zh` 开头用 万 / 亿,其余用 K / M / B。 */
  locale?: string;
  /** `compact`(默认)按量级自动选单位;`wan` 永远以「万」为单位(英文 `k`)。 */
  mode?: AxisMoneyMode;
  /** 小数位上限:`wan` 默认 2(去尾零);`compact` 默认 1;`axisMoneyTicks` 默认 2。 */
  maxDecimals?: number;
}

const DEFAULT_LOCALE = "zh-CN";

interface Unit {
  size: number;
  label: string;
}

const ZH_UNITS: readonly Unit[] = [
  { size: 1e4, label: "万" },
  { size: 1e8, label: "亿" },
];
const LATIN_UNITS: readonly Unit[] = [
  { size: 1e3, label: "K" },
  { size: 1e6, label: "M" },
  { size: 1e9, label: "B" },
];

function unitsFor(locale: string): readonly Unit[] {
  return isChineseLocale(locale) ? ZH_UNITS : LATIN_UNITS;
}

/** 十进制四舍五入,与表格 / 金额格式同一入口(`decimal-round`)。 */
const roundTo = roundDecimal;

function withSign(negative: boolean, text: string): string {
  return negative ? `${MINUS_SIGN}${text}` : text;
}

function plainInteger(value: number, locale: string): string {
  return formatNumber(value, { maxDecimals: 0, locale });
}

/** 千分位整数刻度(计数轴):`formatAxisInteger(12345)` → `12,345`;无法解析返回空串。 */
export function formatAxisInteger(value: number, locale: string = DEFAULT_LOCALE): string {
  if (!Number.isFinite(value)) return "";
  return formatNumber(value, { decimals: 0, locale });
}

/** 计数轴直接展开到 `YAxis`:不出现 0.5 个客户,刻度数固定便于对齐。 */
export const AXIS_INTEGER = { allowDecimals: false, tickCount: 5 } as const;

interface Scaled {
  rounded: number;
  decimals: number;
}

/** compact 的小数规则:换算后 < 10 且除不尽才留小数(最多 `cap` 位)。 */
function scaleCompact(abs: number, unit: Unit, cap: number): Scaled {
  const scaled = abs / unit.size;
  const decimals = scaled < 10 && !Number.isInteger(scaled) ? cap : 0;
  return { rounded: roundTo(scaled, decimals), decimals };
}

/**
 * 选单位:先看「舍入成整数后」够不够最小单位(9999.6 显示为 1万,不是 10,000),
 * 再看舍入后够到下一档(9999.6万 → 1亿)就进位,避免出现「10000万」。不足最小单位返回 null。
 */
function resolveUnit(abs: number, units: readonly Unit[], cap: number): { unit: Unit; scaled: Scaled } | null {
  if (roundTo(abs, 0) < units[0].size) return null;
  let index = 0;
  for (let i = 0; i < units.length; i += 1) {
    if (abs >= units[i].size) index = i;
  }
  let scaled = scaleCompact(abs, units[index], cap);
  while (index < units.length - 1 && scaled.rounded >= units[index + 1].size / units[index].size) {
    index += 1;
    scaled = scaleCompact(abs, units[index], cap);
  }
  return { unit: units[index], scaled };
}

function formatCompact(value: number, locale: string, cap: number): string {
  const picked = resolveUnit(Math.abs(value), unitsFor(locale), cap);
  // 不足最小单位(8,600 < 1万)保持整数。
  if (!picked) return plainInteger(value, locale);
  const text = formatNumber(picked.scaled.rounded, { maxDecimals: picked.scaled.decimals, locale });
  return withSign(value < 0, `${text}${picked.unit.label}`);
}

function formatWan(value: number, locale: string, maxDecimals: number): string {
  const unit: Unit = isChineseLocale(locale) ? { size: 1e4, label: "万" } : { size: 1e3, label: "k" };
  const decimals = clampDecimals(maxDecimals);
  const rounded = roundTo(Math.abs(value), decimals, -Math.round(Math.log10(unit.size)));
  if (rounded === 0) return "0";
  return withSign(value < 0, `${formatNumber(rounded, { maxDecimals: decimals, locale })}${unit.label}`);
}

/**
 * 坐标轴金额刻度。
 * - `compact`:`8600` → `8,600`,`1_286_000` → `129万`,`15_000` → `1.5万`,`120_000_000` → `1.2亿`(英文 `1.3M`);
 * - `wan`:永远 ÷10000 并去尾零,`2500` → `0.25万`(英文 `2.5k`),`0` → `0`。
 */
export function formatAxisMoney(value: number, options: AxisTickOptions = {}): string {
  if (!Number.isFinite(value)) return "";
  const locale = options.locale ?? DEFAULT_LOCALE;
  if (options.mode === "wan") return formatWan(value, locale, options.maxDecimals ?? 2);
  return formatCompact(value, locale, clampDecimals(options.maxDecimals ?? 1));
}

/** 能把 `scaled` 精确表示出来的最少小数位(不超过 `cap`),保证 0.25 / 0.5 / 0.75 这类刻度互不相同。 */
function exactDecimals(scaled: number, cap: number): number {
  for (let d = 0; d < cap; d += 1) {
    if (Math.abs(roundTo(scaled, d) - scaled) < 1e-9) return d;
  }
  return cap;
}

/** 相邻刻度的最小间距;不足两个不同值时退回最大绝对值(单个值按自身精度显示)。 */
function smallestStep(finite: readonly number[]): number {
  const sorted = [...finite].sort((a, b) => a - b);
  let step = Number.POSITIVE_INFINITY;
  for (let i = 1; i < sorted.length; i += 1) {
    const gap = sorted[i] - sorted[i - 1];
    if (gap > 0 && gap < step) step = gap;
  }
  return Number.isFinite(step) ? step : finite.reduce((acc, v) => Math.max(acc, Math.abs(v)), 0);
}

function fixedUnitFormatter(unit: Unit, locale: string, decimals: number): (value: number) => string {
  return (value) => {
    if (!Number.isFinite(value)) return "";
    const rounded = roundTo(Math.abs(value), decimals, -Math.round(Math.log10(unit.size)));
    if (rounded === 0) return "0";
    return withSign(value < 0, `${formatNumber(rounded, { maxDecimals: decimals, locale })}${unit.label}`);
  };
}

/**
 * 整根轴共用一个单位的刻度格式化器。**请传刻度值(或轴的 domain 两端),不要只传数据**:
 * recharts 会把轴向上取整(数据最大 9,500万 → 轴到 1亿),单位要按轴上真正出现的最大值选。
 *
 * - 单位按最大绝对值选一次,并与 `formatAxisMoney` 同一套进位规则(9,999.6万 → 亿);
 *   最大值不到最小单位 → 全部整数,刻度间不会混排「5,000」与「1万」;
 * - 小数位按相邻刻度的最小间距一次定好(上限 `maxDecimals`,默认 2):间距 0.25万 → 两位,
 *   所以 62,500 一档的 0–25万 轴显示 6.25万 / 12.5万 / 18.75万 / 25万,大于 10 单位的刻度也不会被舍成整数。
 */
export function axisMoneyTicks(values: readonly number[], options: AxisTickOptions = {}): (value: number) => string {
  const locale = options.locale ?? DEFAULT_LOCALE;
  if (options.mode === "wan") return (value) => formatAxisMoney(value, { ...options, mode: "wan" });
  const cap = clampDecimals(options.maxDecimals ?? 2);
  const finite = values.filter((v) => Number.isFinite(v));
  const max = finite.reduce((acc, v) => Math.max(acc, Math.abs(v)), 0);
  const picked = resolveUnit(max, unitsFor(locale), cap);
  if (!picked) return (value) => (Number.isFinite(value) ? plainInteger(value, locale) : "");
  const decimals = exactDecimals(smallestStep(finite) / picked.unit.size, cap);
  return fixedUnitFormatter(picked.unit, locale, decimals);
}

const MONTH_PREFIX = /^(\d{4})-(0[1-9]|1[0-2])/;

/** `month`(`YYYY-MM`)是否就是 `asOf`(`YYYY-MM-DD` / ISO 时间 / `YYYY-MM`)所在月 —— 同月即「截至今日」的不完整月。 */
export function isPartialMonth(month: string | null | undefined, asOf: string | null | undefined): boolean {
  if (!month || !asOf) return false;
  const a = MONTH_PREFIX.exec(month);
  const b = MONTH_PREFIX.exec(asOf);
  return a !== null && b !== null && a[0] === b[0];
}

/** `YYYY-MM` → 中文「10月」/ 其余「Oct」;无法解析时原样返回。 */
export function shortMonth(month: string, locale: string = DEFAULT_LOCALE): string {
  const match = MONTH_PREFIX.exec(month);
  if (!match) return month;
  const index = Number(match[2]);
  return isChineseLocale(locale) ? `${index}月` : (EN_MONTHS_SHORT[index - 1] ?? month);
}

/** `dash` 当月画虚线(默认) · `drop` 直接去掉当月 · `keep` 不特殊处理。 */
export type PartialMonthMode = "dash" | "drop" | "keep";

export interface PartialPoint<T> {
  source: T;
  /** 实线段取值;当月虚线点为 null。 */
  solid: number | null;
  /** 虚线段取值:当月点,加上与之相连的前一个实线点(让虚线接得上)。 */
  partial: number | null;
}

export interface SplitPartialOptions<T> {
  value: (row: T) => number | null;
  isPartial: (row: T) => boolean;
  mode?: PartialMonthMode;
}

function finiteOrNull(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null;
}

/** 当月点只有前一点有值才画得出线段;孤立的当月点保持实线,免得整条线消失。 */
function dashedFlags<T>(data: readonly T[], values: readonly (number | null)[], isPartial: (row: T) => boolean): boolean[] {
  return data.map((row, index) => values[index] !== null && index > 0 && values[index - 1] !== null && isPartial(row));
}

/**
 * 把序列拆成实线 / 虚线两列(recharts 里各画一条 `Line`)。
 * `hasPartial` 表示确实画出了虚线段,宿主据此决定是否显示「截至今日」标注。
 */
export function splitPartialSeries<T>(
  data: readonly T[],
  options: SplitPartialOptions<T>,
): { points: PartialPoint<T>[]; hasPartial: boolean } {
  const mode = options.mode ?? "dash";
  const rows = mode === "drop" ? data.filter((row) => !options.isPartial(row)) : data;
  const values = rows.map((row) => finiteOrNull(options.value(row)));
  const dashed = mode === "dash" ? dashedFlags(rows, values, options.isPartial) : rows.map(() => false);
  const points = rows.map((source, index) => {
    const value = values[index] ?? null;
    const connects = !dashed[index] && dashed[index + 1] === true;
    return {
      source,
      solid: dashed[index] ? null : value,
      partial: dashed[index] || connects ? value : null,
    };
  });
  return { points, hasPartial: dashed.some(Boolean) };
}
