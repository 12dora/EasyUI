// @vitest-environment happy-dom
/**
 * User risk: 表头写成区块名(「人员」表的首列也叫「人员」)、英文界面漏译;最近使用按电脑日期而不是宿主时钟
 * 判断「今年」,演示 / 跨年时年份时有时无,坏时间戳显示「— —」;热力格提示框说错时段或人数;
 * 热力格没撑满卡片,图例悬在半空。
 */
import { act } from "react";
import { describe, expect, it } from "vitest";

import { createAppClock } from "../clock-core";
import { click, settle } from "../enterprise/behavior-test-utils";
import { PEOPLE, byId, fakeAdapter, installSurfaceHooks, mountSurface, must, q } from "./enterprise-usage.test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installSurfaceHooks();

const headerText = (testId: string): string => byId(testId)?.querySelector("thead")?.textContent ?? "";
const personRow = (accountId: string): string => q(`[data-test-id='enterprise-usage-people-table'] tr[data-row-key='${accountId}']`)?.textContent ?? "";

async function hover(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 30, clientY: 30 }));
  });
}

describe("EnterpriseUsageSurface · 表头", () => {
  it("中文:人员表首列「姓名」,页面排行人数列「人数」", async () => {
    await mountSurface(fakeAdapter());
    expect(headerText("enterprise-usage-people-table")).toContain("姓名");
    expect(headerText("enterprise-usage-pages-table")).toContain("人数");
    expect(headerText("enterprise-usage-pages-table")).not.toContain("活跃人数");
  });

  it("英文:Name / People", async () => {
    await mountSurface(fakeAdapter(), { locale: "en" });
    expect(headerText("enterprise-usage-people-table")).toContain("Name");
    expect(headerText("enterprise-usage-pages-table")).toContain("People");
    expect(headerText("enterprise-usage-pages-table")).not.toContain("Active people");
  });
});

describe("EnterpriseUsageSurface · 最近使用", () => {
  it("宿主时钟在同一年:不写年份", async () => {
    await mountSurface(fakeAdapter());
    expect(personRow("u-wang")).toContain("09:30");
    expect(personRow("u-wang")).not.toContain("2026");
  });

  it("宿主时钟已到下一年:去年的时间带年份(按宿主时钟,不按电脑日期)", async () => {
    const clock = createAppClock({ now: () => new Date("2027-01-05T02:00:00Z") });
    await mountSurface(fakeAdapter(), { clock });
    expect(personRow("u-wang")).toContain("2026");
    expect(personRow("u-wang")).toContain("09:30");
  });

  it("时间戳无法解析:只写一个「—」", async () => {
    const people = [PEOPLE[0]!, { ...PEOPLE[1]!, lastActiveAt: "not-a-date" }];
    await mountSurface(fakeAdapter({ people }));
    expect(personRow("u-zhang")).toContain("—");
    expect(personRow("u-zhang")).not.toContain("— —");
  });
});

describe("EnterpriseUsageSurface · 使用时段", () => {
  it("悬停热力格:提示框写星期 + 整点、时长与人数", async () => {
    await mountSurface(fakeAdapter());
    const heat = must(byId("enterprise-usage-heatmap"), "heatmap");
    await hover(must(heat.querySelector<HTMLElement>("[data-part='heatmap-cell'][data-row='1'][data-col='9']"), "Tue 09:00 cell"));
    const tip = heat.querySelector("[data-part='chart-tooltip']")?.textContent ?? "";
    expect(tip).toContain("周二 09:00");
    expect(tip).toContain("2.5");
    expect(tip).toContain("· 2 人");
  });

  it("卡片里的热力格撑满图区(含图例);抽屉里的紧凑热力格按行数自适应", async () => {
    await mountSurface(fakeAdapter());
    expect(byId("enterprise-usage-heatmap")?.style.height).toBe("240px");
    await click(must(byId("enterprise-usage-people-table-open-u-wang"), "person button"));
    await settle(30);
    expect(byId("enterprise-usage-person-heatmap")).not.toBeNull();
    expect(byId("enterprise-usage-person-heatmap")?.style.height).toBe("");
  });
});

describe("EnterpriseUsageSurface · 名称链接", () => {
  // 曾用 `-ml-2` 把 xs 链接外扩去对齐列头:按钮伸出省略格 8px,悬停底色与焦点环被裁(巡检 table-cell-clipped-control)。
  const NEGATIVE_MARGIN = /(^|:)-m[lrxyse]?-/;

  it("页面名与姓名都是行内链接,不带负外边距", async () => {
    await mountSurface(fakeAdapter({ withPage: true }));
    const links = [must(byId("enterprise-usage-pages-table-open-/app/customers"), "page link"), must(byId("enterprise-usage-people-table-open-u-wang"), "person link")];
    for (const link of links) {
      const classes = link.className.split(/\s+/);
      expect(classes).toContain("easy-inline-link");
      expect(classes.some((name) => NEGATIVE_MARGIN.test(name))).toBe(false);
      expect(classes.some((name) => /^px?-/.test(name))).toBe(false);
    }
  });
});
