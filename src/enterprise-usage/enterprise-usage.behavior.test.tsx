// @vitest-environment happy-dom
/**
 * User risk: 换统计周期后查的还是旧区间、点人员打不开明细或查错了人、没有权限也发请求、
 * 空区间画出一排全 0 的卡片、宿主给了页面名却仍只显示路由模板。
 */
import { describe, expect, it, vi } from "vitest";

import { click, settle } from "../enterprise/behavior-test-utils";
import { TabList } from "../primitives/tabs";
import { RANGE_30, RANGE_7, byId, fakeAdapter, installSurfaceHooks, mountSurface, must, q, rangeOption } from "./enterprise-usage.test-support";
import type { EnterpriseUsageAdapter } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installSurfaceHooks();

const sectionTabs = (
  <TabList
    idBase="section"
    aria-label="系统设置"
    anchor="header-line"
    activeKey="usage"
    tabs={[
      { key: "access", label: "登录与权限" },
      { key: "usage", label: "运营数据" },
    ]}
    onSelect={() => undefined}
    testId="section-tabs"
  />
);

/** 页签条必须在唯一的 h1 所在页头的 tabs 行里,而不是页头外面。 */
function expectTabsInHeader(host: ParentNode) {
  const h1s = host.querySelectorAll("h1");
  expect(h1s).toHaveLength(1);
  const header = h1s[0]!.closest("header");
  const tabs = host.querySelectorAll("[data-test-id='section-tabs']");
  expect(tabs).toHaveLength(1);
  expect(tabs[0]!.closest("[data-part='page-header-tabs']")?.closest("header")).toBe(header);
}

/** 页面排行某一行的主行 / 次行文字(次行不存在为 null)。 */
function pageCell(path: string) {
  const row = must(q(`[data-test-id='enterprise-usage-pages-table'] tr[data-row-key='${path}']`), `page row ${path}`);
  return {
    primary: row.querySelector("[data-part='stacked-cell-primary']")?.textContent ?? null,
    secondary: row.querySelector("[data-part='stacked-cell-secondary']")?.textContent ?? null,
  };
}

