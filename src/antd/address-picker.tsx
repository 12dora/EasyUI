"use client";

/**
 * `AddressPicker`:地址选择(`FormField` 的直接子控件,与 `EntityPicker` 一样接 `value` / `onChange` 和表单接线属性)。
 *
 * - `place`:搜索建议 → 选中定位 → 下方静态地图带标记,点图微调(反查刷新地址文字)、缩放、「使用当前位置」;只填文字不定位也可以;
 * - `address`:搜索建议填地址文字并把省市区交给 `onPick`,不出地图;
 * - `city`:只建议城市 / 区县。
 *
 * 库不碰宿主接口:`search` / `reverse` / `staticMap` 由宿主以函数注入(带登录态、带网关)。
 * 服务回 `configured: false`(没配地图服务)时退回普通文本框(`place` 模式仍可用当前位置定位);
 * 回 `available: false`(上游暂时不可用)时下拉提示「地址搜索暂不可用」(不是「无建议」),不再重复请求,输入照常。
 * 选择器自己产生的坐标一律 WGS-84;浏览器定位的原值就是 WGS-84。
 */

import { useCallback, useEffect, useRef, useState, type FocusEventHandler } from "react";

import type { UiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { Icon } from "../icons/icon";
import { useGeolocation, type GeolocationModel } from "../primitives/use-geolocation";
import { useDefaultLabels } from "../use-default-labels";
import { FieldAutoComplete, type FieldAutoCompleteProps } from "./field-adapter-autocomplete";
import type { FieldAutoCompleteLabels } from "./field-adapter-autocomplete-labels";
import { withFormFieldDefaultSpan } from "./form-field-traits";
import { ADDRESS_PICKER_LABEL_CATALOG, type AddressPickerLabels } from "./address-picker-labels";
import { MAP_ZOOM, roundCoordinate, type LatLng } from "./address-picker-map-math";
import { PlaceMap, wgs84Of } from "./address-picker-map";
import { placeText, usePlaceSuggest, type AddressCityTexts, type PlaceSuggest } from "./address-picker-suggest";
import { pinOf, type AddressNear, type AddressRegion, type AddressReverse, type AddressSearch, type AddressStaticMap, type AddressToWgs84, type GeoPlace, type PinnedPoint, type PlaceValue } from "./address-picker-types";

/** 两种模式共有的:取数函数、表单接线属性、文案。 */
interface CommonProps extends Pick<FieldAutoCompleteProps, "id" | "aria-describedby" | "aria-invalid" | "aria-required" | "status" | "size" | "ref" | "className" | "disabled"> {
  /** 按关键字搜地点(宿主注入)。 */
  search: AddressSearch;
  /** 坐标反查地点:`place` 模式点图 / 当前位置后刷新地址文字,`address` 模式补全建议缺的省市区。不给就不反查。 */
  reverse?: AddressReverse;
  /** 国家 / 地区提示(ISO alpha-2),原样交给 `search`。 */
  country?: string;
  /** 靠近某点优先,原样交给 `search`。 */
  near?: AddressNear;
  /** 限定在某个行政区内搜索(如所选的市,没有市传省),原样交给 `search`,并在占位里淡淡写明范围(「在南京市内搜索」);自己给了 `placeholder` 以它为准。 */
  region?: AddressRegion;
  maxLength?: number;
  placeholder?: string;
  /** 搜索建议的防抖,默认 250ms。 */
  debounceMs?: number;
  onBlur?: FocusEventHandler<HTMLElement>;
  testId?: string;
  labels?: Partial<AddressPickerLabels>;
  locale?: UiLocale;
}

interface PlaceProps extends CommonProps {
  mode: "place";
  value?: PlaceValue | null;
  onChange?: (value: PlaceValue | null) => void;
  /** 静态地图(宿主注入);不给就不出地图。 */
  staticMap?: AddressStaticMap;
  /** 已存着的 GCJ-02 / BD-09 定位要在 WGS-84 的图上显示和点选,须给宿主的坐标系换算;不给时这类定位不出坐标、不能点选。 */
  toWgs84?: AddressToWgs84;
}

interface TextProps extends CommonProps {
  /** `address` 门牌地址、`city` 城市或区县:值是文字,没有匹配时照样可以手填。 */
  mode: "address" | "city";
  value?: string | null;
  onChange?: (value: string) => void;
  /** 选中一条建议:带省 / 市 / 区县,供调用方回填所在地区。 */
  onPick?: (place: GeoPlace) => void;
  /** 宿主的城市口径(如去掉末尾「市」);缺省取所在城市原名,有区县时再加「城市区县」。 */
  cityTexts?: AddressCityTexts;
}

export type AddressPickerProps = PlaceProps | TextProps;

/** 在 `FormField` 里缺省占整行(`full`)。 */
export const AddressPicker = /* @__PURE__ */ withFormFieldDefaultSpan(function AddressPicker(props: AddressPickerProps) {
  return props.mode === "place" ? <PlacePicker {...props} /> : <TextPicker {...props} />;
}, "full");

/** 搜索结果里的具体地点常不带省市:没有时按坐标反查补上(查不到就用原样)。 */
async function withRegion(place: GeoPlace, reverse: AddressReverse | undefined): Promise<GeoPlace> {
  if (!reverse || place.province || place.city || place.county) return place;
  try {
    const { place: found } = await reverse({ lat: place.lat, lng: place.lng, coord_system: "wgs84" }, {});
    return found ? { ...place, province: found.province, city: found.city, county: found.county } : place;
  } catch {
    return place;
  }
}

/** 限定了搜索范围时的占位(「在南京市内搜索」),否则普通占位。 */
function scopedPlaceholder(t: AddressPickerLabels, region: AddressRegion | undefined): string {
  const name = region?.name.trim();
  return name ? t.scopedPlaceholder.replace("{region}", name) : t.placeholder;
}

/** 上游暂不可用时,下拉里的「无建议」换成不可用提示;冷却期内按键不再请求,「加载中」也换掉(不闪),冷却过后的重试照常显示「加载中」。 */
function unavailableLabels(t: AddressPickerLabels, { unavailable, cooling }: Pick<PlaceSuggest, "unavailable" | "cooling">): Partial<FieldAutoCompleteLabels> | undefined {
  if (!unavailable) return undefined;
  return cooling ? { loading: t.searchUnavailable, empty: t.searchUnavailable } : { empty: t.searchUnavailable };
}

function TextPicker({ mode, value, onChange, onPick, placeholder, testId, labels, locale, search, reverse, country, near, region, cityTexts, ...control }: TextProps) {
  const t = useDefaultLabels(ADDRESS_PICKER_LABEL_CATALOG, labels, locale);
  const suggestion = usePlaceSuggest({ mode, search, country, near, region, cityTexts });
  const select = (text: string) => {
    const place = suggestion.placeOf(text);
    if (place && onPick) void withRegion(place, reverse).then(onPick);
  };
  return (
    <FieldAutoComplete {...control} locale={locale} value={value ?? ""} onChange={(text) => onChange?.(text)} suggest={suggestion.suggest} labels={unavailableLabels(t, suggestion)} onSelect={select}
      placeholder={placeholder ?? (mode === "city" ? t.cityPlaceholder : scopedPlaceholder(t, region))} testId={testId} />
  );
}

/** 空地址且没定位 = 没填(null)。 */
function normalized(value: PlaceValue): PlaceValue | null {
  return !value.address.trim() && value.lat === null ? null : value;
}

/**
 * 最新值的引用:同一次事件里先后触发的「选中」与「输入」(antd 选中后还会以同一文字回调 onChange)都基于刚发出的值,
 * 不会用这次渲染时的旧值把定位冲掉;反查晚到时也据此判断定位是否已经变了。
 */
function useLatestPlace(value: PlaceValue | null | undefined, onChange: PlaceProps["onChange"]) {
  const latest = useRef<PlaceValue | null>(value ?? null);
  const change = useRef(onChange);
  useEffect(() => {
    latest.current = value ?? null;
    change.current = onChange;
  });
  const read = useCallback(() => latest.current, []);
  const emit = useCallback((next: PlaceValue) => {
    latest.current = normalized(next);
    change.current?.(latest.current);
  }, []);
  return { read, emit };
}

/**
 * 把定位移到某点(WGS-84),再按新点反查地址刷新文字。新的移动中止上一次反查;
 * 晚到的结果在定位已变、或用户在这之后又改了地址文字时丢弃(不覆盖用户手写的字)。
 */
function useMovePin({ read, emit }: ReturnType<typeof useLatestPlace>, reverse: AddressReverse | undefined) {
  const pending = useRef<AbortController | null>(null);
  const reverseRef = useRef(reverse);
  useEffect(() => {
    reverseRef.current = reverse;
    return () => pending.current?.abort();
  }, [reverse]);
  return useCallback((point: LatLng) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const address = read()?.address ?? "";
    emit({ address, lat: point.lat, lng: point.lng, coord_system: "wgs84" });
    reverseRef.current?.({ lat: point.lat, lng: point.lng, coord_system: "wgs84" }, { signal: controller.signal }).then((result) => {
      const now = read();
      if (controller.signal.aborted || !result.place || !now || now.lat !== point.lat || now.lng !== point.lng || now.address !== address) return;
      emit({ ...now, address: placeText(result.place) });
    }, () => undefined);
  }, [read, emit]);
}

