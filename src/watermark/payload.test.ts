/**
 * 用户风险:载荷位宽算错,还原工具会指到别人;浏览器与服务端位序不一致,解出的 wmId 对不上账号。
 */
import { describe, expect, it } from "vitest";

import {
  PAYLOAD_DIGITS,
  PAYLOAD_EPOCH_MS,
  PAYLOAD_VERSION,
  issuedAt,
  minuteSinceEpoch,
  packPayload,
  splitPayloadDigits,
  unpackPayload,
  WatermarkPayloadError,
  type WatermarkPayload,
} from "./payload";
import { PAYLOAD_VECTORS } from "./payload-vectors.fixture";

const SAMPLE: WatermarkPayload = { version: PAYLOAD_VERSION, siteId: 7, userWmId: 1_234_567, minute: 123_456 };

describe("pack / unpack", () => {
  it("20 位往返,缺位补零", () => {
    const digits = packPayload(SAMPLE);
    expect(digits).toHaveLength(PAYLOAD_DIGITS);
    expect(digits).toMatch(/^\d+$/);
    expect(unpackPayload(digits)).toEqual(SAMPLE);
  });

  it("极值占满 64 位", () => {
    const max: WatermarkPayload = { version: 3, siteId: 63, userWmId: (1 << 30) - 1, minute: (1 << 26) - 1 };
    expect(unpackPayload(packPayload(max))).toEqual(max);
  });

  it("≥ 2^64 的 20 位数字抛 invalid_digits(不当作 version > 3 解开)", () => {
    expect(unpackPayload("18446744073709551615")).toMatchObject({ version: 3 });
    expect(() => unpackPayload("18446744073709551616")).toThrow(expect.objectContaining({ code: "invalid_digits" }));
    expect(() => unpackPayload("99999999999999999999")).toThrow(expect.objectContaining({ code: "invalid_digits" }));
  });

  it("24 位串解开时丢掉 HMAC 后缀", () => {
    expect(unpackPayload(`${packPayload(SAMPLE)}1234`)).toEqual(SAMPLE);
  });

  it("越界 / 非数字 / 非 ASCII 数字抛 typed error", () => {
    expect(() => packPayload({ ...SAMPLE, version: 4 })).toThrow(WatermarkPayloadError);
    expect(() => packPayload({ ...SAMPLE, siteId: -1 })).toThrow(WatermarkPayloadError);
    expect(() => unpackPayload("abc")).toThrow(WatermarkPayloadError);
    expect(() => unpackPayload("123")).toThrow(WatermarkPayloadError);
    expect(() => unpackPayload("٠".repeat(20))).toThrow(WatermarkPayloadError);
    expect(() => packPayload({ ...SAMPLE, userWmId: 1.5 })).toThrow(expect.objectContaining({ code: "invalid_user_wm_id" }));
  });

  it("分钟原点是 2026-01-01T00:00Z", () => {
    expect(PAYLOAD_EPOCH_MS).toBe(Date.UTC(2026, 0, 1));
    expect(minuteSinceEpoch(new Date(PAYLOAD_EPOCH_MS))).toBe(0);
    expect(issuedAt(60).toISOString()).toBe("2026-01-01T01:00:00.000Z");
  });
});

describe("splitPayloadDigits", () => {
  it("24 位拆成载荷 + 后缀,20 位后缀为 null", () => {
    expect(splitPayloadDigits("046116860212460836489249")).toEqual({ payload: "04611686021246083648", hmac: "9249" });
    expect(splitPayloadDigits(" 04611686021246083648 ")).toEqual({ payload: "04611686021246083648", hmac: null });
  });

  it("其它位数抛 invalid_digits", () => {
    expect(() => splitPayloadDigits("1".repeat(22))).toThrow(expect.objectContaining({ code: "invalid_digits" }));
  });
});

describe("EasyFrame 向量对拍", () => {
  it.each(PAYLOAD_VECTORS)("wmId $wmId:20 / 24 位都解出同一载荷,打包回 digits20", (vector) => {
    const expected: WatermarkPayload = { version: vector.version, siteId: vector.siteId, userWmId: vector.wmId, minute: vector.minute };
    expect(unpackPayload(vector.digits20)).toEqual(expected);
    expect(unpackPayload(vector.digits24)).toEqual(expected);
    expect(packPayload(expected)).toBe(vector.digits20);
    expect(splitPayloadDigits(vector.digits24)).toEqual({ payload: vector.digits20, hmac: vector.digits24.slice(PAYLOAD_DIGITS) });
  });

  it("服务端载荷版本与 PAYLOAD_VERSION 一致", () => {
    expect(PAYLOAD_VECTORS.every((vector) => vector.version === PAYLOAD_VERSION)).toBe(true);
  });
});