describe("EnterpriseUsageSurface", () => {
  it("按报表时区查近 30 天,画出 KPI、页面排行与人员", async () => {
    const adapter = fakeAdapter();
    await mountSurface(adapter);
    expect(adapter.overview).toHaveBeenCalledTimes(1);
    expect(adapter.overview.mock.calls[0]?.[0]).toEqual(RANGE_30);
    expect(adapter.overview.mock.calls[0]?.[1]).toBeInstanceOf(AbortSignal);
    expect(byId("enterprise-usage-kpi-people")?.textContent).toContain("活跃人数");
    expect(byId("enterprise-usage-kpi-page-views")?.textContent).toContain("较前 30 天");
    expect(byId("enterprise-usage-kpi-visible")?.textContent).toContain("小时");
    expect(byId("enterprise-usage-people-table")?.textContent).toContain("王小明");
    expect(byId("enterprise-usage-people-table")?.textContent).toContain("张三");
    expect(byId("enterprise-usage-clients")).not.toBeNull();
  });

  it("页面排行:有名字时名字是主行、路径是次行;没有名字主行写路径、没有次行", async () => {
    await mountSurface(fakeAdapter());
    expect(pageCell("/app/contracts/[id]")).toEqual({ primary: "合同详情", secondary: "/app/contracts/[id]" });
    expect(pageCell("/app/customers")).toEqual({ primary: "/app/customers", secondary: null });
  });

  it("换成近 7 天:按新区间重新请求,KPI 对比基准改成「较前 7 天」", async () => {
    const adapter = fakeAdapter();
    await mountSurface(adapter);
    await click(rangeOption(7));
    await settle(30);
    expect(adapter.overview).toHaveBeenLastCalledWith(RANGE_7, expect.any(AbortSignal));
    expect(byId("enterprise-usage-kpi-page-views")?.textContent).toContain("较前 7 天");
    expect(byId("enterprise-usage-kpi-page-views")?.textContent).not.toContain("较前 30 天");
  });

  it("点人员姓名打开个人明细,按同一区间查这个人", async () => {
    const adapter = fakeAdapter();
    await mountSurface(adapter);
    await click(must(byId("enterprise-usage-people-table-open-u-zhang"), "person button"));
    await settle(30);
    expect(adapter.person).toHaveBeenCalledWith("u-zhang", RANGE_30, expect.any(AbortSignal));
    expect(byId("enterprise-usage-person")?.textContent).toContain("张三");
    expect(byId("enterprise-usage-person-facts")).not.toBeNull();
    expect(byId("enterprise-usage-person-pages")?.textContent).toContain("/app/orders");
  });

  it("适配器有 page 时,点页面行打开页面明细", async () => {
    const adapter = fakeAdapter({ withPage: true });
    await mountSurface(adapter);
    await click(must(q("[data-test-id='enterprise-usage-pages-table'] tr[data-row-key='/app/customers'] td"), "page row"));
    await settle(30);
    expect(adapter.page).toHaveBeenCalledWith("/app/customers", RANGE_30, expect.any(AbortSignal));
    expect(byId("enterprise-usage-page-people")?.textContent).toContain("王小明");
  });

  it("没有权限:只画页头与提示,不请求", async () => {
    const adapter = fakeAdapter();
    const { host } = await mountSurface(adapter, { canView: false });
    expect(adapter.overview).not.toHaveBeenCalled();
    expect(host.querySelector("h1")?.textContent).toBe("运营数据");
    expect(byId("enterprise-usage-denied")?.textContent).toContain("没有查看运营数据的权限");
  });

  it("headerTabs:有权限时页签条在页头 tabs 行,统计周期条仍在页头下方", async () => {
    const { host } = await mountSurface(fakeAdapter(), { headerTabs: sectionTabs });
    expectTabsInHeader(host);
    const header = must(host.querySelector("h1")?.closest("header") ?? null, "page header");
    expect(header.contains(byId("enterprise-usage-filters"))).toBe(false);
    expect(byId("enterprise-usage-range")).not.toBeNull();
  });

  it("headerTabs:没有权限时拒绝态页头里仍有页签条,且不请求", async () => {
    const adapter = fakeAdapter();
    const { host } = await mountSurface(adapter, { canView: false, headerTabs: sectionTabs });
    expect(adapter.overview).not.toHaveBeenCalled();
    expectTabsInHeader(host);
  });

  it("不传 headerTabs:页头没有 tabs 行", async () => {
    const { host } = await mountSurface(fakeAdapter());
    expect(host.querySelector("[data-part='page-header-tabs']")).toBeNull();
  });

  it("区间内没有访问:只有一个空态,不画 KPI 与图表", async () => {
    await mountSurface(fakeAdapter({ empty: true }));
    expect(byId("enterprise-usage-empty")?.textContent).toContain("所选周期内没有使用记录");
    expect(byId("enterprise-usage-kpis")).toBeNull();
    expect(byId("enterprise-usage-trend")).toBeNull();
    expect(byId("enterprise-usage-people")).toBeNull();
  });

  it("加载失败:带重试的提示,重试再请求一次", async () => {
    const adapter = { overview: vi.fn(() => Promise.reject(new Error("boom"))), person: vi.fn() } as unknown as EnterpriseUsageAdapter;
    await mountSurface(adapter);
    const notice = byId("enterprise-usage-error");
    expect(notice?.textContent).toContain("运营数据加载失败");
    const retry = must(notice?.querySelector<HTMLElement>("button") ?? null, "retry");
    const before = vi.mocked(adapter.overview).mock.calls.length;
    await click(retry);
    await settle(30);
    expect(vi.mocked(adapter.overview).mock.calls.length).toBe(before + 1);
  });
});