/** 「使用当前位置」:浏览器定位(GPS 原值即 WGS-84),每得到一个更准的点就移过去。 */
function useCurrentLocation(move: (point: LatLng) => void) {
  const geo = useGeolocation();
  const fix = geo.location;
  useEffect(() => {
    if (fix) move({ lat: roundCoordinate(fix.latitude), lng: roundCoordinate(fix.longitude) });
  }, [fix, move]);
  return geo;
}

/**
 * 打字(保留定位,只换文字)、选中建议(定到该点)、清除定位(保留文字)。
 * 选中与清除都表示用户已自己定了位置:作废浏览器定位(在途的、还会更准的那一次不能再把定位拉回 GPS 点)。
 */
function usePlaceEdits(place: ReturnType<typeof useLatestPlace>, placeOf: (text: string) => GeoPlace | undefined, geo: GeolocationModel) {
  const type = (text: string) => {
    const now = place.read();
    if ((now?.address ?? "") === text) return;
    place.emit({ address: text, lat: now?.lat ?? null, lng: now?.lng ?? null, coord_system: now?.coord_system ?? null });
  };
  const select = (text: string) => {
    const picked = placeOf(text);
    if (!picked) return;
    geo.reset();
    place.emit({ address: text, lat: roundCoordinate(picked.lat), lng: roundCoordinate(picked.lng), coord_system: "wgs84" });
  };
  const clear = () => {
    geo.reset();
    place.emit({ address: place.read()?.address ?? "", lat: null, lng: null, coord_system: null });
  };
  return { type, select, clear };
}

