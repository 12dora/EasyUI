/**
 * `@easy-enterprise/ui/antd/china-regions` —— 中国行政区划数据(GB/T 2260 省 / 市 / 区县)的查询函数与类型,纯数据。
 * 不加载 antd 与 React:宿主的地区换算 / 校验逻辑从这里引入,不必经地区选择器所在的 `@easy-enterprise/ui/antd` 整桶;后者同名再导出。
 */

export {
  CHINA_DIVISION_SOURCE,
  chinaRegionNames,
  findChinaCity,
  findChinaProvince,
  isSingleLevelRegion,
  listAllChinaCities,
  listChinaCities,
  listChinaProvinces,
  type ChinaCity,
  type ChinaCounty,
  type ChinaProvince,
  type ChinaProvinceOrCity,
  type ChinaRegion,
  type FindChinaRegionByNameOptions,
} from "./region-data";
export { chinaRegionPathNames, findChinaCounty, findChinaRegionByCode, findChinaRegionByName, listChinaCounties, tiandituAdminCode } from "./region-counties";
export type { AddressRegion } from "./address-picker-types";
