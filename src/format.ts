/**
 * EasyUI — 数字格式化(纯函数)
 *
 * 后端金额 / 数量常以十进制字符串下发("1234.5000"),这里统一接受 `number | string`。
 * 约定:
 * - 负号一律用真正的减号 `−`(U+2212),不用连字符 `-` —— 等宽数字列里两者宽度不同,
 *   连字符会让负数整列错位;
 * - 先按目标位数四舍五入再判断正负:`-0.001` 保留两位是 `0.00`,不是 `−0.00`;
 * - `compact`:中文环境用 万 / 亿,其余用 K / M / B(单位是格式规则的一部分,不是界面文案);
 * - 解析失败(空串、NaN、Infinity、null)返回 `fallback`(默认 `—`)。
 */

import { UNIT_SEPARATOR, roundDecimal } from "./decimal-round";
import { isChineseLocale, uiLocaleOf, type UiLocale } from "./label-locale";

export type NumericInput = number | string | null | undefined;

/** 真正的减号(U+2212)。 */
export const MINUS_SIGN = "−";

const DEFAULT_LOCALE = "zh-CN";
const DEFAULT_FALLBACK = "—";
/** 只认普通十进制:可选符号、数字、至多一个小数点、可选指数。`Number()` 会接受的
    `0x10` / `0b1` / `Infinity` 一律拒绝 —— 后端不会这样下发,出现了就是脏数据。 */
const DECIMAL_STRING = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

/** 小数位收进 0–20(`toFixed` / Intl 的合法范围);非有限值按 0。 */
export function clampDecimals(decimals: number): number {
  if (!Number.isFinite(decimals)) return 0;
  return Math.min(20, Math.max(0, Math.trunc(decimals)));
}