interface ToolbarProps { t: AddressPickerLabels; shown: LatLng | null; hasPin: boolean; geo: GeolocationModel; onClear: () => void; testId: string }

/** 输入框下的一行:使用当前位置、坐标(一律按 WGS-84 显示)、清除定位、定位失败的说明。 */
function PinToolbar({ t, shown, hasPin, geo, onClear, testId }: ToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-soft">
      <Button variant="ghost" size="xs" busy={geo.phase === "locating" || geo.phase === "refining"} onClick={geo.locate} testId={`${testId}-locate`}><Icon glyph="locateFixed" size={14} />{t.useCurrent}</Button>
      {shown ? <span className="tabular-nums" data-test-id={`${testId}-coords`}>{shown.lat.toFixed(6)}, {shown.lng.toFixed(6)}</span> : null}
      {hasPin ? <Button variant="ghost" size="xs" onClick={onClear} testId={`${testId}-clear`}>{t.clearPin}</Button> : null}
      {geo.phase === "failed" ? <span data-test-id={`${testId}-locate-failed`}>{t.locateFailed}</span> : null}
    </div>
  );
}

function PlacePicker({ value, onChange, placeholder, testId = "address-picker", labels, locale, search, reverse, country, near, region, staticMap, toWgs84, ...control }: PlaceProps) {
  const t = useDefaultLabels(ADDRESS_PICKER_LABEL_CATALOG, labels, locale);
  const place = useLatestPlace(value, onChange);
  const suggestion = usePlaceSuggest({ mode: "place", search, country, near, region });
  const move = useMovePin(place, reverse);
  const geo = useCurrentLocation(move);
  const edits = usePlaceEdits(place, suggestion.placeOf, geo);
  const [zoom, setZoom] = useState<number>(MAP_ZOOM.initial);
  const pin: PinnedPoint | null = pinOf(value);
  // 点图微调同样是用户自己定了位置:作废还在路上的浏览器定位。
  const moveByMap = (point: LatLng) => {
    geo.reset();
    move(point);
  };
  return (
    <div className="flex flex-col gap-2" data-test-id={testId}>
      <FieldAutoComplete {...control} locale={locale} value={value?.address ?? ""} onChange={edits.type} suggest={suggestion.suggest} labels={unavailableLabels(t, suggestion)} onSelect={edits.select} placeholder={placeholder ?? scopedPlaceholder(t, region)} testId={`${testId}-input`} />
      <PinToolbar t={t} shown={pin ? wgs84Of(pin, toWgs84) : null} hasPin={pin !== null} geo={geo} onClear={edits.clear} testId={testId} />
      {pin && staticMap ? <PlaceMap labels={t} point={pin} zoom={zoom} onZoom={setZoom} onMove={moveByMap} staticMap={staticMap} toWgs84={toWgs84} testId={testId} /> : null}
    </div>
  );
}
