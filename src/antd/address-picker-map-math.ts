/**
 * 地址选择静态图的「点图 → 经纬度」换算(纯函数,不依赖 DOM / 地图 SDK)。
 *
 * 静态图服务给图时同时说明图片用的投影(由宿主的 `staticMap` 取图函数随图返回),选择器按它换算,不写死某一种:
 * - `equirectangular`(经纬度投影,天地图 `vec_c,cva_c`):经纬两向每像素都是 360 / (256 × 2^zoom) 度;
 * - `web_mercator`(标准 256 像素瓦片的墨卡托投影,Geoapify / OSM 系):世界宽 256 × 2^zoom 像素,纬向随纬度拉伸。
 * 图心是请求的中心点;传进来的坐标一律 WGS-84(CGCS2000),结果同样是 WGS-84,取 6 位小数。
 */

/** 静态图的投影。 */
export type MapProjection = "equirectangular" | "web_mercator";

export interface LatLng {
  lat: number;
  lng: number;
}

/** 点选地图的缩放级别:缺省 16(街道级),可调范围 5–18。 */
export const MAP_ZOOM = { initial: 16, min: 5, max: 18 } as const;

/** 点选地图的尺寸(像素),与类名 `max-w-[360px] aspect-[9/5]` 一致。 */
export const PICKER_MAP_SIZE = { w: 360, h: 200 } as const;

/** 存库精度:6 位小数(约 0.1 米)。 */
const PRECISION = 1e6;

/** 墨卡托能表示的最大纬度。 */
const MERCATOR_MAX_LAT = 85.05112878;

const DEGREE = Math.PI / 180;

export interface MapView {
  /** 图心(WGS-84)。 */
  center: LatLng;
  zoom: number;
  /** 图片像素宽高。 */
  width: number;
  height: number;
  projection: MapProjection;
}

/** 经纬度投影:该缩放级别下每像素的度数(经纬两向相同)。 */
export function degreesPerPixel(zoom: number): number {
  return 360 / (256 * 2 ** zoom);
}

/** 坐标取 6 位小数。 */
export function roundCoordinate(value: number): number {
  return Math.round(value * PRECISION) / PRECISION;
}

/** 缩放级别夹在可调范围内。 */
export function clampZoom(zoom: number): number {
  return Math.min(MAP_ZOOM.max, Math.max(MAP_ZOOM.min, Math.round(zoom)));
}

/** 墨卡托世界的像素边长。 */
function worldSize(zoom: number): number {
  return 256 * 2 ** zoom;
}

/** 墨卡托:经度 → 世界像素 x。 */
function mercatorX(lng: number, size: number): number {
  return ((lng + 180) / 360) * size;
}

/** 墨卡托:纬度 → 世界像素 y(向南增大)。 */
function mercatorY(lat: number, size: number): number {
  const sin = Math.sin(Math.min(MERCATOR_MAX_LAT, Math.max(-MERCATOR_MAX_LAT, lat)) * DEGREE);
  return (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size;
}

/** 经度折回 [-180, 180)。 */
function wrapLongitude(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/** 墨卡托:世界像素 → 经纬度。 */
function mercatorPoint(x: number, y: number, size: number): LatLng {
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) / DEGREE;
  return { lat, lng: wrapLongitude((x / size) * 360 - 180) };
}

function equirectangularPoint(view: MapView, x: number, y: number): LatLng {
  const d = degreesPerPixel(view.zoom);
  return { lat: view.center.lat - (y - view.height / 2) * d, lng: view.center.lng + (x - view.width / 2) * d };
}

function mercatorPointAt(view: MapView, x: number, y: number): LatLng {
  const size = worldSize(view.zoom);
  return mercatorPoint(mercatorX(view.center.lng, size) + (x - view.width / 2), mercatorY(view.center.lat, size) + (y - view.height / 2), size);
}

/** 图上像素点 (x, y)(左上角为原点,单位为图片像素)→ 经纬度(WGS-84),取 6 位小数。 */
export function pixelToLatLng(view: MapView, x: number, y: number): LatLng {
  const point = view.projection === "web_mercator" ? mercatorPointAt(view, x, y) : equirectangularPoint(view, x, y);
  return { lat: roundCoordinate(point.lat), lng: roundCoordinate(point.lng) };
}

/** 经纬度(WGS-84)→ 图上像素点,`pixelToLatLng` 的反算(测试与标记定位用);图外的点给出超出图宽高的坐标。 */
export function latLngToPixel(view: MapView, point: LatLng): { x: number; y: number } {
  if (view.projection === "web_mercator") {
    const size = worldSize(view.zoom);
    return {
      x: view.width / 2 + mercatorX(point.lng, size) - mercatorX(view.center.lng, size),
      y: view.height / 2 + mercatorY(point.lat, size) - mercatorY(view.center.lat, size),
    };
  }
  const d = degreesPerPixel(view.zoom);
  return { x: view.width / 2 + (point.lng - view.center.lng) / d, y: view.height / 2 - (point.lat - view.center.lat) / d };
}
