// @vitest-environment happy-dom
/**
 * 用户风险:换年后仍显示上一年、年份选项不含当前年、加载失败没有重试、没有数据画出一整年空格子、
 * 宿主的提示与操作放不进页头、只读宿主的格子仍可点。
 */
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { change, click, settle } from "../enterprise/behavior-test-utils";
import { CompanyCalendarDayEditor } from "./calendar-day-editor";
import { CompanyCalendarSurface } from "./calendar-surface";
import { DAYS, NATIONAL, REST, TODAY, dayCellOf, installCalendarHooks, mountCalendar, must, q, qa } from "./enterprise-calendar.test-support";
import type { CompanyCalendarSurfaceProps } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installCalendarHooks();

const byId = (id: string) => q(`[data-test-id='${id}']`);

function surface(over: Partial<CompanyCalendarSurfaceProps> = {}) {
  const onYearChange = vi.fn();
  const node = <CompanyCalendarSurface year={2026} onYearChange={onYearChange} days={DAYS} restWeekdays={REST} national={NATIONAL} today={TODAY} locale="zh-CN" {...over} />;
  return { node, onYearChange };
}

const options = () => qa("[data-test-id='enterprise-calendar-year-select'] option").map((option) => option.getAttribute("value"));

describe("CompanyCalendarSurface:页头与年份", () => {
  it("唯一的 h1 是标题,可改;页签在页头 tabs 行,操作在页头", async () => {
    const { node } = surface({ title: "放假日历", headerTabs: <div data-test-id="tabs">页签</div>, actions: <button type="button" data-test-id="fetch-now">立即获取</button> });
    const { host } = await mountCalendar(node);
    const h1s = host.querySelectorAll("h1");
    expect(h1s).toHaveLength(1);
    expect(h1s[0]?.textContent).toBe("放假日历");
    const header = h1s[0]!.closest("header");
    expect(byId("tabs")?.closest("[data-part='page-header-tabs']")?.closest("header")).toBe(header);
    expect(header?.contains(byId("fetch-now"))).toBe(true);
  });

  it("缺省标题「公司日历」", async () => {
    const { host } = await mountCalendar(surface().node);
    expect(host.querySelector("h1")?.textContent).toBe("公司日历");
  });

  it("换年:上一年 / 下一年 / 下拉都回调新年份,年历按受控的 year 画", async () => {
    const { node, onYearChange } = surface();
    const view = await mountCalendar(node);
    expect(q("[data-part='calendar-year']")?.getAttribute("data-year")).toBe("2026");
    await click(must(byId("enterprise-calendar-year-prev"), "prev"));
    expect(onYearChange).toHaveBeenLastCalledWith(2025);
    await click(must(byId("enterprise-calendar-year-next"), "next"));
    expect(onYearChange).toHaveBeenLastCalledWith(2027);
    const select = byId("enterprise-calendar-year-select") as HTMLSelectElement;
    select.value = "2028";
    await change(select);
    expect(onYearChange).toHaveBeenLastCalledWith(2028);
    await view.rerender(surface({ year: 2027 }).node);
    expect(q("[data-part='calendar-year']")?.getAttribute("data-year")).toBe("2027");
    expect((byId("enterprise-calendar-year-select") as HTMLSelectElement).value).toBe("2027");
  });

  it("年份范围缺省今年 ±2;可自定;当前年在范围外时并入", async () => {
    await mountCalendar(surface().node);
    expect(options()).toEqual(["2024", "2025", "2026", "2027", "2028"]);
  });

  it("minYear / maxYear:到头的按钮不可点", async () => {
    const { node } = surface({ minYear: 2026, maxYear: 2027 });
    await mountCalendar(node);
    expect(options()).toEqual(["2026", "2027"]);
    expect((byId("enterprise-calendar-year-prev") as HTMLButtonElement).disabled).toBe(true);
    expect((byId("enterprise-calendar-year-next") as HTMLButtonElement).disabled).toBe(false);
  });

  it("year 在给定范围外:并入范围,选项里总有当前值", async () => {
    await mountCalendar(surface({ year: 2035, minYear: 2025, maxYear: 2027 }).node);
    expect(options()).toEqual(["2025", "2026", "2027", "2028", "2029", "2030", "2031", "2032", "2033", "2034", "2035"]);
    expect((byId("enterprise-calendar-year-next") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("CompanyCalendarSurface:图例与槽位", () => {
  it("图例固定三项,不列来源", async () => {
    await mountCalendar(surface().node);
    const legend = must(byId("enterprise-calendar-legend"), "legend");
    expect(Array.from(legend.querySelectorAll("[data-tone]")).map((item) => item.getAttribute("data-tone"))).toEqual(["holiday", "extra", "rest"]);
    expect(legend.textContent).toBe("休放假班调休上班7休息");
    expect(legend.textContent).not.toMatch(/法定|手工|statutory|swap/);
  });

  it("年份旁写全年天数;加载中不写", async () => {
    const view = await mountCalendar(surface().node);
    // DAYS 在 2026 年:放假两天(10-01、06-12),周日上班一天(10-04),52 个周日。
    expect(byId("enterprise-calendar-summary")?.textContent).toBe("工作日 312 天 · 放假 2 天 · 调休上班 1 天");
    await view.rerender(surface({ loading: true }).node);
    expect(byId("enterprise-calendar-summary")).toBeNull();
  });

  it("status 在年历之上、页头之下;actions 在页头;二者宿主给什么画什么", async () => {
    const { node } = surface({ status: <p data-test-id="status">国家安排已取到</p>, actions: <a href="#auth" data-test-id="maintain">在 EasyAuth 维护</a> });
    const { host } = await mountCalendar(node);
    const status = must(byId("status"), "status");
    const grid = must(byId("enterprise-calendar-grid"), "grid");
    expect(status.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(host.querySelector("h1")?.closest("header")?.contains(status)).toBe(false);
    expect(host.querySelector("h1")?.closest("header")?.contains(byId("maintain"))).toBe(true);
  });

  it("不给 status 与 actions:没有多余的空占位", async () => {
    const { host } = await mountCalendar(surface().node);
    expect(host.querySelector("[data-part='template-notice']")?.textContent ?? "").toBe("");
  });
});

describe("CompanyCalendarSurface:加载 / 失败 / 空", () => {
  it("加载中:骨架(读屏「加载中」),不画年历,年份切换仍在", async () => {
    await mountCalendar(surface({ loading: true }).node);
    const skeleton = must(byId("enterprise-calendar-loading"), "skeleton");
    expect(skeleton.getAttribute("role")).toBe("status");
    expect(skeleton.getAttribute("aria-label")).toBe("加载中");
    expect(byId("enterprise-calendar-grid")).toBeNull();
    expect(byId("enterprise-calendar-year-select")).not.toBeNull();
  });

  it("加载失败且没有数据:提示带重试,点重试回调;不画年历与图例", async () => {
    const onRetry = vi.fn();
    await mountCalendar(surface({ days: [], restWeekdays: [], error: true, onRetry }).node);
    const notice = must(byId("enterprise-calendar-error"), "error");
    expect(notice.textContent).toContain("日历加载失败");
    await click(must(notice.querySelector<HTMLElement>("button"), "retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(byId("enterprise-calendar-grid")).toBeNull();
    expect(byId("enterprise-calendar-empty")).toBeNull();
    expect(byId("enterprise-calendar-legend")).toBeNull();
  });

  it("加载失败但有旧数据:年历保留,提示在上方;error 给字符串时用它作提示", async () => {
    await mountCalendar(surface({ error: "网络不通", onRetry: vi.fn() }).node);
    expect(byId("enterprise-calendar-error")?.textContent).toContain("网络不通");
    expect(byId("enterprise-calendar-grid")).not.toBeNull();
  });

  it("error 给空字符串算没出错:有数据不画提示,没数据画空态", async () => {
    await mountCalendar(surface({ error: "" }).node);
    expect(byId("enterprise-calendar-error")).toBeNull();
    expect(byId("enterprise-calendar-grid")).not.toBeNull();
  });

  it("error 给空字符串且没有数据:是空态而不是空白提示", async () => {
    await mountCalendar(surface({ days: [], restWeekdays: [], error: "" }).node);
    expect(byId("enterprise-calendar-error")).toBeNull();
    expect(byId("enterprise-calendar-empty")).not.toBeNull();
  });

  it("重试中(loading)且已有旧数据:只有骨架,不再同时留着旧的错误提示", async () => {
    await mountCalendar(surface({ error: true, loading: true, onRetry: vi.fn() }).node);
    expect(byId("enterprise-calendar-loading")).not.toBeNull();
    expect(byId("enterprise-calendar-error")).toBeNull();
    expect(byId("enterprise-calendar-grid")).toBeNull();
  });

  it("错误提示与宿主 status 同时在:两者之间有纵向间距", async () => {
    await mountCalendar(surface({ error: "网络不通", status: <p data-test-id="status">国家安排已取到</p> }).node);
    const stack = must(byId("status"), "status").parentElement;
    expect(stack?.contains(byId("enterprise-calendar-error"))).toBe(true);
    expect(stack?.className).toContain("flex-col");
    expect(stack?.className).toContain("gap-2");
  });

  it("没有 onRetry 就没有重试按钮", async () => {
    await mountCalendar(surface({ days: [], restWeekdays: [], error: true }).node);
    expect(byId("enterprise-calendar-error")?.querySelector("button")).toBeNull();
  });

  it("没有任何日历数据:一个空态,不画年历", async () => {
    await mountCalendar(surface({ days: [], restWeekdays: [], national: [] }).node);
    expect(byId("enterprise-calendar-empty")?.textContent).toContain("暂无日历数据");
    expect(byId("enterprise-calendar-grid")).toBeNull();
  });

  it("只给了每周休息日也算有数据:画整年", async () => {
    await mountCalendar(surface({ days: [] }).node);
    expect(qa("[data-part='calendar-day']")).toHaveLength(365);
    expect(byId("enterprise-calendar-empty")).toBeNull();
  });
});

describe("CompanyCalendarSurface:只读与可编辑", () => {
  it("只读宿主:格子不是按钮", async () => {
    await mountCalendar(surface().node);
    expect(qa("[data-test-id='enterprise-calendar-grid-day-2026-10-01']")).toHaveLength(1);
    expect(qa("[data-part='calendar-year'] button")).toHaveLength(0);
    expect(dayCellOf("2026-10-01").getAttribute("role")).toBe("img");
  });

  it("可编辑宿主:点一天弹出编辑器,保存把日期、相反状态与说明交给宿主", async () => {
    const onSet = vi.fn();
    const { node } = surface({
      renderDayPopover: (day, close) => (
        <CompanyCalendarDayEditor
          day={day}
          restWeekdays={REST}
          onSet={(date, kind, note) => {
            onSet(date, kind, note);
            close();
          }}
          onRestore={vi.fn()}
          locale="zh-CN"
          testId="editor"
        />
      ),
    });
    await mountCalendar(node);
    await click(dayCellOf("2026-10-06"));
    expect(q("[role='dialog']")?.getAttribute("aria-label")).toBe("10 月 6 日 星期二");
    expect(byId("editor-set")?.textContent).toBe("设为休息");
    const form = must(q("[data-part='calendar-editor']"), "form");
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(onSet).toHaveBeenCalledWith("2026-10-06", "holiday", null);
    await settle(30);
    expect(q("[role='dialog']")).toBeNull();
  });
});