/** 把 `number | string` 解析成有限数;字符串里的千分位逗号与空白会被去掉。 */
export function toFiniteNumber(value: NumericInput): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[,\s]/g, "").replace(MINUS_SIGN, "-");
  if (!DECIMAL_STRING.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/** 十进制四舍五入,见 `decimal-round`(库里唯一的舍入入口)。 */
const roundTo = roundDecimal;

interface Signed {
  negative: boolean;
  abs: number;
}

/** 按 `decimals` 四舍五入(`shift` 见 `roundTo`)后拆出符号;舍入成 0 的负数视为 0。 */
function splitSign(value: number, decimals: number, shift = 0): Signed {
  const abs = roundTo(Math.abs(value), decimals, shift);
  return { negative: value < 0 && abs !== 0, abs };
}

const formatterCache = new Map<string, Intl.NumberFormat>();

/** 数字格式的全部输入:缓存键由这些值直接拼出(不序列化选项对象)。 */
interface FormatterSpec {
  readonly style?: "currency" | "percent";
  readonly currency?: string;
  readonly min?: number;
  readonly max?: number;
}

function formatterOptions({ style, currency, min, max }: FormatterSpec): Intl.NumberFormatOptions {
  const options: Intl.NumberFormatOptions = {};
  if (style) options.style = style;
  if (currency !== undefined) {
    options.currency = currency;
    options.currencyDisplay = "narrowSymbol";
  }
  if (min !== undefined) options.minimumFractionDigits = min;
  if (max !== undefined) options.maximumFractionDigits = max;
  return options;
}

function formatter(locale: string, spec: FormatterSpec): Intl.NumberFormat {
  const key = `${locale}|${spec.style ?? ""}|${spec.currency ?? ""}|${spec.min ?? ""}|${spec.max ?? ""}`;
  let cached = formatterCache.get(key);
  if (!cached) {
    cached = new Intl.NumberFormat(locale, formatterOptions(spec));
    formatterCache.set(key, cached);
  }
  return cached;
}

function withSign(negative: boolean, text: string): string {
  return negative ? `${MINUS_SIGN}${text}` : text;
}

export interface FormatNumberOptions {
  /** 固定小数位(补零)。不传时最多保留 `maxDecimals` 位、不补零。 */
  decimals?: number;
  /** `decimals` 未给时的最多小数位,默认 2。 */
  maxDecimals?: number;
  locale?: string;
  /** 无法解析时的占位,默认 `—`。 */
  fallback?: string;
}

/** 千分位数字:`formatNumber(-1234.5)` → `−1,234.5`。 */
export function formatNumber(value: NumericInput, options: FormatNumberOptions = {}): string {
  const n = toFiniteNumber(value);
  if (n === null) return options.fallback ?? DEFAULT_FALLBACK;
  const max = clampDecimals(options.decimals ?? options.maxDecimals ?? 2);
  const min = options.decimals === undefined ? 0 : max;
  const { negative, abs } = splitSign(n, max);
  return withSign(negative, formatter(options.locale ?? DEFAULT_LOCALE, { min, max }).format(abs));
}

type CompactUnit = readonly [number, string];

const ZH_UNITS: readonly CompactUnit[] = [
  [1e8, "亿"],
  [1e4, "万"],
];
const LATIN_UNITS: readonly CompactUnit[] = [
  [1e9, "B"],
  [1e6, "M"],
  [1e3, "K"],
];

function compactUnitsFor(locale: string): readonly CompactUnit[] {
  return isChineseLocale(locale) ? ZH_UNITS : LATIN_UNITS;
}

/**
 * 选出舍入后不小于 1 的最大单位 —— 99,999,999 按两位小数是 `1.00亿`,不是 `10000.00万`。
 * 不足最小单位时返回 null(按普通数字显示)。`abs` 是原值的绝对值,只在单位精度上舍入一次
 * (先按元舍再按万舍会把 10,049.995 进成 1.01万);`rounded` 是按元舍入后的值,只用来判断够不够最小单位。
 */
function pickCompactUnit(magnitude: { abs: number; rounded: number }, decimals: number, locale: string): { scaled: number; unit: string } | null {
  const units = compactUnitsFor(locale);
  // 不足最小单位(8,500 < 1万)按普通数字显示;否则舍入会把 0.85 万进成「1万」。
  if (magnitude.rounded < units[units.length - 1][0]) return null;
  for (const [size, unit] of units) {
    const scaled = roundTo(magnitude.abs, decimals, -Math.round(Math.log10(size)));
    if (scaled >= 1) return { scaled, unit };
  }
  return null;
}

/** 货币符号在数字前后的部分(如 `¥` / `CN¥` / ` €`),用于给紧凑数字套上货币外壳。 */
function currencyAffixes(locale: string, currency: string): { prefix: string; suffix: string } {
  const parts = formatter(locale, { style: "currency", currency }).formatToParts(1);
  const first = parts.findIndex((part) => part.type === "integer");
  let last = first;
  parts.forEach((part, index) => {
    if (part.type === "integer" || part.type === "fraction" || part.type === "decimal") last = index;
  });
  const join = (slice: Intl.NumberFormatPart[]) => slice.map((part) => part.value).join("");
  return { prefix: join(parts.slice(0, first)), suffix: join(parts.slice(last + 1)) };
}

/** 金额小数位:固定数字,或按币种与数值决定(如外币单价 3–4 位)。 */
export type MoneyDecimals = number | ((currency: string | undefined, value: number) => number);

/** 解析金额小数位(已夹紧);`formatMoney` 与 `<Money>` 共用这一条路径。 */
export function resolveMoneyDecimals(decimals: MoneyDecimals | undefined, currency: string | undefined, value: number): number {
  const raw = typeof decimals === "function" ? decimals(currency, value) : decimals;
  return clampDecimals(raw ?? 2);
}

export interface FormatMoneyOptions {
  /** 固定小数位,默认 2;函数形式按币种与数值决定。 */
  decimals?: MoneyDecimals;
  /** ISO 4217 货币代码;给了就带窄符号(`¥` / `$` / `€`)。 */
  currency?: "CNY" | "USD" | "EUR" | "JPY" | "HKD" | "GBP" | (string & {});
  /** 紧凑显示:中文 `123.46万`,英文 `1.23M`。 */
  compact?: boolean;
  locale?: string;
  fallback?: string;
}

function formatCompactMoney(value: number, signed: Signed, decimals: number, locale: string, currency?: string): string | null {
  const picked = pickCompactUnit({ abs: Math.abs(value), rounded: signed.abs }, decimals, locale);
  if (!picked) return null;
  const body = `${formatter(locale, { min: decimals, max: decimals }).format(picked.scaled)}${picked.unit}`;
  if (!currency) return withSign(signed.negative, body);
  const { prefix, suffix } = currencyAffixes(locale, currency);
  return withSign(signed.negative, `${prefix}${body}${suffix}`);
}

/** 金额:`formatMoney("1234567", { compact: true })` → `123.46万`;`{ currency: "CNY" }` → `¥1,234,567.00`。 */
export function formatMoney(value: NumericInput, options: FormatMoneyOptions = {}): string {
  const n = toFiniteNumber(value);
  if (n === null) return options.fallback ?? DEFAULT_FALLBACK;
  const decimals = resolveMoneyDecimals(options.decimals, options.currency, n);
  const locale = options.locale ?? DEFAULT_LOCALE;
  const signed = splitSign(n, decimals);
  if (options.compact) {
    const compact = formatCompactMoney(n, signed, decimals, locale, options.currency);
    if (compact !== null) return compact;
  }
  const spec: FormatterSpec = options.currency
    ? { style: "currency", currency: options.currency, min: decimals, max: decimals }
    : { min: decimals, max: decimals };
  return withSign(signed.negative, formatter(locale, spec).format(signed.abs));
}

export interface FormatReadableMoneyOptions {
  locale?: string;
  /** 货币代码;作为主值显示(`primary="readable"`)时带上窄货币符号(`¥1.23亿`)。缺省不带。 */
  currency?: FormatMoneyOptions["currency"];
  /** 主值精度:true 时万保留至多 1 位小数(不补 .0)、亿保留至多 2 位小数,且默认不加「≈」;缺省 false 沿用次要提示精度。 */
  primary?: boolean;
  /** 与精确值不等时是否加「≈」前缀,默认 `!primary`。 */
  approx?: boolean;
}

const APPROX_SIGN = "≈";

/** 量级提示的前缀写法:「≈」在最前,负号紧挨数字(`≈−2.2万`);`gap` 是「≈」后的间隔。 */
function readableText(negative: boolean, exact: boolean, body: string, gap = "", approx = true): string {
  const signed = withSign(negative, body);
  return exact || !approx ? signed : `${APPROX_SIGN}${gap}${signed}`;
}

/** 量级提示的一档:单位、小数位与该档上限(舍入后不到上限才用这一档)。 */
interface ReadableTier {
  size: number;
  unit: string;
  decimals: number;
  below: number;
}

/** 次要提示分档:1–100 万保留 1 位,100 万–1 亿取整万,1 亿以上保留 2 位。 */
const READABLE_TIERS: readonly ReadableTier[] = [
  { size: 1e4, unit: "万", decimals: 1, below: 100 },
  { size: 1e4, unit: "万", decimals: 0, below: 1e4 },
  { size: 1e8, unit: "亿", decimals: 2, below: Infinity },
];

/** 主值分档:万保留至多 1 位小数(1,234.5万,不补 .0),亿保留至多 2 位小数。 */
const READABLE_PRIMARY_TIERS: readonly ReadableTier[] = [
  { size: 1e4, unit: "万", decimals: 1, below: 1e4 },
  { size: 1e8, unit: "亿", decimals: 2, below: Infinity },
];

function withCurrencyAffixes(num: string, locale: string, currency?: FormatMoneyOptions["currency"]): string {
  if (!currency) return num;
  const { prefix, suffix } = currencyAffixes(locale, currency);
  return `${prefix}${num}${suffix}`;
}

/**
 * 金额的万 / 亿量级换算:`123456` → `≈12.3万`,`11000000` → `1,100万`,`123456789` → `≈1.23亿`。
 * `primary: true` 时按主值精度(万至多 1 位小数、亿至多 2 位小数,默认无「≈」):`12345000` → `1,234.5万`。
 * 只在中文环境、绝对值 ≥ 1万 时给出,否则 null。每档都从原值一次舍入,舍入后够到该档上限就进下一档。
 */
export function formatReadableMoney(value: NumericInput, options: FormatReadableMoneyOptions = {}): string | null {
  const n = toFiniteNumber(value);
  const locale = options.locale ?? DEFAULT_LOCALE;
  if (n === null || !isChineseLocale(locale)) return null;
  const abs = Math.abs(n);
  const cents = roundTo(abs, 2);
  if (cents < 1e4) return null;
  const tiers = options.primary ? READABLE_PRIMARY_TIERS : READABLE_TIERS;
  const approx = options.approx ?? !options.primary;
  for (const tier of tiers) {
    const shift = Math.round(Math.log10(tier.size));
    const scaled = roundTo(abs, tier.decimals, -shift);
    if (scaled >= tier.below) continue;
    const exact = roundTo(scaled, 2, shift) === cents;
    const num = `${formatter(locale, { min: 0, max: tier.decimals }).format(scaled)}${tier.unit}`;
    return readableText(n < 0, exact, withCurrencyAffixes(num, locale, options.currency), "", approx);
  }
  return null;
}

/** 重量提示的一档:单位、相对「吨」的十进制位移(万吨 = 4)、小数位与该档上限(吨数舍入后不到上限才用这一档)。 */
interface WeightTier {
  unit: string;
  exp: number;
  decimals: number;
  below: number;
}

/** 次要提示分档:1–100 吨至多 2 位小数,100 吨–1 万吨取整吨带千分位,1 万吨以上用万吨至多 2 位小数。 */
const WEIGHT_TIERS: readonly WeightTier[] = [
  { unit: "吨", exp: 0, decimals: 2, below: 100 },
  { unit: "吨", exp: 0, decimals: 0, below: 1e4 },
  { unit: "万吨", exp: 4, decimals: 2, below: Infinity },
];

/** 主值分档:≥ 1 吨均保留至多 2 位小数(1,234.57 吨),1 万吨以上用万吨至多 2 位小数。 */
const WEIGHT_PRIMARY_TIERS: readonly WeightTier[] = [
  { unit: "吨", exp: 0, decimals: 2, below: 1e4 },
  { unit: "万吨", exp: 4, decimals: 2, below: Infinity },
];

/** 显示值的单位:换成吨要移几位,以及这个单位下起出提示的下限(千克 ≥ 1 吨;已是吨的只在 ≥ 1 万吨时提示)。 */
const WEIGHT_SOURCES = {
  kg: { toTon: 3, min: 1e3 },
  t: { toTon: 0, min: 1e4 },
} as const;

export type ReadableWeightFrom = keyof typeof WEIGHT_SOURCES;

/** 与原值比是否相等的精度(千克 / 吨的数量最多存 3 位小数)。 */
const WEIGHT_PRECISION = 3;

export interface FormatReadableWeightOptions {
  /** 传入的数值是千克还是吨(显示出来的是哪个单位就传哪个)。 */
  from: ReadableWeightFrom;
  locale?: string;
  /** 主值精度:true 时 ≥ 1 吨保留至多 2 位小数(1,234.57 吨),默认不加「≈ 」;缺省 false 沿用次要提示精度。 */
  primary?: boolean;
  /** 与精确值不等时是否加「≈ 」前缀,默认 `!primary`。 */
  approx?: boolean;
}

/**
 * 重量的吨 / 万吨换算:`12345`(kg)→ `≈ 12.35 吨`,`1234400` → `≈ 1,234 吨`,`12345`(t)→ `≈ 1.23 万吨`。
 * `primary: true` 时 ≥ 1 吨保留至多 2 位小数(默认无「≈ 」):`1234567.89`(kg)→ `1,234.57 吨`。
 * 只在中文环境、千克值绝对值 ≥ 1 吨(1,000 kg)或吨值绝对值 ≥ 1 万吨时给出,否则 null(已经是吨的不再重复换算)。
 */
export function formatReadableWeight(value: NumericInput, options: FormatReadableWeightOptions): string | null {
  const n = toFiniteNumber(value);
  const locale = options.locale ?? DEFAULT_LOCALE;
  if (n === null || !isChineseLocale(locale)) return null;
  const source = WEIGHT_SOURCES[options.from];
  const abs = Math.abs(n);
  const reference = roundTo(abs, WEIGHT_PRECISION);
  if (reference < source.min) return null;
  const tiers = options.primary ? WEIGHT_PRIMARY_TIERS : WEIGHT_TIERS;
  const approx = options.approx ?? !options.primary;
  for (const tier of tiers) {
    const shift = source.toTon + tier.exp;
    const scaled = roundTo(abs, tier.decimals, -shift);
    if (scaled >= tier.below) continue;
    const exact = roundTo(scaled, WEIGHT_PRECISION, shift) === reference;
    return readableText(n < 0, exact, `${formatter(locale, { min: 0, max: tier.decimals }).format(scaled)} ${tier.unit}`, " ", approx);
  }
  return null;
}

export interface FormatQuantityOptions {
  /** 最多几位小数,默认 3;按单位的精度给(如千克 2、吨 3)。 */
  decimals?: number;
  /** 单位(`吨` / `kg` / `件`),以不换行空格接在数字后。 */
  unit?: string;
  locale?: string;
  fallback?: string;
}

/**
 * 数量只写有效小数,不补 0:`formatQuantity("32000.000", { unit: "千克" })` → `32,000 千克`,
 * `formatQuantity("12.5", { unit: "吨" })` → `12.5 吨`;超过 `decimals` 位的四舍五入。
 */
export function formatQuantity(value: NumericInput, options: FormatQuantityOptions = {}): string {
  const decimals = clampDecimals(options.decimals ?? 3);
  const text = formatNumber(value, {
    maxDecimals: decimals,
    locale: options.locale,
    fallback: options.fallback,
  });
  if (!options.unit || toFiniteNumber(value) === null) return text;
  return `${text}${UNIT_SEPARATOR}${options.unit}`;
}

export interface FormatPercentOptions {
  /** 固定小数位,默认 1。 */
  decimals?: number;
  /** 正数前加 `+`(涨跌幅用)。0 不带符号。 */
  signed?: boolean;
  locale?: string;
  fallback?: string;
}

/** 百分比,输入是比值:`formatPercent(0.1234)` → `12.3%`;`{ signed: true }` 时 `0.052` → `+5.2%`。 */
export function formatPercent(value: NumericInput, options: FormatPercentOptions = {}): string {
  const n = toFiniteNumber(value);
  if (n === null) return options.fallback ?? DEFAULT_FALLBACK;
  const decimals = clampDecimals(options.decimals ?? 1);
  // 先放大到百分数再舍入,避免 0.0005 这类比值在比值层面被提前舍成 0。
  const { negative, abs } = splitSign(n, decimals, 2);
  const text = formatter(options.locale ?? DEFAULT_LOCALE, { style: "percent", min: decimals, max: decimals }).format(
    abs / 100,
  );
  if (negative) return withSign(true, text);
  return options.signed && abs !== 0 ? `+${text}` : text;
}

/** 推断一个数需要的小数位(最多 `max` 位),供默认格式化沿用目标值的精度。 */
export function inferDecimals(value: number, max = 2): number {
  if (!Number.isFinite(value) || Number.isInteger(value)) return 0;
  const limit = clampDecimals(max);
  const fraction = roundTo(Math.abs(value), limit).toString().split(".")[1] ?? "";
  return Math.min(fraction.length, limit);
}

/** 多值拼接的分隔符:中文顿号,英文逗号加空格。 */
const LIST_SEPARATORS: Readonly<Record<UiLocale, string>> = { "zh-CN": "、", en: ", " };

export interface JoinLabelsOptions {
  /** 全空时的占位,默认 `—`。 */
  empty?: string;
  /** 分隔符;不给时按 `locale`:中文「、」,英文「, 」。 */
  separator?: string;
  /** 取默认分隔符的语言(`en`、`en-US` → 英文,其余中文)。 */
  locale?: string;
}

/**
 * 多值文案拼接:丢掉空串 / `null` / `undefined`,用统一分隔符连接,全空(或没给列表)时返回占位。
 * `joinLabels(["张三", "", null, "李四"])` → `张三、李四`;`joinLabels([])` → `—`;`{ locale: "en" }` → `a, b`。
 * 人员 / 权限组 / 负责人列表不要各自发明分隔符与占位。
 */
export function joinLabels(values: readonly (string | null | undefined)[] | null | undefined, options: JoinLabelsOptions = {}): string {
  const parts = (values ?? []).filter((value): value is string => typeof value === "string" && value !== "");
  if (parts.length === 0) return options.empty ?? DEFAULT_FALLBACK;
  return parts.join(options.separator ?? LIST_SEPARATORS[uiLocaleOf(options.locale)]);
}

// 日期与时间格式(默认 Asia/Shanghai)与日期预设。
export * from "./format-date";

// 时长的约数显示(剩余时间 / 预计耗时)。
export * from "./format-duration";

// 计数角标「99+」。
export { BADGE_COUNT_MAX, formatBadgeCount } from "./format-badge-count";

// 期间(年 / 季 / 月 / 周 / 区间)的取值与 URL 串:纯函数,与 PeriodPicker 同一份实现;只要算期间的页面不必拉组件库。
export {
  DEFAULT_PERIOD_GRANULARITIES,
  formatPeriodToken,
  parsePeriodToken,
  periodOf,
  periodStartsAfter,
  switchPeriodGranularity,
  type PeriodGranularity,
  type PeriodValue,
} from "./primitives/period-picker-model";
