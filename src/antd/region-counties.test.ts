/**
 * 区县数据与三级查询。用户风险:直辖市的区挂错地方(上海下选不到浦东新区)、同名区县(各地的「鼓楼区」)被猜成别处、
 * 区县代码给天地图限定范围时拼错、不设区的市(东莞)被塞进一个同名的假区县。
 */
import { describe, expect, it } from "vitest";

import data from "./region-china-counties.json";
import { chinaRegionPathNames, findChinaCounty, findChinaRegionByCode, findChinaRegionByName, listChinaCounties, tiandituAdminCode } from "./region-counties";
import { findChinaCity, listAllChinaCities } from "./region-data";

describe("county dataset", () => {
  const raw = data.counties as Record<string, string[][]>;

  it("hangs every county list on a real city (municipalities on their own province code) with matching code prefixes", () => {
    const rows = Object.entries(raw);
    expect(rows.length).toBe(333);
    for (const [cityCode, list] of rows) {
      expect(findChinaCity(cityCode)).not.toBeNull();
      const municipality = ["110000", "120000", "310000", "500000"].includes(cityCode);
      for (const [code, name] of list) {
        expect(code).toMatch(/^\d{6}$/);
        expect(code.startsWith(municipality ? cityCode.slice(0, 2) : cityCode.slice(0, 4))).toBe(true);
        expect(name.length).toBeGreaterThan(1);
      }
    }
    const all = rows.flatMap(([, list]) => list.map(([code]) => code));
    expect(all.length).toBe(2942);
    expect(new Set(all).size).toBe(all.length);
  });

  it("never lists a fake county that just repeats its city's name", () => {
    for (const city of listAllChinaCities()) for (const county of listChinaCounties(city.code)) expect(county.name).not.toBe(city.name);
  });

  it("lists hand-checked cities", () => {
    expect(listChinaCounties("320100").map((c) => c.name)).toEqual(["玄武区", "秦淮区", "建邺区", "鼓楼区", "浦口区", "栖霞区", "雨花台区", "江宁区", "六合区", "溧水区", "高淳区"]);
    const shanghai = listChinaCounties("310000");
    expect(shanghai).toHaveLength(16);
    expect(shanghai.find((c) => c.code === "310115")).toMatchObject({ name: "浦东新区", cityCode: "310000", provinceCode: "310000", level: "county" });
    const chongqing = listChinaCounties("500000").map((c) => c.name);
    expect(chongqing).toHaveLength(38);
    expect(chongqing).toEqual(expect.arrayContaining(["万州区", "城口县", "彭水苗族土家族自治县"]));
    expect(listChinaCounties("110000")).toHaveLength(16);
  });

  it("has no counties for cities without districts, directly administered county-level cities and Taiwan / Hong Kong / Macao", () => {
    for (const code of ["441900", "442000", "460400", "620200", "419001", "659011", "710000", "810000", "820000", "330000", "999999", ""]) expect(listChinaCounties(code)).toEqual([]);
    expect(listChinaCounties(null)).toEqual([]);
  });
});

describe("three-level lookups", () => {
  it("finds counties by code, and still finds provinces and cities", () => {
    expect(findChinaCounty("320102")).toMatchObject({ name: "玄武区", short: "玄武", cityCode: "320100", provinceCode: "320000" });
    expect(findChinaRegionByCode("320102")).toMatchObject({ level: "county", name: "玄武区" });
    expect(findChinaRegionByCode("320100")).toMatchObject({ level: "city" });
    expect(findChinaRegionByCode("320000")).toMatchObject({ level: "province" });
    expect(findChinaRegionByCode("310115")).toMatchObject({ level: "county", cityCode: "310000" });
    expect(findChinaRegionByCode("999999")).toBeNull();
    expect(findChinaCounty("320100")).toBeNull();
  });

  it("derives short names: drops 区 / 县 / 市 / 旗, keeps autonomous counties and names that would become one character", () => {
    expect(findChinaCounty("320583")?.short).toBe("昆山");
    expect(findChinaCounty("321023")?.short).toBe("宝应");
    expect(findChinaCounty("500240")).toMatchObject({ name: "石柱土家族自治县", short: "石柱土家族自治县" });
    const short = (code: string) => findChinaCounty(code)?.short;
    expect(short("150721")).toBe("阿荣");
  });

  it("finds a county by name only within a given city (same-name districts exist everywhere)", () => {
    expect(findChinaRegionByName("玄武区", { level: "county", cityCode: "320100" })?.code).toBe("320102");
    expect(findChinaRegionByName("玄武", { level: "county", cityCode: "320100" })?.code).toBe("320102");
    expect(findChinaRegionByName("玄武区", { level: "county" })).toBeNull();
    expect(findChinaRegionByName("玄武区", { level: "county", cityCode: "320500" })).toBeNull();
    expect(findChinaRegionByName("浦东新区", { level: "county", cityCode: "310000" })?.code).toBe("310115");
    const gulou = (cityCode: string) => findChinaRegionByName("鼓楼区", { level: "county", cityCode })?.code;
    expect(gulou("320100")).toBe("320106");
    expect(gulou("350100")).toBe("350102");
  });

  it("keeps province and city name lookups working", () => {
    expect(findChinaRegionByName("南京")?.code).toBe("320100");
    expect(findChinaRegionByName("江苏")?.code).toBe("320000");
    expect(findChinaRegionByName("吉林", { level: "city" })?.code).toBe("220200");
  });

  it("builds Tianditu admin codes for counties too", () => {
    expect(tiandituAdminCode("320102")).toBe("156320102");
    expect(tiandituAdminCode("320100")).toBe("156320100");
    expect(tiandituAdminCode("320000")).toBe("156320000");
    expect(tiandituAdminCode("320199")).toBeNull();
  });

  it("formats names for a code array, skipping the repeated city of a municipality", () => {
    expect(chinaRegionPathNames(["320000", "320100", "320102"])).toEqual(["江苏省", "南京市", "玄武区"]);
    expect(chinaRegionPathNames(["320000", "320100", "320102"], { short: true })).toEqual(["江苏", "南京", "玄武"]);
    expect(chinaRegionPathNames(["310000", "310000", "310115"])).toEqual(["上海市", "浦东新区"]);
    expect(chinaRegionPathNames(["310000", "310000"])).toEqual(["上海市"]);
    expect(chinaRegionPathNames(["320000", "320100"])).toEqual(["江苏省", "南京市"]);
    expect(chinaRegionPathNames(["320000", "320100", "320506"])).toEqual(["江苏省", "南京市"]);
    expect(chinaRegionPathNames(["320000", "440300", "440304"])).toEqual(["江苏省"]);
    expect(chinaRegionPathNames(["999999"])).toEqual([]);
    expect(chinaRegionPathNames(null)).toEqual([]);
  });
});
