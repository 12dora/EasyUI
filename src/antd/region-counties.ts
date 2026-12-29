/**
 * 区县(第三级)数据与三级查询函数。区县清单是单独的数据文件(`region-china-counties.json`,约 2900 条),
 * 与省 / 市数据(`region-data.ts`)分开:只用到省 / 市的宿主不会带上它;`RegionCascader` 的 `levels={3}` 才懒加载本模块。
 *
 * - 区县挂在城市下;直辖市的区县(上海的浦东新区、重庆的万州区和城口县等)挂在「城市 = 它自己」下,城市代码 = 省级代码;
 * - 省直辖县级(济源、仙桃、海南各县…)本身已是县级,当作「市」,没有下级区县;
 * - 东莞、中山、儋州、嘉峪关等不设区的市没有区县清单;台湾 / 香港 / 澳门没有区县数据;这些城市的区县是空列表(区县本来就是选填);
 * - 数据来源同 `region-data.ts`(npm 包 `china-division`,MIT,国家统计局统计用区划代码,截止 2023-06-30)。
 *
 * 本文件也给出带区县的 `findChinaRegionByCode` / `findChinaRegionByName` / `tiandituAdminCode`(对外导出的就是这几个三级版本)。
 */

import data from "./region-china-counties.json";
import {
  findChinaCity,
  findChinaProvince,
  findChinaProvinceOrCityByCode,
  findChinaProvinceOrCityByName,
  provinceOrCityAdminCode,
  type ChinaCity,
  type ChinaCounty,
  type ChinaRegion,
  type FindChinaRegionByNameOptions,
} from "./region-data";

const RAW = data.counties as Readonly<Record<string, readonly (readonly string[])[]>>;

/** 区县简称:去掉末尾「区 / 县 / 市 / 旗」,剩下不足 2 字或是自治县 / 自治旗时保持全称。 */
function countyShort(name: string): string {
  if (/自治[县旗]$/u.test(name)) return name;
  const short = name.replace(/[区县市旗]$/u, "");
  return short.length >= 2 ? short : name;
}

const BY_CITY = new Map<string, readonly ChinaCounty[]>();
let byCode: Map<string, ChinaCounty> | null = null;

/** 某城市的区县(直辖市传省级代码),按代码升序;没有区县清单的城市 / 非城市代码返回空数组。 */
export function listChinaCounties(cityCode: string | null | undefined): readonly ChinaCounty[] {
  const key = cityCode?.trim() ?? "";
  const cached = BY_CITY.get(key);
  if (cached) return cached;
  const city = findChinaCity(key);
  const rows = city ? (RAW[key] ?? []) : [];
  const list = rows.map(([code, name]): ChinaCounty => ({ level: "county", code, name, short: countyShort(name), cityCode: key, provinceCode: city?.provinceCode ?? "" }));
  BY_CITY.set(key, list);
  return list;
}

function countyIndex(): Map<string, ChinaCounty> {
  if (!byCode) {
    byCode = new Map();
    for (const cityCode of Object.keys(RAW)) for (const county of listChinaCounties(cityCode)) byCode.set(county.code, county);
  }
  return byCode;
}

/** 按代码取区县。 */
export function findChinaCounty(code: string | null | undefined): ChinaCounty | null {
  return (code && countyIndex().get(code.trim())) || null;
}

/** 按代码取省 / 市 / 区县(单级地区的代码按省级返回)。 */
export function findChinaRegionByCode(code: string | null | undefined): ChinaRegion | null {
  return findChinaProvinceOrCityByCode(code) ?? findChinaCounty(code);
}

/**
 * 按名称找:省 / 市同 `region-data.ts`(全称或简称);`level: "county"` 在 `cityCode` 的区县里找全称或简称(「玄武区」「玄武」),
 * 全称优先;不给 `cityCode` 或找不到返回 null(同名区县全国到处都是,不限定城市就不猜)。
 */
export function findChinaRegionByName(name: string | null | undefined, options: FindChinaRegionByNameOptions = {}): ChinaRegion | null {
  if (options.level !== "county") return findChinaProvinceOrCityByName(name, options);
  const key = (name ?? "").replace(/\s+/g, "");
  if (!key || !options.cityCode) return null;
  const list = listChinaCounties(options.cityCode);
  return list.find((c) => c.name === key) ?? list.find((c) => c.short === key) ?? null;
}

/** 天地图行政区划编码:`156` + 6 位代码(南京市 `320100` → `156320100`,玄武区 `320102` → `156320102`);代码不在数据集里返回 null。 */
export function tiandituAdminCode(code: string | null | undefined): string | null {
  return provinceOrCityAdminCode(code) ?? (findChinaCounty(code) ? `156${code?.trim()}` : null);
}

/**
 * 省 / 市 / 区县代码数组(`RegionCascader` 的值)的显示名:`["320000","320100","320102"]` → 江苏省 / 南京市 / 玄武区;
 * 单级地区不重复城市(`["310000","310000","310115"]` → 上海市 / 浦东新区);`short` 用简称。
 * 认不出的部分及其后面的都不出(区县不属于所选城市也不出)。
 */
export function chinaRegionPathNames(value: readonly string[] | null | undefined, options: { short?: boolean } = {}): string[] {
  const province = findChinaProvince(value?.[0]);
  if (!province) return [];
  const city = cityIn(province.code, value?.[1]);
  const county = countyIn(province.singleLevel ? province.code : city?.code, value?.[2]);
  const regions = [province, province.singleLevel ? null : city, county];
  return regions.filter((region) => region !== null).map((region) => (options.short ? region.short : region.name));
}

/** 属于该城市的区县,否则 null。 */
function countyIn(cityCode: string | undefined, code: string | undefined): ChinaCounty | null {
  const county = findChinaCounty(code);
  return county && county.cityCode === cityCode ? county : null;
}

/** 属于该省的城市,否则 null。 */
function cityIn(provinceCode: string, code: string | undefined): ChinaCity | null {
  const city = findChinaCity(code);
  return city && city.provinceCode === provinceCode ? city : null;
}
