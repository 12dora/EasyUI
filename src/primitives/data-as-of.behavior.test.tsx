// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DataAsOf, formatDataAsOf } from "./data-as-of";
import { PageHeader } from "./page-header";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const LABELS = { at: (t: string) => `数据截至 ${t}`, closedThrough: (m: string) => `已月结至 ${m} 月` };
// 2026-10-16 14:00 北京时间
const NOW = new Date("2026-10-16T06:00:00Z");

describe("formatDataAsOf", () => {
  it("shows only the clock time for today", () => {
    expect(formatDataAsOf({ at: "2026-10-16T02:32:05Z", labels: LABELS, now: NOW })).toEqual({ text: "数据截至 10:32", title: "2026-10-16 10:32:05" });
  });

  it("adds month and day within the same year, plus closed month", () => {
    expect(formatDataAsOf({ at: "2026-10-15T10:00:00Z", closedThrough: "2026-09", labels: LABELS, now: NOW })?.text).toBe("数据截至 10月15日 18:00 · 已月结至 9 月");
  });

  it("uses the time zone to decide the day", () => {
    // UTC 前一天 17:00 = 北京时间当天 01:00
    expect(formatDataAsOf({ at: "2026-10-15T17:00:00Z", labels: LABELS, now: NOW })?.text).toBe("数据截至 01:00");
  });

  it("includes the year for an earlier year and formats English", () => {
    const en = { at: (t: string) => `Data as of ${t}` };
    expect(formatDataAsOf({ at: "2026-10-15T10:00:00Z", labels: en, locale: "en", now: NOW })?.text).toBe("Data as of Oct 15 18:00");
    expect(formatDataAsOf({ at: "2025-03-02T01:05:00Z", labels: LABELS, now: NOW })?.text).toBe("数据截至 2025年3月2日 09:05");
  });

  it("ignores a malformed closed month and rejects an invalid time", () => {
    expect(formatDataAsOf({ at: new Date("2026-10-16T01:05:00Z"), closedThrough: "2026", labels: LABELS, now: NOW })?.text).toBe("数据截至 09:05");
    expect(formatDataAsOf({ at: "2026-10-16T01:05:00Z", closedThrough: "2026-13", labels: LABELS, now: NOW })?.text).toBe("数据截至 09:05");
    expect(formatDataAsOf({ at: "not-a-date", labels: LABELS, now: NOW })).toBeNull();
  });
});

describe("DataAsOf", () => {
  it("renders caption text with the full time as title", async () => {
    view = await mount(<DataAsOf at="2026-10-16T02:32:05Z" labels={LABELS} now={NOW} testId="d" />);
    const el = byTestId(view.host, "d");
    expect(el.textContent).toBe("数据截至 10:32");
    expect(el.getAttribute("title")).toBe("2026-10-16 10:32:05");
    expect(el.className).toContain("tabular-nums");
  });

  it("keeps one invisible caption line while there is no time", async () => {
    view = await mount(<DataAsOf at={null} labels={LABELS} testId="d" className="extra" />);
    const el = view.host.querySelector("[data-part='data-as-of']") as HTMLElement;
    expect(el.hasAttribute("data-pending")).toBe(true);
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.getAttribute("title")).toBeNull();
    expect(el.hasAttribute("data-test-id")).toBe(false);
    expect(el.className).toEqual(expect.stringContaining("text-caption"));
    expect(el.className).toContain("invisible");
    expect(el.className).toContain("extra");
    // 有内容的一行(不会塌成 0 高),但不含任何可读文字
    expect(el.textContent?.trim()).toBe("");
    expect(el.textContent?.length).toBeGreaterThan(0);
  });

  it("treats an undefined, invalid or empty time as pending too", async () => {
    view = await mount(
      <>
        <DataAsOf labels={LABELS} />
        <DataAsOf at="bad" labels={LABELS} />
        <DataAsOf at="" labels={LABELS} />
      </>,
    );
    expect(view.host.querySelectorAll("[data-part='data-as-of'][data-pending]")).toHaveLength(3);
  });

  it("swaps to the text in place with the same element and line classes", async () => {
    view = await mount(<DataAsOf at={null} labels={LABELS} now={NOW} />);
    const host = view.host;
    const pending = host.querySelector("[data-part='data-as-of']") as HTMLElement;
    const lineClasses = pending.className.split(" ").filter((c) => c !== "invisible");
    await view.rerender(<DataAsOf at="2026-10-16T02:32:05Z" labels={LABELS} now={NOW} />);
    const shown = host.querySelector("[data-part='data-as-of']") as HTMLElement;
    expect(shown).toBe(pending);
    expect(shown.hasAttribute("data-pending")).toBe(false);
    expect(shown.hasAttribute("aria-hidden")).toBe(false);
    expect(shown.textContent).toBe("数据截至 10:32");
    expect(shown.className.split(" ")).toEqual(lineClasses);
  });

  it("keeps the page header meta row (and its structure) across pending and loaded", async () => {
    view = await mount(<PageHeader title="客户" dataAsOf={<DataAsOf at={null} labels={LABELS} now={NOW} />} />);
    const meta = view.host.querySelector("[data-part='page-header-meta']") as HTMLElement;
    expect(meta).not.toBeNull();
    const shape = () => meta.innerHTML.replace(/<span[^>]*>.*?<\/span>/, "<span/>");
    const before = shape();
    await view.rerender(<PageHeader title="客户" dataAsOf={<DataAsOf at="2026-10-16T02:32:05Z" labels={LABELS} now={NOW} />} />);
    expect(view.host.querySelector("[data-part='page-header-meta']")).toBe(meta);
    expect(shape()).toBe(before);
  });
});
