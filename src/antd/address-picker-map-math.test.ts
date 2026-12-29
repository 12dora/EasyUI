import { describe, expect, it } from "vitest";

import { clampZoom, degreesPerPixel, latLngToPixel, pixelToLatLng, roundCoordinate, type MapView } from "./address-picker-map-math";

/**
 * 静态图点选 → 经纬度。用户风险:点在图上某处,存下的坐标却偏到别处(投影弄错 = 偏几十米到几公里),
 * 距离核验与定位统计全按错的点算。两种投影都要换算对,且纯函数、不依赖 DOM。
 */
const equirect: MapView = { center: { lat: 30.25, lng: 120.15 }, zoom: 14, width: 360, height: 200, projection: "equirectangular" };
const mercator: MapView = { ...equirect, projection: "web_mercator" };

describe("pixelToLatLng · equirectangular (d = 360 / (256 · 2^z))", () => {
  it("returns the center for a click in the middle", () => {
    expect(pixelToLatLng(equirect, 180, 100)).toEqual({ lat: 30.25, lng: 120.15 });
  });

  it("matches the live check: at zoom 14, 0.01° east is about 116 px right of center", () => {
    const point = pixelToLatLng(equirect, 180 + 116.5, 100);
    expect(point.lng - 120.15).toBeCloseTo(0.01, 4);
    expect(point.lat).toBe(30.25);
  });

  it("moves north going up and south going down, by the same degrees per pixel on both axes", () => {
    const d = degreesPerPixel(16);
    const up = pixelToLatLng({ ...equirect, zoom: 16 }, 180, 0);
    const left = pixelToLatLng({ ...equirect, zoom: 16 }, 80, 100);
    expect(up.lat).toBeCloseTo(30.25 + 100 * d, 6);
    expect(left.lng).toBeCloseTo(120.15 - 100 * d, 6);
    expect(pixelToLatLng(equirect, 180, 200).lat).toBeLessThan(30.25);
  });

  it("rounds to 6 decimals", () => {
    const point = pixelToLatLng(equirect, 13, 7);
    expect(point.lat.toString().split(".")[1]?.length ?? 0).toBeLessThanOrEqual(6);
    expect(point.lng.toString().split(".")[1]?.length ?? 0).toBeLessThanOrEqual(6);
  });
});

describe("pixelToLatLng · web mercator (256 px tiles)", () => {
  it("returns the center for a click in the middle", () => {
    expect(pixelToLatLng(mercator, 180, 100)).toEqual({ lat: 30.25, lng: 120.15 });
  });

  it("is independent of the equirectangular formula: the same click lands on a different latitude", () => {
    const click = [180, 0] as const;
    const flat = pixelToLatLng({ ...equirect, zoom: 16 }, ...click);
    const round = pixelToLatLng({ ...mercator, zoom: 16 }, ...click);
    expect(round.lng).toBe(flat.lng);
    // 纬度 30°:墨卡托每像素的纬度跨度 ≈ d · cos(30°),比经纬度投影的 d 小 13%。
    const d = degreesPerPixel(16);
    expect(flat.lat - 30.25).toBeCloseTo(100 * d, 6);
    expect(round.lat - 30.25).toBeCloseTo(100 * d * Math.cos((30.25 * Math.PI) / 180), 5);
  });

  it("matches the known web-mercator world: zoom 1 is 512 px wide, 256 px east of 0° is 180°, a quarter of the height north of the equator is 66.5133°", () => {
    const world: MapView = { center: { lat: 0, lng: 0 }, zoom: 1, width: 512, height: 512, projection: "web_mercator" };
    expect(pixelToLatLng(world, 512, 256)).toEqual({ lat: 0, lng: -180 });
    expect(pixelToLatLng(world, 256 + 128, 256)).toEqual({ lat: 0, lng: 90 });
    expect(pixelToLatLng(world, 256, 128).lat).toBeCloseTo(66.513261, 5);
    expect(pixelToLatLng(world, 256, 384).lat).toBeCloseTo(-66.513261, 5);
  });

  it("keeps longitude within ±180 across the antimeridian", () => {
    const edge: MapView = { ...mercator, center: { lat: 0, lng: 179.99 }, zoom: 5 };
    expect(pixelToLatLng(edge, 360, 100).lng).toBeLessThan(0);
  });
});

describe("latLngToPixel", () => {
  it.each([equirect, mercator, { ...mercator, zoom: 18, center: { lat: 39.9, lng: 116.4 } }])("inverts pixelToLatLng ($projection, zoom $zoom)", (view) => {
    for (const [x, y] of [[10, 20], [180, 100], [350, 190]] as const) {
      const back = latLngToPixel(view, pixelToLatLng(view, x, y));
      expect(back.x).toBeCloseTo(x, 0);
      expect(back.y).toBeCloseTo(y, 0);
    }
  });

  it("puts the center in the middle of the image", () => {
    expect(latLngToPixel(mercator, mercator.center)).toEqual({ x: 180, y: 100 });
    expect(latLngToPixel(equirect, equirect.center)).toEqual({ x: 180, y: 100 });
  });
});

describe("clampZoom / roundCoordinate", () => {
  it("keeps the zoom within 5–18", () => {
    expect(clampZoom(20)).toBe(18);
    expect(clampZoom(2)).toBe(5);
    expect(clampZoom(15)).toBe(15);
  });

  it("rounds coordinates to 6 decimals", () => {
    expect(roundCoordinate(30.27412345)).toBe(30.274123);
  });
});
