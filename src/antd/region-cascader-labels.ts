/** RegionCascader 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface RegionCascaderLabels {
  /** 省份下拉的占位。 */
  provincePlaceholder: string;
  /** 城市下拉的占位。 */
  cityPlaceholder: string;
  /** 还没选省份时城市下拉(禁用)的占位。 */
  cityNeedProvince: string;
  /** 搜不到匹配地区。 */
  empty: string;
  /** 区县下拉的占位。 */
  countyPlaceholder: string;
  /** 还没选城市时区县下拉(禁用)的占位。 */
  countyNeedCity: string;
  /** 所选城市没有区县可选(不设区的市、省直辖县级)时区县下拉(禁用)的占位。 */
  countyNone: string;
  /** 省份下拉的读屏名。 */
  provinceAria: string;
  /** 城市下拉的读屏名。 */
  cityAria: string;
  /** 区县下拉的读屏名。 */
  countyAria: string;
}

export const REGION_CASCADER_LABEL_CATALOG: BilingualLabels<RegionCascaderLabels> = {
  name: "regionCascader",
  "zh-CN": {
    provincePlaceholder: "选择省份",
    cityPlaceholder: "选择城市",
    cityNeedProvince: "请先选择省份",
    empty: "无匹配地区",
    provinceAria: "省份",
    cityAria: "城市",
    countyPlaceholder: "区县",
    countyNeedCity: "请先选择城市",
    countyNone: "无区县可选",
    countyAria: "区县",
  },
  en: {
    provincePlaceholder: "Select a province",
    cityPlaceholder: "Select a city",
    cityNeedProvince: "Select a province first",
    empty: "No matching region",
    provinceAria: "Province",
    cityAria: "City",
    countyPlaceholder: "County",
    countyNeedCity: "Select a city first",
    countyNone: "No counties to choose",
    countyAria: "County",
  },
};
