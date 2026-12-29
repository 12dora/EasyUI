// @vitest-environment happy-dom
/**
 * 用户风险:摘掉一个已选客户芯片时它瞬间消失;或为了播退场而延迟了写入;退场中的芯片还能点到。
 * 写入照常立即发生;芯片留在行里收起(inert)后再卸载。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { clearAsyncDataCache } from "../data/async-data-cache";
import { byTestId, click, installReducedMotion, settle } from "../enterprise/behavior-test-utils";
import { MOTION_PRESETS } from "../motion-policy";
import { clearSearchSuggestMemo } from "./search-suggest";
import { dropdownProps, fixture, MULTI, openDropdown, unmountView } from "./search-suggest-test-utils";

const exitMs = Math.round(MOTION_PRESETS.default.exit.duration * 1000);

beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await unmountView();
  clearSearchSuggestMemo();
  clearAsyncDataCache();
  installReducedMotion(false);
});

describe("search suggest 已选芯片退场", () => {
  it("点 × 立即写入剩余 id;被摘的芯片收起(inert)后再卸载,其余芯片留在原位", async () => {
    const f = fixture();
    const props = dropdownProps();
    const mounted = await openDropdown(f.columnOf("customer_id=c2&customer_id=b1", MULTI), props);
    await settle();
    await click(byTestId(mounted.host, "name-chip-c2-remove"));
    expect(f.patches.at(-1)).toEqual({ filters: { customer_id: ["b1"] } });
    await openDropdown(f.columnOf("customer_id=b1", MULTI), props);
    const collapse = byTestId(mounted.host, "name-chip-c2-collapse");
    expect(collapse.getAttribute("data-open")).toBe("false");
    expect(collapse.hasAttribute("inert")).toBe(true);
    expect(byTestId(mounted.host, "name-chip-b1")).toBeTruthy();
    await settle(exitMs + 40);
    expect(mounted.host.querySelector("[data-test-id='name-chip-c2']")).toBeNull();
    expect(byTestId(mounted.host, "name-chip-b1")).toBeTruthy();
  });
});
