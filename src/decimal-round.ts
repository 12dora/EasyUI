/**
 * 十进制四舍五入(半数远离 0),库里所有数字舍入的唯一入口(`format` / `chart-format` / 滑块数字框)。
 *
 * 在数字的十进制写法(`String(value)`,即最短往返表示;后端的十进制字符串解析后原样保留)上逐位进位,
 * 不用 `toFixed`(按二进制近似值舍:`1.005` → `1.00`、`2.675` → `2.67`),也不用 `Math.round(x * 10^d)`(乘法先引入误差)。
 * 只用字符串与 `Number`,不依赖 `BigInt`(iOS 13 WebView 没有)。
 */

/** 数量与单位之间用不换行空格,避免「12.5 / 吨」被折成两行。放在这个叶子模块,`format` 与智能识别共用而不增加公开导出。 */
export const UNIT_SEPARATOR = "\u00A0";

/** 十进制数字串加 1(`"0999"` → `"1000"`,`""` → `"1"`)。 */
function incrementDigits(digits: string): string {
  const chars = digits.split("");
  let i = chars.length - 1;
  while (i >= 0 && chars[i] === "9") {
    chars[i] = "0";
    i -= 1;
  }
  if (i < 0) return `1${chars.join("")}`;
  chars[i] = String(Number(chars[i]) + 1);
  return chars.join("");
}

/** 正有限数的十进制写法:全部有效数字(含前导 0)与小数点前的位数(可为负)。 */
function decimalDigits(abs: number): { digits: string; point: number } {
  const [mantissa, exponent = "0"] = String(abs).toLowerCase().split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  return { digits: whole + fraction, point: whole.length + Number(exponent) };
}

/** 数字串留前 `keep` 位、按第 `keep` 位四舍五入,结果 × 10^(−decimals)。 */
function roundDigits(digits: string, keep: number, decimals: number): number {
  if (keep < 0) return 0;
  if (keep >= digits.length) return Number(`${digits}e${keep - digits.length - decimals}`);
  const kept = digits.slice(0, keep);
  const up = digits.charCodeAt(keep) >= 53; // "5"
  return Number(`${up ? incrementDigits(kept) : kept || "0"}e${-decimals}`);
}

/**
 * `value × 10^shift` 保留 `decimals` 位(`decimals` 须为 0–20 的整数)。`shift` 让百分数(2)、万 / 亿(−4 / −8)在十进制上移位,
 * 不经过浮点乘除。非有限值原样返回;结果为 0 时返回正 0。
 */
export function roundDecimal(value: number, decimals: number, shift = 0): number {
  if (!Number.isFinite(value) || value === 0) return value === 0 ? 0 : value;
  const { digits, point } = decimalDigits(Math.abs(value));
  const rounded = roundDigits(digits, point + shift + decimals, decimals);
  if (rounded === 0) return 0;
  return value < 0 ? -rounded : rounded;
}
