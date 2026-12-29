/**
 * 隐水印 64 位载荷:version / siteId / userWmId / 分钟戳 ↔ 20 位十进制;服务端负责签名追加与校验。
 * 位序从高到低:version 2b、siteId 6b、userWmId 30b、minute 26b。时间原点 2026-01-01T00:00Z。
 * 浏览器没有站点密钥:这里只打包 / 拆包,HMAC 由 `POST /app-settings/watermark/resolve` 在服务端校验。
 */
export const PAYLOAD_VERSION = 1;
export const PAYLOAD_EPOCH_MS = Date.UTC(2026, 0, 1);
export const PAYLOAD_DIGITS = 20;
export const HMAC_DIGITS = 4;
export const SIGNED_DIGITS = PAYLOAD_DIGITS + HMAC_DIGITS;

const VERSION_MAX = 3;
const SITE_MAX = 63;
const USER_MAX = (1 << 30) - 1;
const MINUTE_MAX = (1 << 26) - 1;
const SITE_MOD = BigInt(SITE_MAX + 1);
const USER_MOD = BigInt(USER_MAX + 1);
const MINUTE_MOD = BigInt(MINUTE_MAX + 1);
const PAYLOAD_LIMIT = BigInt(VERSION_MAX + 1) * SITE_MOD * USER_MOD * MINUTE_MOD;

export type WatermarkPayloadErrorCode =
  | "invalid_version"
  | "invalid_site_id"
  | "invalid_user_wm_id"
  | "invalid_minute"
  | "invalid_digits";

export class WatermarkPayloadError extends Error {
  readonly code: WatermarkPayloadErrorCode;

  constructor(code: WatermarkPayloadErrorCode, message: string) {
    super(message);
    this.name = "WatermarkPayloadError";
    this.code = code;
  }
}

/** 站点核发的用户水印 id + 分钟戳。 */
export interface WatermarkPayload {
  version: number;
  siteId: number;
  userWmId: number;
  /** 自 2026-01-01T00:00Z 起的整分钟。 */
  minute: number;
}

export function minuteSinceEpoch(at: Date = new Date()): number {
  return Math.floor((at.getTime() - PAYLOAD_EPOCH_MS) / 60_000);
}

export function issuedAt(minute: number): Date {
  return new Date(PAYLOAD_EPOCH_MS + minute * 60_000);
}

/** 打包为 20 位十进制(不足补零)。 */
export function packPayload(payload: WatermarkPayload): string {
  const version = field(payload.version, 0, VERSION_MAX, "invalid_version");
  const siteId = field(payload.siteId, 0, SITE_MAX, "invalid_site_id");
  const userWmId = field(payload.userWmId, 0, USER_MAX, "invalid_user_wm_id");
  const minute = field(payload.minute, 0, MINUTE_MAX, "invalid_minute");
  let n = BigInt(version);
  n = n * SITE_MOD + BigInt(siteId);
  n = n * USER_MOD + BigInt(userWmId);
  n = n * MINUTE_MOD + BigInt(minute);
  return n.toString().padStart(PAYLOAD_DIGITS, "0");
}

/** 解开 20 位载荷;24 位时丢掉末 4 位 HMAC。超出 64 位(≥ 2^64)抛 `invalid_digits`。 */
export function unpackPayload(digits: string): WatermarkPayload {
  const body = splitPayloadDigits(digits).payload;
  let n = BigInt(body);
  if (n >= PAYLOAD_LIMIT) throw new WatermarkPayloadError("invalid_digits", "超出 64 位");
  const minute = Number(n % MINUTE_MOD);
  n = n / MINUTE_MOD;
  const userWmId = Number(n % USER_MOD);
  n = n / USER_MOD;
  const siteId = Number(n % SITE_MOD);
  n = n / SITE_MOD;
  return { version: Number(n), siteId, userWmId, minute };
}

export interface PayloadDigitParts {
  /** 20 位载荷。 */
  payload: string;
  /** 4 位 HMAC 后缀;输入只有 20 位时为 null。 */
  hmac: string | null;
}

/** 拆成 20 位载荷 + 4 位 HMAC 后缀(20 位输入时 `hmac` 为 null);HMAC 只由服务端校验。 */
export function splitPayloadDigits(raw: string): PayloadDigitParts {
  const digits = onlyDigits(raw);
  if (digits.length === PAYLOAD_DIGITS) return { payload: digits, hmac: null };
  if (digits.length === SIGNED_DIGITS) return { payload: digits.slice(0, PAYLOAD_DIGITS), hmac: digits.slice(PAYLOAD_DIGITS) };
  throw new WatermarkPayloadError("invalid_digits", `需要 ${PAYLOAD_DIGITS} 或 ${SIGNED_DIGITS} 位`);
}

function field(value: number, min: number, max: number, code: WatermarkPayloadErrorCode): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new WatermarkPayloadError(code, `${code}: ${value}`);
  }
  return value;
}

function onlyDigits(raw: string): string {
  const digits = raw.trim();
  if (!/^\d+$/.test(digits)) throw new WatermarkPayloadError("invalid_digits", "非十进制数字");
  return digits;
}
