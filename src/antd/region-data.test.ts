/**
 * 行政区划数据:用户风险是代码 / 名称错一个字,业务系统存下的「城市」对不上,或地图搜索被限定到错的区域。
 * 校验总数(34 个省级、333 个地级)、代码结构、名称唯一,以及几条人工核对过的关键条目。
 */
import { describe, expect, it } from "vitest";

import {
  CHINA_DIVISION_SOURCE,
  chinaRegionNames,
  findChinaCity,
  findChinaProvince,
  findChinaProvinceOrCityByCode,
  findChinaProvinceOrCityByName,
  isSingleLevelRegion,
  listAllChinaCities,
  listChinaCities,
  listChinaProvinces,
  provinceOrCityAdminCode,
} from "./region-data";

const SINGLE = ["110000", "120000", "310000", "500000", "710000", "810000", "820000"];

describe("China division dataset", () => {
  it("has 34 provincial-level divisions with unique 6-digit codes and names", () => {
    const provinces = listChinaProvinces();
    expect(provinces).toHaveLength(34);
    expect(new Set(provinces.map((p) => p.code)).size).toBe(34);
    expect(new Set(provinces.map((p) => p.name)).size).toBe(34);
    for (const p of provinces) expect(p.code).toMatch(/^\d{2}0000$/);
    expect(CHINA_DIVISION_SOURCE).toContain("GB/T 2260");
  });

  it("has 333 prefecture-level cities (地级市 / 地区 / 自治州 / 盟) plus 32 province-administered county-level cities", () => {
    const real = listAllChinaCities().filter((c) => !isSingleLevelRegion(c.provinceCode));
    expect(real.filter((c) => !c.directCounty)).toHaveLength(333);
    expect(real.filter((c) => c.directCounty)).toHaveLength(32);
    for (const c of real) {
      expect(c.code).toMatch(/^\d{6}$/);
      expect(c.code.slice(0, 2)).toBe(c.provinceCode.slice(0, 2));
      expect(c.directCounty).toBe(!c.code.endsWith("00"));
    }
    expect(new Set(real.map((c) => c.code)).size).toBe(real.length);
    // 简称全国唯一:按简称(如「杭州」)能反查出唯一的市。
    expect(new Set(real.map((c) => c.short)).size).toBe(real.length);
  });

  it("matches the known per-province prefecture counts", () => {
    const count = (code: string) => listChinaCities(code).filter((c) => !c.directCounty).length;
    expect(count("130000")).toBe(11);
    expect(count("150000")).toBe(12);
    expect(count("330000")).toBe(11);
    expect(count("340000")).toBe(16);
    expect(count("420000")).toBe(13);
    expect(count("440000")).toBe(21);
    expect(count("460000")).toBe(4);
    expect(count("510000")).toBe(21);
    expect(count("530000")).toBe(16);
    expect(count("650000")).toBe(14);
  });

  it("keeps hand-checked entries", () => {
    expect(findChinaCity("320100")).toMatchObject({ name: "南京市", short: "南京", provinceCode: "320000", directCounty: false });
    expect(findChinaCity("440300")?.name).toBe("深圳市");
    expect(findChinaCity("419001")).toMatchObject({ name: "济源市", directCounty: true });
    expect(findChinaCity("222400")).toMatchObject({ name: "延边朝鲜族自治州", short: "延边" });
    expect(findChinaCity("152200")).toMatchObject({ name: "兴安盟", short: "兴安" });
    expect(findChinaProvince("150000")).toMatchObject({ name: "内蒙古自治区", short: "内蒙古" });
    expect(findChinaProvince("450000")?.short).toBe("广西");
    expect(findChinaProvince("810000")).toMatchObject({ name: "香港特别行政区", short: "香港" });
  });

  it("lists the cities of a province in code order, and nothing for a non-province code", () => {
    expect(listChinaCities("320000").map((c) => c.short)).toEqual(["南京", "无锡", "徐州", "常州", "苏州", "南通", "连云港", "淮安", "盐城", "扬州", "镇江", "泰州", "宿迁"]);
    expect(listChinaCities("320100")).toEqual([]);
    expect(listChinaCities("")).toEqual([]);
  });
});

