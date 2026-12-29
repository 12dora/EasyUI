// @vitest-environment happy-dom
/**
 * 用户风险:管理员想把休息日改成上班却只看到「设为休息」、说明超长或带空白存进去、
 * 没手工过的日子也有「恢复自动」、保存中还能重复提交。
 */
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { click, fill } from "../enterprise/behavior-test-utils";
import { CompanyCalendarDayEditor } from "./calendar-day-editor";
import { installCalendarHooks, mountCalendar, must, q, REST } from "./enterprise-calendar.test-support";
import type { CompanyCalendarDay, CompanyCalendarDayEditorProps } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installCalendarHooks();

const WORKDAY: CompanyCalendarDay = { date: "2026-10-06", kind: "workday", source: "weekly" };
const REST_DAY: CompanyCalendarDay = { date: "2026-10-11", kind: "rest", source: "weekly" };
const MANUAL: CompanyCalendarDay = { date: "2026-06-12", kind: "holiday", source: "manual", name: "公司旅游", manual: true, autoKind: "workday", autoSource: "weekly" };

const byId = (id: string) => q(`[data-test-id='${id}']`);

function mountEditor(day: CompanyCalendarDay, over: Partial<CompanyCalendarDayEditorProps> = {}) {
  const handlers = { onSet: vi.fn(), onRestore: vi.fn() };
  const view = mountCalendar(<CompanyCalendarDayEditor day={day} {...handlers} restWeekdays={REST} locale="zh-CN" testId="ed" {...over} />);
  return { ...handlers, view };
}

/** 提交表单(与点「设为…」按钮、在说明框里回车同一条路径)。 */
async function submit() {
  const form = must(q("[data-part='calendar-editor']"), "form");
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

describe("CompanyCalendarDayEditor:只给相反的一项", () => {
  it("现在上班:写明现状,按钮是「设为休息」,提交 holiday;没有说明时为 null", async () => {
    const { onSet, view } = mountEditor(WORKDAY);
    await view;
    expect(byId("ed-state")?.textContent).toBe("上班");
    expect(byId("ed-set")?.textContent).toBe("设为休息");
    await submit();
    expect(onSet).toHaveBeenCalledWith("2026-10-06", "holiday", null);
  });

  it("现在休息:「设为上班」,提交 workday", async () => {
    const { onSet, view } = mountEditor(REST_DAY);
    await view;
    expect(byId("ed-set")?.textContent).toBe("设为上班");
    await submit();
    expect(onSet).toHaveBeenCalledWith("2026-10-11", "workday", null);
  });

  it("现在放假:同样只给「设为上班」", async () => {
    const { onSet, view } = mountEditor({ date: "2026-10-01", kind: "holiday", source: "statutory", name: "国庆节" });
    await view;
    expect(byId("ed-state")?.textContent).toBe("国庆节 · 放假 · 法定");
    expect(byId("ed-set")?.textContent).toBe("设为上班");
    await submit();
    expect(onSet).toHaveBeenCalledWith("2026-10-01", "workday", null);
  });

  it("休息日上班的现状写明「调休上班」,来源同是调休不重复", async () => {
    await mountEditor({ date: "2026-10-04", kind: "workday", source: "swap" }).view;
    expect(byId("ed-state")?.textContent).toBe("调休上班");
  });

  it("国家与公司不同才写国家的安排", async () => {
    await mountEditor(WORKDAY, { national: { date: "2026-10-06", name: "国庆节", off: true } }).view;
    expect(byId("ed-national")?.textContent).toBe("国家：放假");
  });

  it("国家与公司一致时不写", async () => {
    await mountEditor({ date: "2026-10-01", kind: "holiday" }, { national: { date: "2026-10-01", name: "国庆节", off: true } }).view;
    expect(byId("ed-national")).toBeNull();
  });
});

describe("CompanyCalendarDayEditor:说明", () => {
  it("说明去首尾空白后随提交带出", async () => {
    const { onSet, view } = mountEditor(WORKDAY);
    await view;
    await fill(byId("ed-note") as HTMLInputElement, "  公司旅游 ");
    await submit();
    expect(onSet).toHaveBeenCalledWith("2026-10-06", "holiday", "公司旅游");
  });

  it("说明最长 20 个字:输入框限长,即便绕过也截到 20", async () => {
    const { onSet, view } = mountEditor(WORKDAY);
    await view;
    const note = byId("ed-note") as HTMLInputElement;
    expect(note.maxLength).toBe(20);
    await fill(note, "字".repeat(25));
    await submit();
    expect(onSet).toHaveBeenCalledWith("2026-10-06", "holiday", "字".repeat(20));
  });

  it("全是空白的说明当作没写", async () => {
    const { onSet, view } = mountEditor(WORKDAY);
    await view;
    await fill(byId("ed-note") as HTMLInputElement, "   ");
    await submit();
    expect(onSet).toHaveBeenCalledWith("2026-10-06", "holiday", null);
  });
});

describe("CompanyCalendarDayEditor:恢复自动", () => {
  it("没手工指定过的日子没有「恢复自动」", async () => {
    await mountEditor(WORKDAY).view;
    expect(byId("ed-restore")).toBeNull();
    expect(byId("ed-auto")).toBeNull();
  });

  it("手工指定的有「恢复自动」并写明自动结果;点了回调那一天", async () => {
    const { onRestore, onSet, view } = mountEditor(MANUAL);
    await view;
    expect(byId("ed-state")?.textContent).toBe("公司旅游 · 放假 · 手工");
    expect(byId("ed-auto")?.textContent).toBe("自动：上班");
    expect(byId("ed-set")?.textContent).toBe("设为上班");
    await click(must(byId("ed-restore"), "restore"));
    expect(onRestore).toHaveBeenCalledWith("2026-06-12");
    expect(onSet).not.toHaveBeenCalled();
  });

  it("来源写 manual 但没有 manual 标记,同样算手工", async () => {
    await mountEditor({ date: "2026-06-12", kind: "holiday", source: "manual" }).view;
    expect(byId("ed-restore")).not.toBeNull();
  });
});

describe("CompanyCalendarDayEditor:保存中与关闭", () => {
  it("busy:设置按钮转圈、重复提交无效,恢复不可点", async () => {
    const { onSet, onRestore, view } = mountEditor(MANUAL, { busy: true });
    await view;
    expect(byId("ed-set")?.getAttribute("aria-busy")).toBe("true");
    expect((byId("ed-restore") as HTMLButtonElement).disabled).toBe(true);
    await submit();
    await click(must(byId("ed-restore"), "restore"));
    expect(onSet).not.toHaveBeenCalled();
    expect(onRestore).not.toHaveBeenCalled();
  });

  it("Esc 不由编辑器处理:收起归承载它的浮层(组字中的 Esc 也不会误关)", async () => {
    const { onSet, onRestore, view } = mountEditor(WORKDAY);
    await view;
    await act(async () => {
      byId("ed-note")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onSet).not.toHaveBeenCalled();
    expect(onRestore).not.toHaveBeenCalled();
  });

  it("英文界面", async () => {
    await mountEditor(WORKDAY, { locale: "en" }).view;
    expect(byId("ed-set")?.textContent).toBe("Set as rest day");
    expect(q("[data-part='calendar-editor']")?.textContent).toContain("Note (optional)");
  });
});
