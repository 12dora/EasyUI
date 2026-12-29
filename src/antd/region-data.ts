/**
 * 中国行政区划数据与查询函数(省 / 地级),供 `RegionCascader` 与宿主的地区字段校验使用。
 *
 * 数据:`region-china-divisions.json`,GB/T 2260《中华人民共和国行政区划代码》公开标准数据,
 * 34 个省级(含 4 个直辖市、5 个自治区、香港 / 澳门、台湾)、333 个地级(地级市 / 地区 / 自治州 / 盟);
 * 由 npm 包 `china-division`(MIT,数据取自国家统计局《统计用区划和城乡划分代码》截止 2023-06-30)生成,
 * 区县(第三级)在另一个懒加载的数据文件里,见 `region-counties.ts`;
 * 另列入省直辖县级行政区划(济源 419001、仙桃 429004、海南 469xxx、新疆兵团城市 659xxx 等,共 32 个),
 * 它们在 GB/T 2260 里挂在「省直辖县级行政区划」(419000 等)下,实务中当作「市」选用,`directCounty` 为 true。
 *
 * 直辖市(北京 / 天津 / 上海 / 重庆)、香港、澳门、台湾是「单级地区」:只选省级,没有可选的下级城市。
 * 这些地区的城市就是它自己(城市代码 = 省级代码,名称相同),`isSingleLevelRegion(code)` 判断。
 *
 * 全部查询只读内存索引,不联网。代码一律 6 位字符串(保留前导零语义,如 `110000`)。
 */

import data from "./region-china-divisions.json";

/** 省级:省 / 自治区 / 直辖市 / 特别行政区。 */
export interface ChinaProvince {
  level: "province";
  /** 6 位 GB/T 2260 代码,如 `330000`。 */
  code: string;
  /** 官方全称,如「浙江省」。 */
  name: string;
  /** 简称,如「浙江」。 */
  short: string;
  /** 单级地区(直辖市 / 香港 / 澳门 / 台湾):没有可选的下级城市。 */
  singleLevel: boolean;
}

/** 地级(含省直辖县级):单级地区的「城市」就是它自己(代码、名称与省级相同)。 */
export interface ChinaCity {
  level: "city";
  /** 6 位 GB/T 2260 代码,如 `320100`。 */
  code: string;
  /** 官方全称,如「南京市」。 */
  name: string;
  /** 简称,如「南京」。 */
  short: string;
  /** 所属省级代码。 */
  provinceCode: string;
  /** 省直辖县级行政区划(如济源市、定安县):不是地级单位,但在省下作为「市」选用。 */
  directCounty: boolean;
}

/** 区县(第三级,区 / 县 / 县级市 / 旗):属于某个城市;直辖市的区县挂在「城市 = 它自己」下。 */
export interface ChinaCounty {
  level: "county";
  /** 6 位代码,如 `320102`。 */
  code: string;
  /** 官方全称,如「玄武区」。 */
  name: string;
  /** 简称:去掉末尾「区 / 县 / 市 / 旗」(剩下不足 2 字、自治县 / 自治旗不去),如「玄武」。同名区县很多(各地都有「鼓楼区」),按名称找时须限定所属城市。 */
  short: string;
  /** 所属城市代码(直辖市为省级代码)。 */
  cityCode: string;
  /** 所属省级代码。 */
  provinceCode: string;
}

/** 省或市(不含区县)。 */
export type ChinaProvinceOrCity = ChinaProvince | ChinaCity;

/** 省、市或区县。 */
export type ChinaRegion = ChinaProvinceOrCity | ChinaCounty;

interface RawProvince {
  code: string;
  name: string;
  short: string;
  cities: readonly (readonly string[])[];
}

/** 单级地区:直辖市、特别行政区、台湾省(数据集没有台湾的地级清单)。 */
const SINGLE_LEVEL: ReadonlySet<string> = new Set(["110000", "120000", "310000", "500000", "710000", "810000", "820000"]);

/** 数据来源说明,宿主可在「关于 / 数据口径」里引用。 */
export const CHINA_DIVISION_SOURCE: string = data.source;

const PROVINCES: readonly ChinaProvince[] = (data.provinces as readonly RawProvince[]).map((p) => ({
  level: "province",
  code: p.code,
  name: p.name,
  short: p.short,
  singleLevel: SINGLE_LEVEL.has(p.code),
}));

function selfCity(province: ChinaProvince): ChinaCity {
  return { level: "city", code: province.code, name: province.name, short: province.short, provinceCode: province.code, directCounty: false };
}

const CITIES_BY_PROVINCE = new Map<string, readonly ChinaCity[]>(
  (data.provinces as readonly RawProvince[]).map((raw, index) => {
    const province = PROVINCES[index];
    if (province.singleLevel) return [province.code, [selfCity(province)]] as const;
    const cities = raw.cities.map(([code, name, short]): ChinaCity => ({ level: "city", code, name, short, provinceCode: province.code, directCounty: !code.endsWith("00") }));
    return [province.code, cities] as const;
  }),
);

const BY_CODE = new Map<string, ChinaProvinceOrCity>();
const CITY_BY_CODE = new Map<string, ChinaCity>();
for (const province of PROVINCES) {
  BY_CODE.set(province.code, province);
  for (const city of CITIES_BY_PROVINCE.get(province.code) ?? []) CITY_BY_CODE.set(city.code, city);
}

