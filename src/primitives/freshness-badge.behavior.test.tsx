// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FRESHNESS_BADGE_LABEL_CATALOG, FreshnessBadge } from "./freshness-badge";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
// ⓘ 浮层是 React.lazy:先把模块载入缓存,用例里 settle 一次即可换上真按钮。
beforeAll(async () => {
  await import("./info-tooltip");
});
afterEach(async () => {
  await view?.unmount();
  view = null;
});

// 2026-10-16 14:00 北京时间
const NOW = new Date("2026-10-16T06:00:00Z");
const AT = "2026-10-16T05:55:00Z";

describe("FreshnessBadge", () => {
  it("maps status to a semantic tone and status word", async () => {
    view = await mount(<FreshnessBadge status="stale" at={AT} now={NOW} testId="fb" />);
    const root = byTestId(view.host, "fb");
    expect(root.getAttribute("data-part")).toBe("freshness-badge");
    expect(root.getAttribute("data-status")).toBe("stale");
    expect(byTestId(view.host, "fb-status").textContent).toBe("过期");
    expect(byTestId(view.host, "fb-status").className).toContain("bg-status-pending-soft");
  });

  it("shows relative age on screen without a native title", async () => {
    view = await mount(<FreshnessBadge status="cached" at={AT} now={NOW} testId="fb" />);
    const age = byTestId(view.host, "fb-age");
    expect(age.textContent).toBe("5分钟前");
    expect(age.hasAttribute("title")).toBe(false);
  });

  it("live is plain text (normal state); cached / stale / partial stay pills", async () => {
    view = await mount(<FreshnessBadge status="live" at={AT} now={NOW} testId="fb" />);
    const live = byTestId(view.host, "fb-status");
    expect(live.className).toBe("shrink-0 whitespace-nowrap leading-[inherit] text-ink-soft");
    await view.unmount();
    for (const status of ["cached", "stale", "partial"] as const) {
      view = await mount(<FreshnessBadge status={status} at={AT} now={NOW} testId="fb" />);
      expect(byTestId(view.host, "fb-status").className).toContain("border");
      await view.unmount();
    }
    view = null;
  });

  it("hides the age for live unless showAge", async () => {
    view = await mount(<FreshnessBadge status="live" at={AT} now={NOW} testId="fb" />);
    expect(view.host.querySelector('[data-test-id="fb-age"]')).toBeNull();
    await view.unmount();
    view = await mount(<FreshnessBadge status="live" at={AT} now={NOW} showAge testId="fb" />);
    expect(byTestId(view.host, "fb-age").textContent).toBe("5分钟前");
  });

  it("names the info button after the explained object and puts absolute time + hint in it", async () => {
    view = await mount(<FreshnessBadge status="partial" at={AT} now={NOW} hint="仅含部分口岸" testId="fb" />);
    await settle();
    const button = byTestId(view.host, "fb-info");
    expect(button.getAttribute("aria-label")).toBe("说明：数据新鲜度");
    expect(document.body.textContent).toContain("更新于 2026-10-16 13:55:00");
    expect(document.body.textContent).toContain("仅含部分口岸");
  });

  it("formats English and honours label overrides", async () => {
    view = await mount(<FreshnessBadge status="cached" at={AT} now={NOW} locale="en" labels={{ cached: "Snapshot" }} testId="fb" />);
    await settle();
    expect(byTestId(view.host, "fb-status").textContent).toBe("Snapshot");
    expect(byTestId(view.host, "fb-age").textContent).toBe("5 minutes ago");
    expect(byTestId(view.host, "fb-info").getAttribute("aria-label")).toBe("About Data freshness");
  });

  it("lazy-loads the info popover behind a same-size static icon", async () => {
    view = await mount(<FreshnessBadge status="cached" at={AT} now={NOW} testId="fb" />);
    // 浮层模块就绪前只有静态占位;就绪后换成真正的 ⓘ 按钮。
    await settle();
    expect(byTestId(view.host, "fb-info").tagName).toBe("BUTTON");
    expect(view.host.querySelector('[data-part="info-tooltip-pending"]')).toBeNull();
  });

  it("renders no age or info without a time", async () => {
    view = await mount(<FreshnessBadge status="cached" testId="fb" />);
    expect(view.host.querySelector('[data-test-id="fb-age"]')).toBeNull();
    expect(view.host.querySelector('[data-test-id="fb-info"]')).toBeNull();
  });

  it("keeps zh and en catalogs on the same keys", () => {
    expect(Object.keys(FRESHNESS_BADGE_LABEL_CATALOG.en).sort()).toEqual(Object.keys(FRESHNESS_BADGE_LABEL_CATALOG["zh-CN"]).sort());
  });
});
