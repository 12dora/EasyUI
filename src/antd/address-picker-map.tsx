"use client";

import { useCallback, type MouseEvent } from "react";

import { useAsyncData } from "../data/use-async-data";
import { Icon } from "../icons/icon";
import { Button } from "../primitives/button";
import { Skeleton } from "../primitives/skeleton";
import { ProtectedImage } from "../upload/protected-image";
import type { AddressPickerLabels } from "./address-picker-labels";
import { clampZoom, MAP_ZOOM, PICKER_MAP_SIZE, pixelToLatLng, type LatLng, type MapProjection } from "./address-picker-map-math";
import type { AddressStaticMap, AddressToWgs84, PinnedPoint } from "./address-picker-types";

/** 点选地图所需的图心(WGS-84):WGS-84 点原样,其他坐标系要宿主给换算,没有换算就不能点选(null)。 */
export function wgs84Of(point: PinnedPoint, convert: AddressToWgs84 | undefined): LatLng | null {
  if (point.coord_system === "wgs84") return { lat: point.lat, lng: point.lng };
  return convert ? convert({ lat: point.lat, lng: point.lng }, point.coord_system) : null;
}

interface Props {
  labels: AddressPickerLabels;
  point: PinnedPoint;
  zoom: number;
  onZoom: (zoom: number) => void;
  /** 点在图上:新位置(WGS-84,6 位小数)。 */
  onMove: (point: LatLng) => void;
  staticMap: AddressStaticMap;
  toWgs84?: AddressToWgs84;
  testId: string;
}

/**
 * 屏幕点击 → 图片像素 → 经纬度:按图片实际显示尺寸缩放回 360×200,图心换成 WGS-84 后按图片的投影换算;
 * 键盘触发(无坐标)与无法换成 WGS-84 的图心不动。
 */
function clickedPoint(event: MouseEvent<HTMLElement>, center: LatLng | null, zoom: number, projection: MapProjection): LatLng | null {
  const rect = event.currentTarget.getBoundingClientRect();
  if (!center || event.detail === 0 || rect.width <= 0 || rect.height <= 0) return null;
  const x = ((event.clientX - rect.left) * PICKER_MAP_SIZE.w) / rect.width;
  const y = ((event.clientY - rect.top) * PICKER_MAP_SIZE.h) / rect.height;
  return pixelToLatLng({ center, zoom, width: PICKER_MAP_SIZE.w, height: PICKER_MAP_SIZE.h, projection }, x, y);
}

/**
 * 以定位点为图心、带标记的静态地图;点图上任意处把定位移过去,右上角放大 / 缩小,需要署名时图下方显示署名。
 * 每个(点, 缩放)一份独立的图(按键重新挂载),上一张在途的请求随卸载中止;
 * 图在路上时占着同样大小的骨架(整块不塌),没有图(未配置、204、出错)时整块不显示。
 */
export function PlaceMap(props: Props) {
  const { point, zoom } = props;
  return <MapImage key={`${point.lat},${point.lng},${point.coord_system},${zoom}`} {...props} />;
}

const FRAME = "block aspect-[9/5] w-full overflow-hidden rounded-[var(--radius-control)] border border-hairline";

function MapImage({ labels, point, zoom, onZoom, onMove, staticMap, toWgs84, testId }: Props) {
  const { lat, lng, coord_system: system } = point;
  const load = useCallback((signal: AbortSignal) => staticMap({ lat, lng, coord_system: system, ...PICKER_MAP_SIZE, zoom }, { signal }), [staticMap, lat, lng, system, zoom]);
  const map = useAsyncData(load, true);
  const result = map.error ? null : map.data;
  if (!map.loading && !result) return null;
  const click = (event: MouseEvent<HTMLButtonElement>) => {
    const next = result ? clickedPoint(event, wgs84Of(point, toWgs84), zoom, result.projection) : null;
    if (next) onMove(next);
  };
  return (
    <div className="relative w-full max-w-[360px]" data-test-id={`${testId}-map`}>
      {result ? (
        <button type="button" className={`${FRAME} cursor-crosshair`} onClick={click} aria-label={labels.mapHint} data-test-id={`${testId}-map-click`}>
          <ProtectedImage src={`geo:${lat},${lng},${system},${zoom}`} alt={labels.mapAlt} load={() => Promise.resolve(result.blob)} retry={false} className="h-full w-full" testId={`${testId}-map-image`} />
        </button>
      ) : (
        <span role="img" aria-busy="true" aria-label={labels.mapLoading} className={FRAME} data-test-id={`${testId}-map-pending`}>
          <Skeleton shape="rect" width="100%" height="100%" delayMs={0} />
        </span>
      )}
      <div className="absolute right-1.5 top-1.5 flex flex-col gap-1">
        <Button variant="outline" size="xs" iconOnly aria-label={labels.zoomIn} disabled={zoom >= MAP_ZOOM.max} onClick={() => onZoom(clampZoom(zoom + 1))} testId={`${testId}-zoom-in`}><Icon glyph="plus" size={14} /></Button>
        <Button variant="outline" size="xs" iconOnly aria-label={labels.zoomOut} disabled={zoom <= MAP_ZOOM.min} onClick={() => onZoom(clampZoom(zoom - 1))} testId={`${testId}-zoom-out`}><Icon glyph="minus" size={14} /></Button>
      </div>
      <p className="mt-1 text-caption text-ink-faint">{labels.mapHint}</p>
      {result?.attribution ? <p className="text-caption text-ink-faint" data-test-id={`${testId}-attribution`}>{result.attribution}</p> : null}
    </div>
  );
}
