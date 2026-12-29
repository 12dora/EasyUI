// @vitest-environment happy-dom
/**
 * 地址搜索的上游不可用。用户风险:上游挂了,建议框却一直写「无建议」,分不出没搜到与搜索不可用;
 * 不可用后每次按键仍打上游;提示盖住了用户输入的文字;不可用的范围换了也不重试;真的没搜到却被说成不可用。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { AddressPicker } from "./address-picker";
import { UNAVAILABLE_COOLDOWN_MS } from "./address-picker-suggest";
import type { AddressSearch, GeoPlace, PlaceValue } from "./address-picker-types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../primitives/use-geolocation", () => ({ useGeolocation: () => ({ phase: "idle", location: null, failure: null, locate: vi.fn(), reset: vi.fn() }) }));

const PLACE: GeoPlace = { name: "示例大厦", address: "江苏省南京市鼓楼区中山路 1 号", lat: 32.06, lng: 118.78, province: "江苏省", city: "南京市", county: "鼓楼区", kind: "poi" };
const DEBOUNCE = 20;
const JIANGSU = { code: "320000", name: "江苏省" };
const NANJING = { code: "320100", name: "南京市" };

const search = vi.fn<AddressSearch>();
let view: MountedView | null = null;
let seen = "";

beforeEach(() => {
  installReducedMotion();
  search.mockReset();
  seen = "";
  // 网关对江苏省(上下文)回 available:false,对南京市正常。
  search.mockImplementation(async (_query, { region }) => (region?.code === "320000" ? { items: [], configured: true, available: false } : { items: [PLACE], configured: true }));
});

afterEach(async () => {
  vi.useRealTimers();
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function Harness({ region, locale }: { region: { code: string; name: string }; locale?: "en" }) {
  const [value, setValue] = useState("");
  return <AddressPicker mode="address" value={value} onChange={(next) => { seen = next; setValue(next); }} search={search} region={region} locale={locale} debounceMs={DEBOUNCE} testId="ap" />;
}

function PlaceHarness({ region }: { region: { code: string; name: string } }) {
  const [value, setValue] = useState<PlaceValue | null>(null);
  return <AddressPicker mode="place" value={value} onChange={setValue} search={search} region={region} debounceMs={DEBOUNCE} testId="ap" />;
}

async function type(text: string) {
  const input = view?.host.querySelector("input");
  if (!input) throw new Error("no input");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  await act(async () => {
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle(DEBOUNCE + 30);
}

const statusText = () => document.body.querySelector('[data-part="status"]')?.textContent ?? null;
const optionTexts = () => Array.from(document.body.querySelectorAll(".ant-select-item-option")).map((el) => el.textContent ?? "");

describe("AddressPicker · upstream unavailable", () => {
  it("says the search is unavailable instead of 「无建议」, keeps the typed text, and stops hitting the upstream in that context", async () => {
    view = await mount(<Harness region={JIANGSU} />);
    await type("解放路");
    expect(statusText()).toBe("地址搜索暂不可用");
    await type("解放路 1");
    await type("解放路 12 号");
    expect(search).toHaveBeenCalledTimes(1);
    expect(statusText()).toBe("地址搜索暂不可用");
    expect(seen).toBe("解放路 12 号");
  });

  it("retries in the same context after the cooldown, and recovers when the upstream is back", async () => {
    // 只伪造 Date:防抖与 settle 仍走真实计时器。
    vi.useFakeTimers({ toFake: ["Date"] });
    view = await mount(<Harness region={JIANGSU} />);
    await type("解放路");
    await type("解放路 1");
    expect(search).toHaveBeenCalledTimes(1);
    search.mockResolvedValue({ items: [PLACE], configured: true });
    vi.setSystemTime(Date.now() + UNAVAILABLE_COOLDOWN_MS + 1);
    await type("解放路 12 号");
    expect(search).toHaveBeenCalledTimes(2);
    expect(optionTexts()).toEqual(["江苏省南京市鼓楼区中山路 1 号 示例大厦"]);
    await type("解放路 12 号 2");
    expect(search).toHaveBeenCalledTimes(3);
    expect(statusText()).toBeNull();
  });

  it("shows the normal loading copy while the post-cooldown retry is in flight", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    view = await mount(<Harness region={JIANGSU} />);
    await type("解放路");
    vi.setSystemTime(Date.now() + UNAVAILABLE_COOLDOWN_MS + 1);
    search.mockReturnValue(new Promise(() => undefined));
    await type("解放路 1");
    expect(search).toHaveBeenCalledTimes(2);
    expect(statusText()).toBe("正在加载");
  });

  it("shows the same copy in place mode", async () => {
    view = await mount(<PlaceHarness region={JIANGSU} />);
    await type("解放路");
    expect(statusText()).toBe("地址搜索暂不可用");
    await type("解放路 1");
    expect(search).toHaveBeenCalledTimes(1);
    expect(statusText()).toBe("地址搜索暂不可用");
  });

  it("stays unavailable, and waits another cooldown, when the retry fails again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    view = await mount(<Harness region={JIANGSU} />);
    await type("解放路");
    vi.setSystemTime(Date.now() + UNAVAILABLE_COOLDOWN_MS + 1);
    await type("解放路 1");
    await type("解放路 12 号");
    expect(search).toHaveBeenCalledTimes(2);
    expect(statusText()).toBe("地址搜索暂不可用");
  });

  it("retries once the region changes", async () => {
    view = await mount(<Harness region={JIANGSU} />);
    await type("解放路");
    await view.rerender(<Harness region={NANJING} />);
    await type("解放路 1");
    expect(search).toHaveBeenCalledTimes(2);
    expect(optionTexts()).toEqual(["江苏省南京市鼓楼区中山路 1 号 示例大厦"]);
  });

  it("uses the English copy", async () => {
    view = await mount(<Harness region={JIANGSU} locale="en" />);
    await type("Zhongshan Rd");
    expect(statusText()).toBe("Address search unavailable");
  });

  it("still says 「无建议」 for a real empty result", async () => {
    search.mockResolvedValue({ items: [], configured: true, available: true });
    view = await mount(<Harness region={JIANGSU} />);
    await type("不存在的路");
    expect(statusText()).toBe("无建议");
    search.mockResolvedValue({ items: [], configured: true });
    await type("不存在的路 2");
    expect(statusText()).toBe("无建议");
    expect(search).toHaveBeenCalledTimes(2);
  });
});
