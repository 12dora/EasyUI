// @vitest-environment happy-dom
/**
 * 地址选择的行政区范围。用户风险:选了南京市,地址建议却搜遍全国;范围换了建议还停在旧范围;
 * 网关对某个范围回「不可用」后,换范围也不再搜索;范围写在占位里却压掉了宿主自己的占位。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { AddressPicker } from "./address-picker";
import type { AddressSearch, GeoPlace } from "./address-picker-types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../primitives/use-geolocation", () => ({ useGeolocation: () => ({ phase: "idle", location: null, failure: null, locate: vi.fn(), reset: vi.fn() }) }));

const PLACE: GeoPlace = { name: "示例大厦", address: "江苏省南京市鼓楼区中山路 1 号", lat: 32, lng: 118.8, province: "江苏省", city: "南京市", county: "鼓楼区", kind: "poi" };
const DEBOUNCE = 20;
const NANJING = { code: "320100", name: "南京市" };
const JIANGSU = { code: "320000", name: "江苏省" };

const search = vi.fn<AddressSearch>();
let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion();
  search.mockReset();
  search.mockResolvedValue({ items: [PLACE], configured: true });
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

async function type(text: string) {
  const input = view?.host.querySelector("input");
  if (!input) throw new Error("no input");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  await act(async () => {
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle(DEBOUNCE + 30);
}

const placeholder = () => view?.host.querySelector(".ant-select-placeholder")?.textContent;

describe("AddressPicker · region scope", () => {
  it.each(["address", "place", "city"] as const)("passes the region to search in %s mode", async (mode) => {
    view = await mount(<AddressPicker mode={mode} search={search} region={NANJING} debounceMs={DEBOUNCE} testId="ap" />);
    await type("中山路");
    expect(search).toHaveBeenCalledWith("中山路", expect.objectContaining({ region: NANJING }));
  });

  it("sends no region when none is given", async () => {
    view = await mount(<AddressPicker mode="address" search={search} debounceMs={DEBOUNCE} testId="ap" />);
    await type("中山路");
    expect(search.mock.calls[0][1].region).toBeUndefined();
  });

  it("uses the region that is current at search time after the host changes it (city picked later)", async () => {
    view = await mount(<AddressPicker mode="address" search={search} region={JIANGSU} debounceMs={DEBOUNCE} testId="ap" />);
    await type("中山路");
    await view.rerender(<AddressPicker mode="address" search={search} region={NANJING} debounceMs={DEBOUNCE} testId="ap" />);
    await type("中山路 1");
    expect(search.mock.calls.map((call) => call[1].region)).toEqual([JIANGSU, NANJING]);
  });

  it("shows the scope subtly in the placeholder, for address and place modes", async () => {
    view = await mount(<AddressPicker mode="address" search={search} region={NANJING} testId="ap" />);
    expect(placeholder()).toBe("在南京市内搜索");
    await view.unmount();
    view = await mount(<AddressPicker mode="place" search={search} region={JIANGSU} testId="ap" />);
    expect(placeholder()).toBe("在江苏省内搜索");
  });

  it("keeps the normal placeholder without a region, the host's own placeholder, and the city-mode placeholder", async () => {
    view = await mount(<AddressPicker mode="address" search={search} testId="ap" />);
    expect(placeholder()).toBe("搜索地址或地点");
    await view.unmount();
    view = await mount(<AddressPicker mode="address" search={search} region={NANJING} placeholder="填写门牌地址" testId="ap" />);
    expect(placeholder()).toBe("填写门牌地址");
    await view.unmount();
    view = await mount(<AddressPicker mode="city" search={search} region={JIANGSU} testId="ap" />);
    expect(placeholder()).toBe("搜索城市或区县");
  });

  it("uses the English scoped copy, and lets the host override it", async () => {
    view = await mount(<AddressPicker mode="address" search={search} region={{ code: "320100", name: "Nanjing" }} locale="en" testId="ap" />);
    expect(placeholder()).toBe("Search within Nanjing");
    await view.unmount();
    view = await mount(<AddressPicker mode="address" search={search} region={NANJING} labels={{ scopedPlaceholder: "仅限{region}" }} testId="ap" />);
    expect(placeholder()).toBe("仅限南京市");
  });

  it("retries a search the gateway rejected once the region changes", async () => {
    search.mockImplementation(async (_query, { region }) => (region?.code === "320000" ? { items: [], configured: false } : { items: [PLACE], configured: true }));
    const render = (region: typeof JIANGSU) => <AddressPicker mode="address" search={search} region={region} debounceMs={DEBOUNCE} testId="ap" />;
    view = await mount(render(JIANGSU));
    await type("中山路");
    await type("中山路 1");
    expect(search).toHaveBeenCalledTimes(1);
    await view.rerender(render(NANJING));
    await type("中山路 2");
    expect(search).toHaveBeenCalledTimes(2);
  });
});
