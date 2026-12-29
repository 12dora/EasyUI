"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { FieldAutoCompleteSuggest } from "./field-adapter-autocomplete";
import type { AddressNear, AddressRegion, AddressSearch, AddressSearchResult, GeoPlace } from "./address-picker-types";

/** 每次搜索最多取的地点数。 */
const ADDRESS_SEARCH_LIMIT = 8;

/** `place` / `address` 填门牌地址,`city` 只填城市或区县。 */
export type AddressPickerMode = "place" | "address" | "city";

/** 宿主可换的「地点 → 城市候选文字」(如按 ERP 口径去掉末尾「市」)。 */
export type AddressCityTexts = (place: GeoPlace) => readonly string[];

/** 地点 → 填入输入框的地址文字:地址已含名称就只用地址,否则「地址 名称」;没有地址用名称。 */
export function placeText(place: GeoPlace): string {
  const address = place.address.trim();
  const name = place.name.trim();
  if (!address) return name;
  if (!name || address.includes(name)) return address;
  return `${address} ${name}`;
}

/** 缺省的城市候选:所在城市(直辖市取省级名),有区县时再给「城市 + 区县」(只知道区县时就是区县)。 */
function cityTexts(place: GeoPlace): string[] {
  const city = (place.city || place.province || "").trim();
  const county = place.county?.trim() ?? "";
  return [city, county && county !== city ? `${city}${county}` : ""].filter(Boolean);
}

interface SuggestSettings {
  mode: AddressPickerMode;
  search: AddressSearch;
  limit?: number;
  country?: string;
  near?: AddressNear;
  region?: AddressRegion;
  cityTexts?: AddressCityTexts;
}

function textsOf(place: GeoPlace, { mode, cityTexts: custom }: SuggestSettings): readonly string[] {
  if (mode !== "city") return [placeText(place)];
  return (custom ?? cityTexts)(place);
}

/** 搜索上下文:国家提示、「靠近」点与行政区范围都可能让网关换一家服务 / 换一种口径,换了就是另一次「是否可用」的判断。 */
function contextKey({ country, near, region }: SuggestSettings): string {
  return `${country ?? ""}|${near ? `${near.lat},${near.lng},${near.coord_system}` : ""}|${region?.code ?? ""}`;
}

/** 上游暂时不可用后,同一搜索上下文里暂停搜索的时长;过了之后下一次按键再试,成功即恢复。 */
export const UNAVAILABLE_COOLDOWN_MS = 30_000;

/** 被判「不可用」的搜索上下文:`unconfigured` = 没配服务(退回普通输入框,按上下文停用),`unavailable` = 配了但上游暂时不可用(提示,冷却到 `until`)。 */
interface Blocked {
  key: string;
  reason: "unconfigured" | "unavailable";
  until: number;
}

function blockOf(key: string, result: AddressSearchResult): Blocked | null {
  if (!result.configured) return { key, reason: "unconfigured", until: Infinity };
  return result.available === false ? { key, reason: "unavailable", until: Date.now() + UNAVAILABLE_COOLDOWN_MS } : null;
}

function coolingDown(blocked: Blocked | null, key: string): boolean {
  return blocked?.key === key && blocked.reason === "unavailable" && Date.now() < blocked.until;
}

export interface PlaceSuggest {
  suggest: FieldAutoCompleteSuggest | undefined;
  placeOf: (text: string) => GeoPlace | undefined;
  /** 当前搜索上下文里上游暂时不可用:宿主据此把下拉里的「无建议」换成不可用提示。 */
  unavailable: boolean;
  /** 冷却还没过(`unavailable` 的子集):此时按键不会发请求,「加载中」也换成不可用提示;冷却过后重试期间显示正常的「加载中」。 */
  cooling: boolean;
}

/**
 * 地点建议:返回给 `FieldAutoComplete` 的 `suggest`,并记住每条建议文字对应的地点(选中时取坐标与省市)。
 * 服务回 `configured: false`(没配地图服务,或这个国家 / 地区不开放)后,在同一搜索上下文里不再搜索,
 * `suggest` 变成 undefined —— 输入框退回普通文本框;`country` / `near` 一变(可能走另一家服务)就重新试。
 * 服务回 `available: false`(配了,但上游暂时不可用)后,冷却期内同样不再搜索,但 `suggest` 保留、恒空,`unavailable` 为 true,
 * 让用户看到「暂不可用」而不是误以为「无建议」;输入的文字照常保留。冷却过后下一次按键再搜,拿到可用结果即恢复。
 */
export function usePlaceSuggest(settings: SuggestSettings): PlaceSuggest {
  // 记下被判「不可用」的搜索上下文:上下文一变自然恢复,晚到的旧上下文回包也不会关掉新上下文。
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const context = contextKey(settings);
  const reason = blocked?.key === context ? blocked.reason : null;
  useEffect(() => {
    if (blocked !== null && blocked.key !== context) setBlocked(null);
  }, [blocked, context]);
  const blockedRef = useRef(blocked);
  useEffect(() => {
    blockedRef.current = blocked;
  });
  const found = useRef(new Map<string, GeoPlace>());
  // 宿主常传内联函数 / 对象:放进 ref,`suggest` 身份保持稳定。
  const latest = useRef(settings);
  useEffect(() => {
    latest.current = settings;
  });
  const suggest = useCallback<FieldAutoCompleteSuggest>(async (query, { signal }) => {
    const current = latest.current;
    const key = contextKey(current);
    if (coolingDown(blockedRef.current, key)) {
      found.current = new Map();
      return [];
    }
    const result = await current.search(query.trim(), { limit: current.limit ?? ADDRESS_SEARCH_LIMIT, country: current.country, near: current.near, region: current.region, signal });
    if (signal.aborted) return [];
    const block = blockOf(key, result);
    if (block) setBlocked(block);
    else if (blockedRef.current?.key === key) setBlocked(null);
    const next = new Map<string, GeoPlace>();
    for (const place of result.items) for (const text of textsOf(place, current)) if (!next.has(text)) next.set(text, place);
    found.current = next;
    return [...next.keys()];
  }, []);
  const placeOf = useCallback((text: string) => found.current.get(text), []);
  return { suggest: reason === "unconfigured" ? undefined : suggest, placeOf, unavailable: reason === "unavailable", cooling: coolingDown(blocked, context) };
}
