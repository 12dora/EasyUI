import { describe, expect, it } from "vitest";

import { WatermarkPayloadError, packPayload } from "../payload";
import { crc16, digitsToInfoBits, infoBitsToDigits } from "./bits";
import { CELL_COUNT, CODED_BITS, CRC_BITS, GRID, HMAC_BITS, INFO_BITS, PAYLOAD_BITS } from "./constants";
import { convEncode, viterbiDecode } from "./conv";
import { cellSigns, codecLayout, harmonicBand, type Harmonic } from "./layout";
import { resolveCodecStyle } from "./style";
import { mulberry32 } from "./prng";

const DIGITS = packPayload({ version: 1, siteId: 5, userWmId: 123456, minute: 424242 }) + "0731";


describe("bits", () => {
  it("CRC-16/CCITT-FALSE 标准向量:'123456789' → 0x29B1", () => {
    const bytes = [..."123456789"].map((c) => c.charCodeAt(0));
    const bits = new Uint8Array(bytes.length * 8);
    bytes.forEach((byte, k) => {
      for (let b = 0; b < 8; b++) bits[k * 8 + b] = (byte >> (7 - b)) & 1;
    });
    expect(crc16(bits, bits.length)).toBe(0x29b1);
  });

  it("24 位签名数字串往返;改一位 CRC 就不过", () => {
    const bits = digitsToInfoBits(DIGITS);
    expect(bits.length).toBe(INFO_BITS);
    expect(infoBitsToDigits(bits)?.digits).toBe(DIGITS);
    const broken = bits.slice();
    broken[17] ^= 1;
    expect(infoBitsToDigits(broken)).toBeNull();
  });

  it("CRC 对但 HMAC > 9999 / 版本不是 PAYLOAD_VERSION:都不算解出;超出 64 位的载荷编码端拒绝", () => {
    const withCrc = (bits: Uint8Array) => {
      const body = PAYLOAD_BITS + HMAC_BITS;
      const crc = crc16(bits, body);
      for (let i = 0; i < CRC_BITS; i++) bits[body + i] = (crc >> (CRC_BITS - 1 - i)) & 1;
      return bits;
    };
    const hmac = digitsToInfoBits(DIGITS);
    for (let i = 0; i < HMAC_BITS; i++) hmac[PAYLOAD_BITS + i] = (12000 >> (HMAC_BITS - 1 - i)) & 1;
    expect(infoBitsToDigits(withCrc(hmac))).toBeNull();
    const version = digitsToInfoBits(DIGITS);
    version[0] = 1; // 版本占最高 2 位:01 → 11 = 3
    version[1] = 1;
    expect(infoBitsToDigits(withCrc(version))).toBeNull();
    expect(() => digitsToInfoBits("99999999999999999999" + "0000")).toThrow(expect.objectContaining({ code: "invalid_digits" }));
    expect(() => digitsToInfoBits(packPayload({ version: 2, siteId: 0, userWmId: 0, minute: 0 }) + "0000")).toThrow(expect.objectContaining({ code: "invalid_version" }));
  });

  it("20 位(不带 HMAC)与非数字拒绝", () => {
    expect(() => digitsToInfoBits(DIGITS.slice(0, 20))).toThrow(WatermarkPayloadError);
    expect(() => digitsToInfoBits("x".repeat(24))).toThrow(WatermarkPayloadError);
  });
});

describe("卷积码 + Viterbi", () => {
  const info = digitsToInfoBits(DIGITS);
  const coded = convEncode(info);
  const soft = (flip: Set<number>, erase: Set<number>) =>
    Float64Array.from(coded, (bit, i) => (erase.has(i) ? 0 : (bit ? -1 : 1) * (flip.has(i) ? -1 : 1)));

  it("码长 = (94 + 8) × 2,无误码时原样译出", () => {
    expect(coded.length).toBe(CODED_BITS);
    expect([...viterbiDecode(soft(new Set(), new Set()))]).toEqual([...info]);
  });

  it("分散的 12 个误码 + 30 个删除仍能纠正", () => {
    const rand = mulberry32(3);
    const flip = new Set<number>();
    for (let k = 0; k < 12; k++) flip.add(k * 16 + Math.floor(rand() * 8));
    const erase = new Set<number>();
    for (let k = 0; k < 30; k++) erase.add(Math.floor(rand() * CODED_BITS));
    expect(infoBitsToDigits(viterbiDecode(soft(flip, erase)))?.digits).toBe(DIGITS);
  });

  it("全删除时 CRC 不过", () => {
    expect(infoBitsToDigits(viterbiDecode(new Float64Array(CODED_BITS)))).toBeNull();
  });
});