/** 全部省级,按代码升序。 */
export function listChinaProvinces(): readonly ChinaProvince[] {
  return PROVINCES;
}

/** 某省的城市(地级 + 省直辖县级),按代码升序;单级地区返回仅含它自己的一项;代码不是省级返回空数组。 */
export function listChinaCities(provinceCode: string): readonly ChinaCity[] {
  return CITIES_BY_PROVINCE.get(provinceCode) ?? [];
}

/** 全部城市(含单级地区自身),按代码升序;统计与校验用。 */
export function listAllChinaCities(): readonly ChinaCity[] {
  return PROVINCES.flatMap((province) => CITIES_BY_PROVINCE.get(province.code) ?? []);
}

/** 按省级代码取省。 */
export function findChinaProvince(code: string | null | undefined): ChinaProvince | null {
  const found = code ? BY_CODE.get(code.trim()) : undefined;
  return found?.level === "province" ? found : null;
}

/** 按城市代码取城市;单级地区的代码(如 `310000`)取到「城市 = 它自己」。 */
export function findChinaCity(code: string | null | undefined): ChinaCity | null {
  return (code && CITY_BY_CODE.get(code.trim())) || null;
}

/** 按代码取省或城市(不含区县;要区县用 `region-counties.ts` 里同名的三级版本);单级地区的代码按省级返回(要城市用 `findChinaCity`)。 */
export function findChinaProvinceOrCityByCode(code: string | null | undefined): ChinaProvinceOrCity | null {
  const key = code?.trim();
  if (!key) return null;
  return BY_CODE.get(key) ?? CITY_BY_CODE.get(key) ?? null;
}

const PROVINCE_BY_NAME = new Map<string, ChinaProvince>();
const CITY_BY_NAME = new Map<string, ChinaCity[]>();
for (const province of PROVINCES) {
  for (const key of [province.name, province.short]) PROVINCE_BY_NAME.set(key, province);
  for (const city of CITIES_BY_PROVINCE.get(province.code) ?? []) {
    for (const key of new Set([city.name, city.short])) CITY_BY_NAME.set(key, [...(CITY_BY_NAME.get(key) ?? []), city]);
  }
}

export interface FindChinaRegionByNameOptions {
  /** 只找省 / 市 / 区县;不给时先省后市(「吉林」「海南」既是省也是市 / 州,这时取省,要市须明说 `city`)。找区县必须明说 `county` 并给 `cityCode`。 */
  level?: "province" | "city" | "county";
  /** 找市时限定所属省(重名保险,当前数据里城市简称全国唯一)。 */
  provinceCode?: string;
  /** 找区县时所属的城市代码(直辖市为省级代码):同名区县全国到处都是,不限定不找。 */
  cityCode?: string;
}

/**
 * 按名称找:全称或简称都行(「江苏」「江苏省」「南京」「南京市」「内蒙古」「内蒙古自治区」)。
 * 单级地区在 `level: "city"` 下找到「城市 = 它自己」(「上海」→ 310000)。找不到返回 null。
 * 本函数只管省和市(`level: "county"` 返回 null);要找区县用 `region-counties.ts` 里同名的三级版本。
 */
export function findChinaProvinceOrCityByName(name: string | null | undefined, options: FindChinaRegionByNameOptions = {}): ChinaProvinceOrCity | null {
  const key = (name ?? "").replace(/\s+/g, "");
  const { level, provinceCode } = options;
  if (!key || level === "county") return null;
  if (level !== "city" && !provinceCode) {
    const province = PROVINCE_BY_NAME.get(key);
    if (province) return province;
  }
  return level === "province" ? null : findCityByName(key, provinceCode);
}

function findCityByName(key: string, provinceCode: string | undefined): ChinaCity | null {
  return (CITY_BY_NAME.get(key) ?? []).find((city) => !provinceCode || city.provinceCode === provinceCode) ?? null;
}

/** 单级地区(直辖市、香港、澳门、台湾)的省级代码:只选省级,城市随省自动等于它自己。 */
export function isSingleLevelRegion(code: string | null | undefined): boolean {
  return code ? SINGLE_LEVEL.has(code.trim()) : false;
}

/** 省 / 市的天地图行政区划编码(`156` + 6 位代码);区县用 `region-counties.ts` 里同名的三级版本。 */
export function provinceOrCityAdminCode(code: string | null | undefined): string | null {
  const region = findChinaProvinceOrCityByCode(code);
  return region ? `156${region.code}` : null;
}

/** 省 / 市代码对的显示名;`short` 用简称(「江苏 / 南京」),缺省全称。单级地区只出一个名字。 */
export function chinaRegionNames(provinceCode: string | null | undefined, cityCode?: string | null, options: { short?: boolean } = {}): string[] {
  const province = findChinaProvince(provinceCode);
  if (!province) return [];
  const pick = (region: ChinaProvinceOrCity) => (options.short ? region.short : region.name);
  if (province.singleLevel) return [pick(province)];
  const city = cityCode ? findChinaCity(cityCode) : null;
  return city && city.provinceCode === province.code ? [pick(province), pick(city)] : [pick(province)];
}
