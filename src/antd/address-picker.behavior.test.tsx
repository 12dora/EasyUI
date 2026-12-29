// @vitest-environment happy-dom
/**
 * 地址选择。用户风险:选了地点却没存坐标;点图微调后坐标偏到别处(换了地图服务的投影)或地址文字没跟着变;
 * 搜不到时手填的文字被吞掉;服务没配地图时输入框卡在「无建议」;晚到的定位 / 反查把用户刚选的点或手写的字冲掉;
 * 地图加载时整块塌掉又弹开。渲染真实 antd AutoComplete;取数函数、定位、图片换成替身。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { AddressPicker } from "./address-picker";
import { degreesPerPixel, latLngToPixel, pixelToLatLng } from "./address-picker-map-math";
import type { AddressReverse, AddressSearch, AddressStaticMap, AddressToWgs84, GeoPlace, PlaceValue, StaticMapResult } from "./address-picker-types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const geo = vi.hoisted(() => ({ value: { phase: "idle", location: null as null | { latitude: number; longitude: number }, failure: null, locate: vi.fn(), reset: vi.fn() } }));
vi.mock("../primitives/use-geolocation", () => ({ useGeolocation: () => geo.value }));
vi.mock("../upload/protected-image", () => ({
  ProtectedImage: ({ alt, testId }: { alt: string; testId?: string }) => <span data-test-id={testId}>{alt}</span>,
}));

const PLACE: GeoPlace = { name: "示例大厦", address: "浙江省杭州市西湖区文三路 1 号", lat: 30.2741234, lng: 120.1551234, province: "浙江省", city: "杭州市", county: "西湖区", kind: "poi" };
const DEBOUNCE = 20;
const PNG = new Blob(["png"], { type: "image/png" });
const EQUIRECT: StaticMapResult = { blob: PNG, projection: "equirectangular" };

const search = vi.fn<AddressSearch>();
const reverse = vi.fn<AddressReverse>();
const staticMap = vi.fn<AddressStaticMap>();
let view: MountedView | null = null;
let seen: PlaceValue | null | string = null;

beforeEach(() => {
  installReducedMotion();
  for (const fn of [search, reverse, staticMap]) fn.mockReset();
  search.mockResolvedValue({ items: [PLACE], configured: true });
  reverse.mockResolvedValue({ place: null, configured: true });
  staticMap.mockResolvedValue(EQUIRECT);
  geo.value = { ...geo.value, phase: "idle", location: null, locate: vi.fn(), reset: vi.fn() };
  seen = null;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const q = (id: string) => view?.host.querySelector<HTMLElement>(`[data-test-id="${id}"]`) ?? null;
const optionTexts = () => Array.from(document.body.querySelectorAll(".ant-select-item-option")).map((el) => el.textContent ?? "");

async function type(id: string, text: string) {
  const input = q(id)?.querySelector("input");
  if (!input) throw new Error(`no input under ${id}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  await act(async () => {
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle(DEBOUNCE + 30);
}

async function pickFirst() {
  const option = document.body.querySelector(".ant-select-item-option");
  if (!option) throw new Error("no suggestion");
  await act(async () => {
    for (const name of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) option.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true }));
  });
  await settle();
}

async function press(el: HTMLElement | null) {
  await act(async () => el?.click());
  await settle();
}

function mockImageRect() {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 360, height: 200, right: 360, bottom: 200, x: 0, y: 0, toJSON: () => ({}) });
}

async function clickMap(x: number, y: number) {
  await act(async () => q("ap-map-click")?.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: x, clientY: y, detail: 1 })));
  await settle();
}

interface HarnessProps { initial: PlaceValue | null; toWgs84?: AddressToWgs84; withMap?: boolean; locale?: "en" }

function PlaceHarness({ initial, toWgs84, withMap = true, locale }: HarnessProps) {
  const [value, setValue] = useState<PlaceValue | null>(initial);
  return (
    <AddressPicker mode="place" value={value} onChange={(next) => { seen = next; setValue(next); }} search={search} reverse={reverse} staticMap={withMap ? staticMap : undefined}
      toWgs84={toWgs84} debounceMs={DEBOUNCE} locale={locale} testId="ap" />
  );
}

function TextHarness({ mode, onPick, cityTexts }: { mode: "address" | "city"; onPick?: (place: GeoPlace) => void; cityTexts?: (place: GeoPlace) => readonly string[] }) {
  const [value, setValue] = useState("");
  return <AddressPicker mode={mode} value={value} onChange={(next) => { seen = next; setValue(next); }} onPick={onPick} cityTexts={cityTexts} search={search} reverse={reverse} debounceMs={DEBOUNCE} testId="ap" />;
}

const PIN = { address: "旧地址", lat: 30.25, lng: 120.15, coord_system: "wgs84" } as const;

describe("AddressPicker · place · search and pin", () => {
  it("searches through the injected function, then picking a suggestion pins it in WGS-84 and shows the map", async () => {
    view = await mount(<PlaceHarness initial={null} />);
    await type("ap-input", "文三路");
    expect(search).toHaveBeenCalledWith("文三路", expect.objectContaining({ limit: 8, signal: expect.any(AbortSignal) }));
    expect(optionTexts()).toEqual(["浙江省杭州市西湖区文三路 1 号 示例大厦"]);
    await pickFirst();
    expect(seen).toEqual({ address: "浙江省杭州市西湖区文三路 1 号 示例大厦", lat: 30.274123, lng: 120.155123, coord_system: "wgs84" });
    expect(q("ap-coords")?.textContent).toBe("30.274123, 120.155123");
    expect(q("ap-map-image")).not.toBeNull();
    expect(staticMap).toHaveBeenCalledWith({ lat: 30.274123, lng: 120.155123, coord_system: "wgs84", w: 360, h: 200, zoom: 16 }, { signal: expect.any(AbortSignal) });
  });

  it("passes the country hint and the near point to search", async () => {
    const near = { lat: 30.25, lng: 120.15, coord_system: "gcj02" } as const;
    view = await mount(<AddressPicker mode="address" search={search} country="DE" near={near} debounceMs={DEBOUNCE} testId="ap" />);
    await type("ap", "Berlin");
    expect(search).toHaveBeenCalledWith("Berlin", expect.objectContaining({ country: "DE", near }));
  });

  it("keeps free text without a pin, and clearing the pin keeps the text", async () => {
    search.mockResolvedValue({ items: [], configured: true });
    view = await mount(<PlaceHarness initial={PIN} />);
    await press(q("ap-clear"));
    expect(seen).toEqual({ address: "旧地址", lat: null, lng: null, coord_system: null });
    await type("ap-input", "车间东门");
    expect(seen).toEqual({ address: "车间东门", lat: null, lng: null, coord_system: null });
    expect(q("ap-map")).toBeNull();
    await type("ap-input", "");
    expect(seen).toBeNull();
  });

  it("falls back to a plain input when the map service is not configured", async () => {
    search.mockResolvedValue({ items: [], configured: false });
    staticMap.mockResolvedValue(null);
    view = await mount(<PlaceHarness initial={null} />);
    await type("ap-input", "示例路");
    await type("ap-input", "示例路 2 号");
    expect(search).toHaveBeenCalledTimes(1);
    expect(seen).toEqual({ address: "示例路 2 号", lat: null, lng: null, coord_system: null });
  });

  it("shows no map without a staticMap function, and hides it when the service has no image", async () => {
    view = await mount(<PlaceHarness initial={PIN} withMap={false} />);
    expect(q("ap-coords")?.textContent).toBe("30.250000, 120.150000");
    expect(q("ap-map")).toBeNull();
    await view.unmount();
    staticMap.mockResolvedValue(null);
    view = await mount(<PlaceHarness initial={PIN} />);
    await settle();
    expect(q("ap-map")).toBeNull();
  });
});

describe("AddressPicker · place · map", () => {
  it("clicking the map moves the pin by the image's degrees per pixel and refreshes the address", async () => {
    reverse.mockResolvedValue({ place: { ...PLACE, name: "", address: "浙江省杭州市西湖区新地址" }, configured: true });
    mockImageRect();
    view = await mount(<PlaceHarness initial={PIN} />);
    await settle();
    await clickMap(280, 50);
    const d = degreesPerPixel(16);
    const value = seen as PlaceValue;
    expect(value.lat).toBeCloseTo(30.25 + 50 * d, 6);
    expect(value.lng).toBeCloseTo(120.15 + 100 * d, 6);
    expect(value).toMatchObject({ coord_system: "wgs84", address: "浙江省杭州市西湖区新地址" });
    expect(reverse).toHaveBeenCalledWith({ lat: value.lat, lng: value.lng, coord_system: "wgs84" }, { signal: expect.any(AbortSignal) });
    expect(geo.value.reset).toHaveBeenCalled();
  });

  it("converts the click with the projection the map service returned (web mercator)", async () => {
    staticMap.mockResolvedValue({ blob: PNG, projection: "web_mercator", attribution: "© OpenStreetMap" });
    mockImageRect();
    view = await mount(<PlaceHarness initial={PIN} />);
    await settle();
    expect(q("ap-attribution")?.textContent).toBe("© OpenStreetMap");
    await clickMap(280, 50);
    const expected = pixelToLatLng({ center: { lat: 30.25, lng: 120.15 }, zoom: 16, width: 360, height: 200, projection: "web_mercator" }, 280, 50);
    expect(seen).toMatchObject(expected);
    expect(latLngToPixel({ center: { lat: 30.25, lng: 120.15 }, zoom: 16, width: 360, height: 200, projection: "web_mercator" }, expected).y).toBeCloseTo(50, 0);
    expect((seen as PlaceValue).lat).not.toBeCloseTo(30.25 + 50 * degreesPerPixel(16), 5);
  });

  it("scales the click from the displayed size back to the 360×200 image", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 10, top: 20, width: 180, height: 100, right: 190, bottom: 120, x: 10, y: 20, toJSON: () => ({}) });
    view = await mount(<PlaceHarness initial={PIN} />);
    await settle();
    await clickMap(10 + 90, 20 + 50);
    expect(seen).toMatchObject({ lat: 30.25, lng: 120.15 });
  });

  it("ignores keyboard-triggered clicks (no pointer position)", async () => {
    mockImageRect();
    view = await mount(<PlaceHarness initial={PIN} />);
    await settle();
    await act(async () => q("ap-map-click")?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 })));
    expect(seen).toBeNull();
  });

  it("zooms in and out within range", async () => {
    view = await mount(<PlaceHarness initial={{ ...PIN, address: "" }} />);
    await settle();
    await press(q("ap-zoom-in"));
    expect(staticMap).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: 17 }), expect.anything());
    await press(q("ap-zoom-out"));
    await press(q("ap-zoom-out"));
    expect(staticMap).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: 15 }), expect.anything());
  });

  it("keeps a fixed-size placeholder while the image loads, then swaps in the map", async () => {
    let finish: (result: StaticMapResult) => void = () => undefined;
    staticMap.mockReturnValue(new Promise<StaticMapResult>((resolve) => { finish = resolve; }));
    view = await mount(<PlaceHarness initial={PIN} />);
    await settle();
    expect(q("ap-map-pending")?.className).toContain("aspect-[9/5]");
    expect(q("ap-zoom-in")).not.toBeNull();
    expect(q("ap-map-click")).toBeNull();
    await act(async () => finish(EQUIRECT));
    await settle();
    expect(q("ap-map-pending")).toBeNull();
    expect(q("ap-map-click")).not.toBeNull();
  });
});

describe("AddressPicker · place · stored pins in other coordinate systems", () => {
  const GCJ: PlaceValue = { address: "总部", lat: 39.91640428150164, lng: 116.41024449916938, coord_system: "gcj02" };
  const toWgs84: AddressToWgs84 = () => ({ lat: 39.915, lng: 116.404 });

  it("asks for the map in the stored system, shows WGS-84 coordinates and centers the click on the converted point", async () => {
    mockImageRect();
    view = await mount(<PlaceHarness initial={GCJ} toWgs84={toWgs84} />);
    await settle();
    expect(staticMap).toHaveBeenCalledWith(expect.objectContaining({ lat: GCJ.lat, lng: GCJ.lng, coord_system: "gcj02" }), expect.anything());
    expect(q("ap-coords")?.textContent).toBe("39.915000, 116.404000");
    await clickMap(180, 100);
    expect(seen).toEqual({ address: "总部", lat: 39.915, lng: 116.404, coord_system: "wgs84" });
  });

  it("without a host conversion the pin can be seen but not clicked to a wrong point", async () => {
    mockImageRect();
    view = await mount(<PlaceHarness initial={GCJ} />);
    await settle();
    expect(q("ap-coords")).toBeNull();
    await clickMap(280, 50);
    expect(seen).toBeNull();
  });
});

describe("AddressPicker · place · current location and late replies", () => {
  const FIX = { latitude: 30.12345678, longitude: 120.98765432 };

  async function relocate() {
    geo.value = { ...geo.value, phase: "done", location: FIX };
    await view?.rerender(<PlaceHarness initial={null} />);
    await settle();
  }

  it("uses the current GPS fix as a WGS-84 pin and fills the address from the reverse lookup", async () => {
    reverse.mockResolvedValue({ place: PLACE, configured: true });
    view = await mount(<PlaceHarness initial={null} />);
    await press(q("ap-locate"));
    expect(geo.value.locate).toHaveBeenCalled();
    await relocate();
    expect(seen).toEqual({ address: "浙江省杭州市西湖区文三路 1 号 示例大厦", lat: 30.123457, lng: 120.987654, coord_system: "wgs84" });
  });

  it("picking a suggestion or clearing the pin cancels a GPS fix that is still refining", async () => {
    view = await mount(<PlaceHarness initial={PIN} />);
    await press(q("ap-clear"));
    expect(geo.value.reset).toHaveBeenCalledTimes(1);
    await type("ap-input", "文三路");
    await pickFirst();
    expect(geo.value.reset).toHaveBeenCalledTimes(2);
    expect(seen).toMatchObject({ lat: 30.274123, lng: 120.155123 });
  });

  it("drops a reverse reply that arrives after the user typed a different address", async () => {
    let reply: (result: Awaited<ReturnType<AddressReverse>>) => void = () => undefined;
    reverse.mockReturnValue(new Promise((resolve) => { reply = resolve; }));
    mockImageRect();
    view = await mount(<PlaceHarness initial={PIN} />);
    await settle();
    await clickMap(280, 50);
    await type("ap-input", "我手写的地址");
    await act(async () => reply({ place: { ...PLACE, name: "", address: "反查出的地址" }, configured: true }));
    await settle();
    expect(seen).toMatchObject({ address: "我手写的地址", coord_system: "wgs84" });
  });

  it("drops the reply of an earlier move when the pin has moved again", async () => {
    const replies: Array<(result: Awaited<ReturnType<AddressReverse>>) => void> = [];
    reverse.mockImplementation((_point, options) => new Promise((resolve, reject) => {
      replies.push(resolve);
      options.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    }));
    mockImageRect();
    view = await mount(<PlaceHarness initial={PIN} />);
    await settle();
    await clickMap(280, 50);
    await clickMap(100, 150);
    const second = seen as PlaceValue;
    await act(async () => replies[0]?.({ place: { ...PLACE, name: "", address: "第一次的地址" }, configured: true }));
    await act(async () => replies[1]?.({ place: { ...PLACE, name: "", address: "第二次的地址" }, configured: true }));
    await settle();
    expect(seen).toEqual({ ...second, address: "第二次的地址" });
  });
});

describe("AddressPicker · address / city", () => {
  async function pickIn(mode: "address" | "city", props: { onPick?: (place: GeoPlace) => void; cityTexts?: (place: GeoPlace) => readonly string[] } = {}) {
    view = await mount(<TextHarness mode={mode} {...props} />);
    await type("ap", "文三路");
    await pickFirst();
  }

  it("fills the address text and hands the region to onPick", async () => {
    const onPick = vi.fn();
    await pickIn("address", { onPick });
    expect(seen).toBe("浙江省杭州市西湖区文三路 1 号 示例大厦");
    expect(onPick).toHaveBeenCalledWith(PLACE);
    expect(reverse).not.toHaveBeenCalled();
    expect(q("ap-map")).toBeNull();
  });

  it("looks up the region by coordinates when the picked place has none", async () => {
    const bare = { ...PLACE, province: null, city: null, county: null };
    search.mockResolvedValue({ items: [bare], configured: true });
    reverse.mockResolvedValue({ place: { ...PLACE, name: "别处" }, configured: true });
    const onPick = vi.fn();
    await pickIn("address", { onPick });
    expect(reverse).toHaveBeenCalledWith({ lat: bare.lat, lng: bare.lng, coord_system: "wgs84" }, {});
    expect(onPick).toHaveBeenCalledWith({ ...bare, province: "浙江省", city: "杭州市", county: "西湖区" });
  });

  it("suggests only cities and counties in city mode, and keeps typed text", async () => {
    const area = { ...PLACE, name: "南京市", address: "南京市", province: null, county: null, city: "南京市", kind: "area" as const };
    search.mockResolvedValue({ items: [PLACE, { ...PLACE, county: "上城区" }, area, { ...area, city: null, county: "鼓楼区" }], configured: true });
    view = await mount(<TextHarness mode="city" />);
    await type("ap", "杭州");
    expect(optionTexts()).toEqual(["杭州市", "杭州市西湖区", "杭州市上城区", "南京市", "鼓楼区"]);
    await type("ap", "某个小镇");
    expect(seen).toBe("某个小镇");
  });

  it("lets the host choose the city wording (e.g. without the trailing 市)", async () => {
    view = await mount(<TextHarness mode="city" cityTexts={(place) => [(place.city ?? "").replace(/市$/, "")]} />);
    await type("ap", "杭州");
    expect(optionTexts()).toEqual(["杭州"]);
  });

  it("falls back to a plain input when the service is not configured", async () => {
    search.mockResolvedValue({ items: [], configured: false });
    view = await mount(<TextHarness mode="address" />);
    await type("ap", "示例路");
    await type("ap", "示例路 2 号");
    expect(search).toHaveBeenCalledTimes(1);
    expect(seen).toBe("示例路 2 号");
  });
});

describe("AddressPicker · a rejected search context", () => {
  const render = (country: string, near?: { lat: number; lng: number; coord_system: "wgs84" }) =>
    <AddressPicker mode="address" search={search} country={country} near={near} debounceMs={DEBOUNCE} testId="ap" />;

  beforeEach(() => {
    // 网关对外国查询回 configured:false(如 foreign_not_allowed),对国内正常。
    search.mockImplementation(async (_query, { country }) => (country === "DE" ? { items: [], configured: false } : { items: [PLACE], configured: true }));
  });

  it("stops searching in the rejected context, and tries again when the country changes", async () => {
    view = await mount(render("DE"));
    await type("ap", "Berlin");
    await type("ap", "Berlin 1");
    expect(search).toHaveBeenCalledTimes(1);
    await view.rerender(render("CN"));
    await type("ap", "文三路");
    expect(search).toHaveBeenCalledTimes(2);
    expect(optionTexts()).toEqual(["浙江省杭州市西湖区文三路 1 号 示例大厦"]);
  });

  it("goes back to being rejected, and retries, each time the country returns to the rejected one", async () => {
    view = await mount(render("DE"));
    await type("ap", "Berlin");
    await view.rerender(render("CN"));
    await view.rerender(render("DE"));
    await type("ap", "Hamburg");
    expect(search).toHaveBeenCalledTimes(2);
    await type("ap", "Hamburg 1");
    expect(search).toHaveBeenCalledTimes(2);
  });

  it("also retries when the near point moves", async () => {
    view = await mount(render("DE", { lat: 52.5, lng: 13.4, coord_system: "wgs84" }));
    await type("ap", "Berlin");
    await view.rerender(render("DE", { lat: 30.2, lng: 120.1, coord_system: "wgs84" }));
    await type("ap", "Berlin 1");
    expect(search).toHaveBeenCalledTimes(2);
  });
});

describe("AddressPicker · labels and form wiring", () => {
  it("uses the English catalog and lets the host override single keys", async () => {
    view = await mount(<AddressPicker mode="place" search={search} locale="en" labels={{ useCurrent: "Locate me" }} testId="ap" />);
    expect(q("ap-locate")?.textContent).toBe("Locate me");
    expect(view.host.querySelector(".ant-select-placeholder")?.textContent).toBe("Search an address or place");
  });

  it("defaults to Chinese copy", async () => {
    view = await mount(<AddressPicker mode="city" search={search} testId="ap" />);
    expect(view.host.querySelector(".ant-select-placeholder")?.textContent).toBe("搜索城市或区县");
  });

  it("wires into Field: the label points at the input and the error state lands on it", async () => {
    view = await mount(
      <Field label="地址" error="必填">
        <AddressPicker mode="address" search={search} testId="ap" />
      </Field>,
    );
    const input = view.host.querySelector("input");
    expect(view.host.querySelector("label")?.getAttribute("for")).toBe(input?.id);
    expect(input?.getAttribute("aria-invalid")).toBe("true");
  });
});