describe("single-level regions", () => {
  it("are municipalities, Hong Kong, Macao and Taiwan, and nothing else", () => {
    expect(listChinaProvinces().filter((p) => p.singleLevel).map((p) => p.code)).toEqual(SINGLE);
    for (const code of SINGLE) expect(isSingleLevelRegion(code)).toBe(true);
    for (const code of ["320000", "320100", "310100", "", null, undefined]) expect(isSingleLevelRegion(code)).toBe(false);
  });

  it("have exactly one city: itself (same code and name)", () => {
    expect(listChinaCities("310000")).toEqual([{ level: "city", code: "310000", name: "上海市", short: "上海", provinceCode: "310000", directCounty: false }]);
    expect(findChinaCity("310000")?.name).toBe("上海市");
    expect(listChinaCities("810000")).toHaveLength(1);
    expect(listChinaCities("710000")).toHaveLength(1);
  });
});

describe("lookups", () => {
  it("finds by code (province code stays a province, city code a city)", () => {
    expect(findChinaProvinceOrCityByCode("320000")).toMatchObject({ level: "province", name: "江苏省" });
    expect(findChinaProvinceOrCityByCode("320100")).toMatchObject({ level: "city", name: "南京市" });
    expect(findChinaProvinceOrCityByCode("310000")).toMatchObject({ level: "province", name: "上海市" });
    expect(findChinaProvinceOrCityByCode("999999")).toBeNull();
    expect(findChinaProvinceOrCityByCode(null)).toBeNull();
    expect(findChinaProvince("320100")).toBeNull();
  });

  it("finds by full or short name", () => {
    expect(findChinaProvinceOrCityByName("江苏")?.code).toBe("320000");
    expect(findChinaProvinceOrCityByName("江苏省")?.code).toBe("320000");
    expect(findChinaProvinceOrCityByName("南京")?.code).toBe("320100");
    expect(findChinaProvinceOrCityByName("南京市")?.code).toBe("320100");
    expect(findChinaProvinceOrCityByName(" 内蒙古 ")?.code).toBe("150000");
    expect(findChinaProvinceOrCityByName("内蒙古自治区")?.code).toBe("150000");
    expect(findChinaProvinceOrCityByName("广西")?.code).toBe("450000");
    expect(findChinaProvinceOrCityByName("恩施")?.code).toBe("422800");
    expect(findChinaProvinceOrCityByName("不存在")).toBeNull();
    expect(findChinaProvinceOrCityByName("")).toBeNull();
  });

  it("separates levels when a name is both a province and a city", () => {
    expect(findChinaProvinceOrCityByName("吉林")).toMatchObject({ level: "province", code: "220000" });
    expect(findChinaProvinceOrCityByName("吉林", { level: "city" })).toMatchObject({ level: "city", code: "220200" });
    expect(findChinaProvinceOrCityByName("海南", { level: "city" })).toMatchObject({ code: "632500" });
    expect(findChinaProvinceOrCityByName("上海", { level: "city" })).toMatchObject({ level: "city", code: "310000" });
    expect(findChinaProvinceOrCityByName("南京", { level: "province" })).toBeNull();
    expect(findChinaProvinceOrCityByName("南京", { provinceCode: "320000" })?.code).toBe("320100");
    expect(findChinaProvinceOrCityByName("南京", { provinceCode: "440000" })).toBeNull();
  });

  it("builds Tianditu admin codes as 156 + the 6-digit code", () => {
    expect(provinceOrCityAdminCode("320100")).toBe("156320100");
    expect(provinceOrCityAdminCode("320000")).toBe("156320000");
    expect(provinceOrCityAdminCode("310000")).toBe("156310000");
    expect(provinceOrCityAdminCode("123456")).toBeNull();
    expect(provinceOrCityAdminCode(undefined)).toBeNull();
  });

  it("formats names for a province / city code pair", () => {
    expect(chinaRegionNames("320000", "320100")).toEqual(["江苏省", "南京市"]);
    expect(chinaRegionNames("320000", "320100", { short: true })).toEqual(["江苏", "南京"]);
    expect(chinaRegionNames("320000")).toEqual(["江苏省"]);
    expect(chinaRegionNames("320000", "440300")).toEqual(["江苏省"]);
    expect(chinaRegionNames("310000", "310000")).toEqual(["上海市"]);
    expect(chinaRegionNames("999999")).toEqual([]);
  });
});
