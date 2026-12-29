import type { AddressReverse, AddressSearch, AddressStaticMap, AddressToWgs84, GeoPlace, MapProjection } from "@easy-enterprise/ui/antd";
import { degreesPerPixel } from "@easy-enterprise/ui/antd";

/*
 * 地址选择页的演示替身:内存里的地点表、画出来的假地图(SVG)、固定延迟的「远程」取数函数。
 * 真实宿主把这三个函数换成自己的接口(带登录态、经地图网关);库本身不碰接口地址和 token。
 */

const PLACES: readonly GeoPlace[] = [
  { name: "示例科技园", address: "浙江省杭州市西湖区文三路 100 号", lat: 30.277861, lng: 120.130652, province: "浙江省", city: "杭州市", county: "西湖区", kind: "poi" },
  { name: "示例工业区", address: "江苏省无锡市滨湖区示例大道 8 号", lat: 31.550412, lng: 120.265108, province: "江苏省", city: "无锡市", county: "滨湖区", kind: "poi" },
  { name: "示例产业园", address: "江苏省南京市鼓楼区示例路 66 号", lat: 32.066235, lng: 118.769512, province: "江苏省", city: "南京市", county: "鼓楼区", kind: "poi" },
  { name: "示例港务大楼", address: "上海市浦东新区示例路 9 号", lat: 31.230416, lng: 121.473701, province: "上海市", city: "上海市", county: "浦东新区", kind: "poi" },
  { name: "南京市", address: "南京市", lat: 32.06, lng: 118.79, province: null, city: "南京市", county: null, kind: "area" },
  { name: "Example Plaza", address: "1 Example Street, Berlin, Germany", lat: 52.520008, lng: 13.404954, province: null, city: "Berlin", county: null, kind: "poi" },
];

/** 延迟后返回,遵守 AbortSignal(被新请求取代时立即作废)。 */
function later<T>(value: T, ms: number, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => resolve(value), ms);
    signal?.addEventListener("abort", () => {
      window.clearTimeout(timer);
      reject(new DOMException("aborted", "AbortError"));
    });
  });
}

/** 关键字命中名称或地址;国家提示 `DE` 只给柏林那条;给了行政区范围 `region` 时只留地址在该区域内的(演示用文字包含判断)。 */
export function fakeSearch(options: { configured?: boolean } = {}): AddressSearch {
  return async (query, { limit, country, region, signal }) => {
    if (options.configured === false) return later({ items: [], configured: false }, 150, signal);
    const foreign = country !== undefined && country !== "CN";
    const items = PLACES.filter((place) => (place.address.includes("Germany") === foreign) && (!region || place.address.includes(region.name)) && (place.name + place.address).toLowerCase().includes(query.toLowerCase())).slice(0, limit);
    return later({ items, configured: true }, 200, signal);
  };
}

/** 反查:固定给一条示例地址,坐标是请求点。 */
export const fakeReverse: AddressReverse = async ({ lat, lng }, { signal }) =>
  later({ place: { ...PLACES[0]!, name: "", address: `浙江省杭州市西湖区示例路 ${Math.round(Math.abs(lat * 1000)) % 99} 号`, lat, lng }, configured: true }, 150, signal);

function mapSvg(projection: MapProjection, zoom: number): string {
  const step = Math.max(20, 360 / 2 ** Math.max(1, zoom - 12));
  const lines: string[] = [];
  for (let x = 180 % step; x < 360; x += step) lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="200" />`);
  for (let y = 100 % step; y < 200; y += step) lines.push(`<line x1="0" y1="${y}" x2="360" y2="${y}" />`);
  const per = projection === "equirectangular" ? `${degreesPerPixel(zoom).toExponential(2)}°/px` : "Web Mercator";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="200" viewBox="0 0 360 200"><rect width="360" height="200" fill="#eef2f0"/><g stroke="#c5d0cb" stroke-width="1">${lines.join("")}</g>`
    + `<path d="M180 100 m-7 -18 a7 7 0 1 1 14 0 c0 8 -7 12 -7 18 c0 -6 -7 -10 -7 -18z" fill="#d1432f"/><circle cx="180" cy="82" r="2.5" fill="#fff"/>`
    + `<text x="8" y="192" font-size="11" fill="#5b6b64" font-family="sans-serif">${projection} · z${zoom} · ${per}</text></svg>`;
}

/** 画出来的假地图:图心是请求点,左下角写着投影与缩放;`attribution` 演示署名。 */
export function fakeStaticMap(options: { projection: MapProjection; attribution?: string; delayMs?: number; empty?: boolean }): AddressStaticMap {
  return async ({ zoom }, { signal }) => {
    if (options.empty) return later(null, 150, signal);
    const blob = new Blob([mapSvg(options.projection, zoom)], { type: "image/svg+xml" });
    return later({ blob, projection: options.projection, attribution: options.attribution }, options.delayMs ?? 250, signal);
  };
}

/** 演示用的假换算:GCJ-02 / BD-09 比 WGS-84 偏东北一点(真实宿主用自己的换算)。 */
export const fakeToWgs84: AddressToWgs84 = (point, system) => (system === "wgs84" ? point : { lat: point.lat - 0.0012, lng: point.lng - 0.0058 });
