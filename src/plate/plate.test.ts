/**
 * 用户风险:前端与后端两份车牌正则各改各的,同一车牌前端放行、后端 422(或反过来);规范写法不同导致同车认成两辆。
 * 核对:共用用例逐条(规范写法 + 合格与否);拆省份、常用省份排序、新能源识别、预填 / 同车键、表单规则。
 */
import { describe, expect, it } from "vitest";

import fixtures from "./plate-cases.json";
import {
  PLATE_INVALID_MESSAGE,
  PLATE_MAX_LENGTH,
  PLATE_PROVINCES,
  PLATE_REST_MAX,
  PLATE_SUFFIXES,
  PLATE_SUFFIX_CHOICES,
  PLATE_TRAILER_BODY_MAX,
  PLATE_TRAILER_SUFFIXES,
  isNewEnergyPlate,
  isPlate,
  orderedProvinces,
  plateInvalid,
  plateKey,
  plateProblem,
  plateRule,
  plateSuffixOf,
  plateText,
  prefillPlate,
  splitPlate,
  splitTrailer,
  withPlateSuffix,
} from "./plate";

describe("plate fixtures (shared with the host backend)", () => {
  it.each(fixtures.cases.map((item) => [item.plate, item] as const))("%j", (_plate, item) => {
    expect(plateText(item.plate)).toBe(item.normalised ?? "");
    expect(plateInvalid(item.plate)).toBe(!item.valid);
    expect(plateProblem(item.plate)).toBe(item.valid ? null : fixtures.message);
    expect(isPlate(item.plate)).toBe(item.valid && item.normalised !== null);
  });
});

describe("tractor + trailer split (shared cases)", () => {
  it.each(fixtures.trailers.map((item) => [item.plate, item] as const))("%j", (_plate, item) => {
    expect(splitTrailer(item.plate)).toEqual({ tractor: item.tractor, trailer: item.trailer, kind: item.kind });
  });

  it("every split pair is a valid plate and joins back to the same-truck key", () => {
    for (const item of fixtures.trailers.filter((entry) => entry.trailer)) {
      expect(isPlate(item.plate)).toBe(true);
      expect(plateKey(item.plate)).toBe(item.tractor + item.trailer);
    }
  });
});

describe("plate helpers", () => {
  it("splits the province off the normalised text; non-province heads keep everything in rest", () => {
    expect(splitPlate(" 京a·12345 ")).toEqual({ province: "京", rest: "A12345" });
    expect(splitPlate("客户自提")).toEqual({ province: "", rest: "客户自提" });
    expect(splitPlate("")).toEqual({ province: "", rest: "" });
    expect(splitPlate("沪A12345/沪AA123挂")).toEqual({ province: "沪", rest: "A12345/沪AA123挂" });
  });

  it("orders frequent provinces first (dropping non-provinces and repeats), then the rest of the 31", () => {
    const { frequent, others } = orderedProvinces(["沪", "浙", "沪", "X", "港"]);
    expect(frequent).toEqual(["沪", "浙"]);
    expect(others).toHaveLength(PLATE_PROVINCES.length - 2);
    expect(others).not.toContain("沪");
    expect(orderedProvinces().frequent[0]).toBe("浙");
  });

  it("detects new-energy plates by length (small D/F-type and large digits + D/F)", () => {
    expect(isNewEnergyPlate("京AD12345")).toBe(true);
    expect(isNewEnergyPlate("京A12345D")).toBe(true);
    expect(isNewEnergyPlate("京A12345")).toBe(false);
    expect(isNewEnergyPlate("京A01234D/京AA123挂")).toBe(true);
    expect(isNewEnergyPlate("京AX12345")).toBe(false);
  });

  it("prefill keeps only valid plates; the same-truck key drops '/'", () => {
    expect(prefillPlate("京a 12345")).toBe("京A12345");
    expect(prefillPlate("客户自提")).toBeUndefined();
    expect(plateKey("沪A12345/沪AA123挂")).toBe("沪A12345沪AA123挂");
    expect(plateKey("京")).toBeUndefined();
  });
});