describe("布局", () => {
  const style = resolveCodecStyle();
  const layout = codecLayout(style);

  it("确定且缓存;格数多于码位,每个码位至少 ⌊格数 / 码位⌋ 格承载,各码位的格数相差 ≤ 1", () => {
    expect(codecLayout(style)).toBe(layout);
    expect(layout.cellBit.length).toBe(CELL_COUNT);
    const perBit = new Array(CODED_BITS).fill(0);
    layout.cellBit.forEach((bit) => (perBit[bit] += 1));
    expect(Math.min(...perBit)).toBe(Math.floor(CELL_COUNT / CODED_BITS));
    expect(Math.max(...perBit) - Math.min(...perBit)).toBeLessThanOrEqual(1);
    expect(new Set(layout.cellPn)).toEqual(new Set([-1, 1]));
    expect(GRID * GRID).toBe(CELL_COUNT);
  });

  it("模板线与码片线:都在频带内、只取上半平面、互相(含镜像)至少隔 LINE_SEPARATION 个谐波;线数取自参数", () => {
    const [lo, hi] = harmonicBand(style);
    const lines = [...layout.template, ...layout.chips];
    expect(layout.template).toHaveLength(style.templateLines);
    expect(layout.chips).toHaveLength(style.chipLines);
    for (const [k, line] of lines.entries()) {
      expect(line.n > 0 || (line.n === 0 && line.m > 0)).toBe(true);
      expect(Math.hypot(line.m, line.n)).toBeGreaterThanOrEqual(lo);
      expect(Math.hypot(line.m, line.n)).toBeLessThanOrEqual(hi);
      for (const other of lines.slice(k + 1)) expect(Math.hypot(line.m - other.m, line.n - other.n)).toBeGreaterThanOrEqual(3);
    }
  });

  it("模板线集不对称:转 180° 不算(实谱本来点对称),翻转与转 90° 后对上(0.5 个谐波内,谱里分得开)的线不超过 2 条", () => {
    const near = (a: Harmonic, b: { m: number; n: number }) => Math.hypot(a.m - b.m, a.n - b.n) <= 0.5 || Math.hypot(a.m + b.m, a.n + b.n) <= 0.5;
    const transforms: Array<(l: Harmonic) => { m: number; n: number }> = [
      (l) => ({ m: -l.m, n: l.n }),
      (l) => ({ m: l.m, n: -l.n }),
      (l) => ({ m: l.n, n: l.m }),
      (l) => ({ m: -l.n, n: -l.m }),
      (l) => ({ m: -l.n, n: l.m }),
      (l) => ({ m: l.n, n: -l.m }),
    ];
    for (const transform of transforms) {
      const hits = layout.template.filter((line) => layout.template.some((other) => near(other, transform(line)))).length;
      expect(hits).toBeLessThanOrEqual(2);
    }
  });

  it("不同载波周期给不同的频带与线集;格符号由码位决定(码位 0 → +pn,1 → −pn)", () => {
    const other = resolveCodecStyle({ band: 12 });
    expect(harmonicBand(other)).not.toEqual(harmonicBand(style));
    expect(codecLayout(other)).not.toBe(layout);
    const coded = new Uint8Array(CODED_BITS);
    coded[3] = 1;
    const signs = cellSigns(coded, style);
    for (let k = 0; k < CELL_COUNT; k++) expect(signs[k]).toBe((layout.cellBit[k] === 3 ? -1 : 1) * layout.cellPn[k]!);
  });
});
