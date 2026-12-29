// @vitest-environment happy-dom
/**
 * 用户风险:规则表 / 参数表的版本历史只列「版本号 + 摘要字符串」,看不出这一版到底改了哪个字段、谁改的、哪版在生效。
 * 钉住 VersionHistoryDrawer:新版本在前,每版对上一版只列变化的字段(原值 / 新值),首个版本列全部;
 * 「当前生效」、操作人 · 时间;自定义 render / equals;加载 / 失败重试 / 空态;英文目录。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { VersionHistoryDrawer, type VersionHistoryDrawerProps, type VersionHistoryEntry, type VersionHistoryField } from "./version-history-drawer";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface QuotaRule {
  dailyLimit: number;
  bulkRatio: number;
  enabled: boolean;
  scopes: string[];
}

const FIELDS: VersionHistoryField<QuotaRule>[] = [
  { key: "dailyLimit", label: "每日上限" },
  { key: "bulkRatio", label: "批量提醒线", render: (value) => `${Math.round(Number(value) * 100)}%` },
  { key: "enabled", label: "启用" },
  { key: "scopes", label: "适用范围" },
];

const VERSIONS: VersionHistoryEntry<QuotaRule>[] = [
  { version: 3, createdBy: "王小明", createdAt: "2026-10-30T02:15:00Z", active: true, values: { dailyLimit: 2000, bulkRatio: 0.7, enabled: true, scopes: ["检索", "导出"] } },
  { version: 2, createdBy: "张三", createdAt: "2026-10-12T08:00:00Z", values: { dailyLimit: 1500, bulkRatio: 0.7, enabled: true, scopes: ["检索", "导出"] } },
  { version: 1, createdBy: "张三", createdAt: "2026-09-01T08:00:00Z", values: { dailyLimit: 1500, bulkRatio: 0.8, enabled: false, scopes: ["检索"] } },
];

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function find(testId: string): HTMLElement | null {
  return document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
}

function node(testId: string): HTMLElement {
  const found = find(testId);
  if (!found) throw new Error(`missing ${testId}`);
  return found;
}

function drawer(props: Partial<VersionHistoryDrawerProps<QuotaRule>> = {}) {
  return <VersionHistoryDrawer<QuotaRule> open onClose={() => undefined} title="配额规则 · 版本历史" versions={VERSIONS} fields={FIELDS} testId="vh" {...props} />;
}

function changedKeys(testId: string): string[] {
  return [...node(testId).querySelectorAll<HTMLElement>("[data-changed='true']")].map((row) => row.dataset.testId?.split("-row-")[1] ?? "");
}

describe("VersionHistoryDrawer", () => {
  it("新版本在前:版本号、当前生效、操作人 · 时间", async () => {
    view = await mount(drawer());
    const items = [...document.body.querySelectorAll<HTMLElement>('[data-part="version-history-item"]')];
    expect(items.map((item) => item.querySelector("h3")?.textContent)).toEqual(["版本 3", "版本 2", "版本 1"]);
    expect(items[0]?.dataset.active).toBe("true");
    expect(items[0]?.textContent).toContain("当前生效");
    expect(items[1]?.textContent).not.toContain("当前生效");
    // 「当前」是标记,不是状态:文字,不画徽标
    const current = items[0]?.querySelector<HTMLElement>('[data-part="version-history-current"]');
    expect(current?.textContent).toBe("当前生效");
    expect(current?.className).not.toContain("border");
    expect(items[0]?.querySelector('[data-part="badge"]')).toBeNull();
    expect(items[0]?.textContent).toContain("王小明 · 2026-10-30 10:15");
    expect(document.body.querySelector("ol")?.getAttribute("aria-label")).toBe("版本列表");
  });

  it("每版只列与上一版不同的字段,带原值 / 新值;首个版本列全部并注明", async () => {
    view = await mount(drawer());
    expect(changedKeys("vh-version-3-diff")).toEqual(["dailyLimit"]);
    expect(node("vh-version-3-diff-row-dailyLimit").textContent).toContain("1500");
    expect(node("vh-version-3-diff-row-dailyLimit").textContent).toContain("2000");
    // 数组按值比较:内容相同不算变化。
    expect(changedKeys("vh-version-2-diff")).toEqual(["bulkRatio", "enabled", "scopes"]);
    expect(node("vh-version-2-diff-row-bulkRatio").textContent).toContain("80%");
    expect(node("vh-version-2-diff-row-enabled").textContent).toContain("否");
    expect(node("vh-version-2-diff-row-scopes").textContent).toContain("检索、导出");
    expect(node("vh-version-1").textContent).toContain("首个版本");
    expect(node("vh-version-1-diff").querySelectorAll("[data-changed]")).toHaveLength(4);
  });

  it("showUnchanged 时未变化的字段也列出;equals 可自定义「相同」", async () => {
    const fields: VersionHistoryField<QuotaRule>[] = [...FIELDS.slice(0, 1), { ...FIELDS[1]!, equals: () => true }, ...FIELDS.slice(2)];
    view = await mount(drawer({ showUnchanged: true, fields }));
    expect(node("vh-version-2-diff").querySelectorAll("[data-changed]")).toHaveLength(4);
    expect(changedKeys("vh-version-2-diff")).toEqual(["enabled", "scopes"]);
  });

  it("与上一版完全相同:一行「与上一版相同」", async () => {
    const same = [VERSIONS[1]!, { ...VERSIONS[1]!, version: 1 }];
    view = await mount(drawer({ versions: same }));
    expect(node("vh-version-2-diff").textContent).toBe("与上一版相同");
  });

  it("加载中骨架;失败显示原因与重试;没有版本时空态", async () => {
    view = await mount(drawer({ versions: null, loading: true }));
    expect(find("vh-loading")).not.toBeNull();
    const onRetry = vi.fn();
    await view.rerender(drawer({ versions: null, error: true, onRetry }));
    expect(node("vh-error").textContent).toContain("版本历史加载失败");
    await click(node("vh-error").querySelector("button")!);
    expect(onRetry).toHaveBeenCalledTimes(1);
    await view.rerender(drawer({ versions: [] }));
    expect(node("vh-empty").textContent).toContain("暂无版本记录");
  });

  it("英文目录", async () => {
    view = await mount(drawer({ locale: "en" }));
    expect(node("vh-version-3").querySelector("h3")?.textContent).toBe("Version 3");
    expect(node("vh-version-3").textContent).toContain("Active");
    expect(node("vh-version-2-diff-row-enabled").textContent).toContain("No");
  });
});
