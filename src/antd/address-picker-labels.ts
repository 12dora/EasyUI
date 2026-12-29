/** AddressPicker 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface AddressPickerLabels {
  /** `place` / `address` 模式的输入框占位。 */
  placeholder: string;
  /** 限定了搜索范围(`region`)时 `place` / `address` 模式的输入框占位,`{region}` 换成范围名称。 */
  scopedPlaceholder: string;
  /** `city` 模式的输入框占位。 */
  cityPlaceholder: string;
  /** 「使用当前位置」按钮。 */
  useCurrent: string;
  /** 浏览器定位失败的说明。 */
  locateFailed: string;
  /** 地图下方的操作提示,同时是地图点选区的读屏名。 */
  mapHint: string;
  /** 地图图片的读屏名。 */
  mapAlt: string;
  /** 地图加载中的占位读屏名。 */
  mapLoading: string;
  zoomIn: string;
  zoomOut: string;
  /** 清除定位(保留地址文字)。 */
  clearPin: string;
  /** 地图服务配了但上游暂时不可用时,建议下拉里的提示(不同于「无建议」);输入的文字照常保留。 */
  searchUnavailable: string;
}

export const ADDRESS_PICKER_LABEL_CATALOG: BilingualLabels<AddressPickerLabels> = {
  name: "addressPicker",
  "zh-CN": {
    placeholder: "搜索地址或地点",
    scopedPlaceholder: "在{region}内搜索",
    cityPlaceholder: "搜索城市或区县",
    useCurrent: "使用当前位置",
    locateFailed: "定位失败，请搜索地址",
    mapHint: "在地图上点选可微调位置",
    mapAlt: "地图",
    mapLoading: "正在加载地图",
    zoomIn: "放大",
    zoomOut: "缩小",
    clearPin: "清除定位",
    searchUnavailable: "地址搜索暂不可用",
  },
  en: {
    placeholder: "Search an address or place",
    scopedPlaceholder: "Search within {region}",
    cityPlaceholder: "Search a city or county",
    useCurrent: "Use current location",
    locateFailed: "Could not locate. Search an address instead.",
    mapHint: "Click the map to adjust the position",
    mapAlt: "Map",
    mapLoading: "Loading map",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    clearPin: "Clear location",
    searchUnavailable: "Address search unavailable",
  },
};