describe("plate suffixes, length caps and rules", () => {
  it("suffixes: the rule accepts 挂 超 学 警 港 澳 (not 领 / 使); the picker offers 挂 / 超; trailer kinds", () => {
    expect(PLATE_SUFFIXES).toEqual(["挂", "超", "学", "警", "港", "澳"]);
    expect(PLATE_SUFFIX_CHOICES).toEqual(["挂", "超"]);
    expect(isPlate("沪A1234领")).toBe(false);
    expect(PLATE_TRAILER_SUFFIXES).toEqual(["挂", "超"]);
    for (const suffix of PLATE_SUFFIXES) expect(isPlate(`沪A1234${suffix}`)).toBe(true);
    expect(isPlate("沪A1234使")).toBe(false);
    expect(isPlate("浙A12345/浙A1234学")).toBe(false);
  });

  it("reads and replaces the last-character suffix (only the end, raw keystrokes kept)", () => {
    expect(plateSuffixOf("沪a1234学")).toBe("学");
    expect(plateSuffixOf("沪A1234领")).toBe("");
    expect(plateSuffixOf("沪A12345")).toBe("");
    expect(plateSuffixOf("")).toBe("");
    expect(withPlateSuffix("a1234", "学")).toBe("a1234学");
    expect(withPlateSuffix("A1234挂", "超")).toBe("A1234超");
    expect(withPlateSuffix("A1234警 ", "")).toBe("A1234");
    expect(withPlateSuffix("", "港")).toBe("港");
    // 写满 5 位的普通车牌:尾字占第 5 位(替换末位),不接成 8 个字;去尾字不动数字;新能源不受影响。
    expect(withPlateSuffix("沪A12345", "挂")).toBe("沪A1234挂");
    expect(withPlateSuffix("a12345", "超")).toBe("a1234超");
    expect(withPlateSuffix("A12345", "")).toBe("A12345");
    expect(withPlateSuffix("AD12345", "挂")).toBe("AD12345挂");
  });

  it("exports per-box length caps derived from the plate format and formal default message", () => {
    expect(PLATE_MAX_LENGTH).toBe(20);
    expect(PLATE_REST_MAX).toBe(7);
    expect(PLATE_TRAILER_BODY_MAX).toBe(5);
    expect(PLATE_INVALID_MESSAGE).toBe("车牌格式不正确");
    // 最长单块(新能源 8 字)与挂车(7 字 = 省 + 5 + 尾字)分别对齐导出上限。
    expect(splitPlate("浙AD12345").rest).toHaveLength(PLATE_REST_MAX);
    expect(splitPlate("浙A12345D").rest).toHaveLength(PLATE_REST_MAX);
    const { trailer } = splitTrailer("沪A12345/沪AA123挂");
    expect(splitPlate(trailer).rest.slice(0, -1)).toHaveLength(PLATE_TRAILER_BODY_MAX);
  });

  it("enforces exact branch lengths for ordinary, new-energy (small/large) and trailer plates", () => {
    // 普通车牌(含尾字):发牌机关 + 5 位有效,多 1 位拒绝。
    expect(isPlate("浙A12345")).toBe(true);
    expect(isPlate("浙A1234挂")).toBe(true);
    expect(isPlate("浙A123456")).toBe(false);
    expect(isPlate("浙A12345挂")).toBe(false);
    // 新能源小型:2 位标识 + 4 位数字有效,多 1 位拒绝。
    expect(isPlate("浙AD12345")).toBe(true);
    expect(isNewEnergyPlate("浙AD12345")).toBe(true);
    expect(isPlate("浙AD123456")).toBe(false);
    expect(isNewEnergyPlate("浙AD123456")).toBe(false);
    // 新能源大型:5 位数字 + D / F 有效,多 1 位拒绝。
    expect(isPlate("浙A12345D")).toBe(true);
    expect(isPlate("浙A12345F")).toBe(true);
    expect(isNewEnergyPlate("浙A12345D")).toBe(true);
    expect(isPlate("浙A123456D")).toBe(false);
    expect(isPlate("浙A12345DF")).toBe(false);
    // 挂车:发牌机关 + 4 位 + 挂 / 超 有效,少 1 位或多 1 位拒绝。
    expect(isPlate("京A12345/沪AA123挂")).toBe(true);
    expect(isPlate("京A12345/沪AA123超")).toBe(true);
    expect(isPlate("京A12345/沪AA12挂")).toBe(false);
    expect(isPlate("京A12345/沪AA1234挂")).toBe(false);
  });

  it("plateRule rejects invalid text and lets empty / valid through", async () => {
    const defaultRule = plateRule();
    await expect(defaultRule.validator(null, "浙A1234")).rejects.toThrow("车牌格式不正确");
    const rule = plateRule("格式不正确");
    await expect(rule.validator(null, "浙A1234")).rejects.toThrow("格式不正确");
    await expect(rule.validator(null, "")).resolves.toBeUndefined();
    await expect(rule.validator(null, undefined)).resolves.toBeUndefined();
    await expect(rule.validator(null, "浙A12345")).resolves.toBeUndefined();
  });
});
