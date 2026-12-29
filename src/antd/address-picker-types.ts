/**
 * `AddressPicker` 的数据类型与宿主注入的取数函数签名。
 * 库不读 token / API 地址:搜索、反查、静态图都由宿主以函数传入(宿主包一层自己的接口),
 * 与 `EntityPicker.load` / `ProtectedImage.load` 同一个边界。
 */
import type { LatLng, MapProjection } from "./address-picker-map-math";

/** 坐标系:`wgs84` = GPS 与天地图 / Geoapify 的原值,`gcj02` = 高德 / 腾讯 / 钉钉,`bd09` = 百度。选择器自己产生的坐标一律 WGS-84。 */
export type AddressCoordSystem = "wgs84" | "gcj02" | "bd09";

/** 一个地点:名称、地址文字、WGS-84 坐标;省 / 市 / 区县能取到时给出。`area` = 行政区(搜「南京市」),`poi` = 具体地点。 */
export interface GeoPlace {
  name: string;
  address: string;
  lat: number;
  lng: number;
  province: string | null;
  city: string | null;
  county: string | null;
  kind?: "poi" | "area";
}

/** 原值 + 坐标系的点。 */
export interface PinnedPoint {
  lat: number;
  lng: number;
  coord_system: AddressCoordSystem;
}

/** `place` 模式的值:地址文字 + 定位(没定位时坐标与坐标系为 null);选点、点图、当前位置给的都是 WGS-84。 */
export interface PlaceValue {
  address: string;
  lat: number | null;
  lng: number | null;
  coord_system: AddressCoordSystem | null;
}

/** 取出定位;没定位(坐标或坐标系缺)为 null。 */
export function pinOf(value: PlaceValue | null | undefined): PinnedPoint | null {
  if (!value || value.lat === null || value.lng === null || !value.coord_system) return null;
  return { lat: value.lat, lng: value.lng, coord_system: value.coord_system };
}

/** 搜索偏好:靠近某点优先(坐标连同坐标系一起给)。 */
export type AddressNear = PinnedPoint;

/** 搜索范围:行政区(GB/T 2260 6 位代码 + 显示名,如 `{ code: "320100", name: "南京市" }`);由网关决定怎么用(天地图按它限定区域,Geoapify 忽略)。 */
export interface AddressRegion {
  code: string;
  name: string;
}

export interface AddressSearchOptions {
  limit: number;
  /** 国家 / 地区提示(ISO 3166-1 alpha-2,如 `CN`),由网关决定走哪家服务;不给由服务按坐标 / 默认判断。 */
  country?: string;
  near?: AddressNear;
  /** 限定在某个行政区内搜索(宿主传所选的市,没有市传省);原样交给 `search`。 */
  region?: AddressRegion;
  /** 被新输入取代 / 卸载时中止。 */
  signal: AbortSignal;
}

/**
 * `configured: false` = 地图服务没配置(搜索恒空):选择器退回普通输入框。
 * `available: false` = 服务配了,但上游暂时不可用(区别于真的没搜到):选择器提示「暂不可用」、不再重复请求;缺省 = true。
 */
export interface AddressSearchResult {
  items: readonly GeoPlace[];
  configured: boolean;
  available?: boolean;
}

/** 按关键字搜地点。 */
export type AddressSearch = (query: string, options: AddressSearchOptions) => Promise<AddressSearchResult>;

/** `configured` / `available` 含义同 `AddressSearchResult`:`available: false` = 上游暂时不可用,不是「这个点没有地点」。 */
export interface AddressReverseResult {
  place: GeoPlace | null;
  configured: boolean;
  available?: boolean;
}

/** 坐标反查地点;`point` 带坐标系(选择器自己发的都是 WGS-84)。 */
export type AddressReverse = (point: PinnedPoint, options: { signal?: AbortSignal }) => Promise<AddressReverseResult>;

export interface StaticMapRequest extends PinnedPoint {
  /** 图片像素宽高。 */
  w: number;
  h: number;
  zoom: number;
}

/** 静态图结果:图、图片用的投影(点图换算按它走)、需要署名时的署名文字(如「© OpenStreetMap」)。 */
export interface StaticMapResult {
  blob: Blob;
  projection: MapProjection;
  attribution?: string | null;
}

/** 以请求点为图心、带标记的静态图;服务没有图(未配置、204)时为 null。宿主自己带登录态取图。 */
export type AddressStaticMap = (request: StaticMapRequest, options: { signal: AbortSignal }) => Promise<StaticMapResult | null>;

/** 宿主的坐标系换算:把存着的 GCJ-02 / BD-09 点换成 WGS-84,供地图定图心与显示坐标。 */
export type AddressToWgs84 = (point: LatLng, system: AddressCoordSystem) => LatLng;
