/**
 * 十进制精确求和(纯函数,表格合计用)。
 *
 * 金额合计不能走浮点累加(0.1 + 0.2 ≠ 0.3,几千行下来差几分钱会被财务一眼看出):每个加数先拆成
 * 「整数 + 小数位数」,对齐到最大小数位后用 `BigInt` 相加,结果仍以十进制字符串给出,交给列自己的格式化。
 * 接受后端下发的十进制字符串(含千分位逗号 / 空白 / 真正的减号 `−`)与 `number`;其余类型与无法解析的加数当作缺失跳过。
 */

import { MINUS_SIGN } from "../format";

/** 符号、整数部分、小数部分、可选指数;`.5` / `5.` / `1e-7` 都认。 */
const DECIMAL = /^([+-])?(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i;
/** 指数绝对值上限:再大的不是金额,拒收比补出几百个 0 更安全。 */
const MAX_EXPONENT = 30;

interface Scaled {
  /** 去掉小数点后的整数(带符号)。 */
  units: bigint;
  /** 小数位数。 */
  scale: number;
}

function textOf(value: unknown): string | null {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value !== "string") return null;
  return value.replace(/[,\s]/g, "").replace(MINUS_SIGN, "-");
}

/** 一个加数 → 整数 + 小数位数;无法解析返回 `null`。 */
function scaledOf(value: unknown): Scaled | null {
  const text = textOf(value);
  const match = text === null ? null : DECIMAL.exec(text);
  if (!match || (!match[2] && !match[3])) return null;
  const exponent = Number(match[4] ?? 0);
  if (Math.abs(exponent) > MAX_EXPONENT) return null;
  const fraction = match[3];
  const scale = Math.max(0, fraction.length - exponent);
  const padding = Math.max(0, exponent - fraction.length);
  const magnitude = BigInt(`${match[2]}${fraction}${"0".repeat(padding)}` || "0");
  return { units: match[1] === "-" ? -magnitude : magnitude, scale };
}

/** 整数 + 小数位数 → 十进制字符串(`12345`,2 → `123.45`)。 */
function decimalText({ units, scale }: Scaled): string {
  const negative = units < BigInt(0);
  const digits = (negative ? -units : units).toString().padStart(scale + 1, "0");
  const point = digits.length - scale;
  const body = scale > 0 ? `${digits.slice(0, point)}.${digits.slice(point)}` : digits;
  return negative ? `-${body}` : body;
}

/** 精确求和,结果是十进制字符串;没有任何可解析的加数时是 `"0"`。 */
export function sumDecimals(values: Iterable<unknown>): string {
  const parts: Scaled[] = [];
  for (const value of values) {
    const part = scaledOf(value);
    if (part) parts.push(part);
  }
  const scale = parts.reduce((max, part) => Math.max(max, part.scale), 0);
  const units = parts.reduce((sum, part) => sum + part.units * BigInt(10) ** BigInt(scale - part.scale), BigInt(0));
  return decimalText({ units, scale });
}
