/**
 * 数字串 ↔ 信息位:24 位签名数字串 = 20 位载荷(64 位)+ 4 位 HMAC(14 位),再追加 CRC-16/CCITT-FALSE,共 94 位,高位在前。
 * 解码端只有 CRC 通过、版本等于 `PAYLOAD_VERSION` 才算解出;没有「最像的结果」。
 */
import { PAYLOAD_DIGITS, PAYLOAD_VERSION, SIGNED_DIGITS, WatermarkPayloadError, unpackPayload, type WatermarkPayload } from "../payload";
import { CRC_BITS, HMAC_BITS, INFO_BITS, PAYLOAD_BITS } from "./constants";

const HMAC_MAX = 9999;
const CRC_POLY = 0x1021;
const CRC_INIT = 0xffff;

export interface DecodedDigits {
  digits: string;
  payload: WatermarkPayload;
}

/** 24 位签名数字串 → 94 信息位;20 位(不带 HMAC)、别的长度或超出 64 位抛 `invalid_digits`,版本不是 PAYLOAD_VERSION 抛 `invalid_version`。 */
export function digitsToInfoBits(raw: string): Uint8Array {
  const digits = raw.trim();
  if (digits.length !== SIGNED_DIGITS || !/^\d+$/.test(digits)) {
    throw new WatermarkPayloadError("invalid_digits", `需要 ${SIGNED_DIGITS} 位签名数字串`);
  }
  // 校验 64 位上限(超出抛 invalid_digits)与版本:解码端只认 PAYLOAD_VERSION,编码端同一条规则,版本不对的载荷不画。
  if (unpackPayload(digits).version !== PAYLOAD_VERSION) {
    throw new WatermarkPayloadError("invalid_version", `载荷版本须为 ${PAYLOAD_VERSION}`);
  }
  const bits = new Uint8Array(INFO_BITS);
  writeBits(bits, 0, BigInt(digits.slice(0, PAYLOAD_DIGITS)), PAYLOAD_BITS);
  writeBits(bits, PAYLOAD_BITS, BigInt(Number(digits.slice(PAYLOAD_DIGITS))), HMAC_BITS);
  const body = PAYLOAD_BITS + HMAC_BITS;
  writeBits(bits, body, BigInt(crc16(bits, body)), CRC_BITS);
  return bits;
}

/** 94 信息位 → 数字串;CRC 不符、HMAC 超出 0–9999 或版本不对返回 null。 */
export function infoBitsToDigits(bits: Uint8Array): DecodedDigits | null {
  const body = PAYLOAD_BITS + HMAC_BITS;
  if (Number(readBits(bits, body, CRC_BITS)) !== crc16(bits, body)) return null;
  const hmac = Number(readBits(bits, PAYLOAD_BITS, HMAC_BITS));
  if (hmac > HMAC_MAX) return null;
  const digits = readBits(bits, 0, PAYLOAD_BITS).toString().padStart(PAYLOAD_DIGITS, "0") + String(hmac).padStart(SIGNED_DIGITS - PAYLOAD_DIGITS, "0");
  try {
    const payload = unpackPayload(digits);
    return payload.version === PAYLOAD_VERSION ? { digits, payload } : null;
  } catch {
    return null;
  }
}

/** CRC-16/CCITT-FALSE(多项式 0x1021,初值 0xFFFF),逐位计算前 `count` 位。 */
export function crc16(bits: Uint8Array, count: number): number {
  let crc = CRC_INIT;
  for (let i = 0; i < count; i++) {
    const top = ((crc >> 15) & 1) ^ (bits[i]! & 1);
    crc = (crc << 1) & 0xffff;
    if (top) crc ^= CRC_POLY;
  }
  return crc;
}

function writeBits(bits: Uint8Array, offset: number, value: bigint, count: number): void {
  const one = BigInt(1);
  for (let i = 0; i < count; i++) {
    bits[offset + i] = Number((value >> BigInt(count - 1 - i)) & one);
  }
}

function readBits(bits: Uint8Array, offset: number, count: number): bigint {
  let value = BigInt(0);
  const one = BigInt(1);
  for (let i = 0; i < count; i++) value = (value << one) | BigInt(bits[offset + i]! & 1);
  return value;
}
