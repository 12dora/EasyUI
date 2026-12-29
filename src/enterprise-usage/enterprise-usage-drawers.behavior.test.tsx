// @vitest-environment happy-dom
/**
 * User risk: 关掉明细抽屉后请求还在跑、结果晚到;重开明细时复查失败却静默留着旧数据;
 * 个人明细的页面表一列全是 1;页面排行能点开明细却没有可聚焦的入口。
 */
import { describe, expect, it } from "vitest";

import { click, settle } from "../enterprise/behavior-test-utils";
import { RANGE_30, byId, fakeAdapter, installSurfaceHooks, mountSurface, must, personDetail } from "./enterprise-usage.test-support";
import type { UsagePersonDetail, UsageRangeQuery } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installSurfaceHooks();

const openZhang = async () => {
  await click(must(byId("enterprise-usage-people-table-open-u-zhang"), "person button"));
  await settle(30);
};

const closePerson = async () => {
  await click(must(byId("enterprise-usage-person-close"), "drawer close"));
  await settle(30);
};

const headerText = (testId: string): string => byId(testId)?.querySelector("thead")?.textContent ?? "";

describe("EnterpriseUsageSurface · 明细抽屉", () => {
  it("个人明细还在加载时关掉抽屉:请求被中止", async () => {
    const signals: (AbortSignal | undefined)[] = [];
    const adapter = fakeAdapter();
    adapter.person.mockImplementation((_id: string, _q: UsageRangeQuery, signal?: AbortSignal) => {
      signals.push(signal);
      return new Promise<UsagePersonDetail>(() => undefined);
    });
    await mountSurface(adapter);
    await openZhang();
    expect(signals[0]?.aborted).toBe(false);
    await closePerson();
    expect(signals[0]?.aborted).toBe(true);
  });

  it("重开明细时复查失败:旧数据上方出现带重试的提示,不静默留着旧数据", async () => {
    const adapter = fakeAdapter();
    adapter.person
      .mockImplementationOnce((id: string, q: UsageRangeQuery) => Promise.resolve(personDetail(id, q)))
      .mockImplementation(() => Promise.reject(new Error("boom")));
    await mountSurface(adapter);
    await openZhang();
    expect(byId("enterprise-usage-person-error")).toBeNull();
    await closePerson();
    await openZhang();
    expect(adapter.person).toHaveBeenCalledTimes(2);
    expect(byId("enterprise-usage-person-facts")).not.toBeNull();
    expect(byId("enterprise-usage-person-error")?.textContent).toContain("运营数据加载失败");
  });

  it("个人明细的页面表不列人数", async () => {
    await mountSurface(fakeAdapter());
    await openZhang();
    expect(headerText("enterprise-usage-person-pages")).toContain("访问次数");
    expect(headerText("enterprise-usage-person-pages")).not.toContain("人数");
  });
});

describe("EnterpriseUsageSurface · 页面明细入口", () => {
  it("适配器有 page:页面名是按钮,点它只打开一次页面明细", async () => {
    const adapter = fakeAdapter({ withPage: true });
    await mountSurface(adapter);
    const open = must(byId("enterprise-usage-pages-table-open-/app/customers"), "page button");
    expect(open.tagName).toBe("BUTTON");
    await click(open);
    await settle(30);
    expect(adapter.page).toHaveBeenCalledTimes(1);
    expect(adapter.page).toHaveBeenCalledWith("/app/customers", RANGE_30, expect.any(AbortSignal));
  });

  it("适配器没有 page:页面名是纯文字", async () => {
    await mountSurface(fakeAdapter());
    expect(byId("enterprise-usage-pages-table-open-/app/customers")).toBeNull();
    expect(byId("enterprise-usage-pages-table")?.querySelector("[data-part='stacked-cell-primary'] button")).toBeNull();
  });
});

