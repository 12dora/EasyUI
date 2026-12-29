"use client";

import { CompanyCalendarDayEditor, CompanyCalendarSurface, type CompanyCalendarDay } from "@easy-enterprise/ui/enterprise-calendar";
import { Button } from "@easy-enterprise/ui/primitives/button";
import { InlineNotice } from "@easy-enterprise/ui/primitives/inline-notice";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { DEMO_REST_WEEKDAYS, DEMO_TODAY, demoDays, demoNational, restoreAuto, setManual } from "./enterprise-calendar-fixtures";

/*
 * 公司日历:同一份年历,可编辑的宿主(EasyAuth)给浮层编辑器,只读的宿主(各应用)什么都不给。
 * 演示数据只含与每周休息日(周六、周日)不同的日子;10 月 8 日国家放假而公司上班,格上有小点,悬停 / 浮层里有「国家:放假」。
 */

const YEARS = { minYear: 2025, maxYear: 2027 } as const;

function EditableDemo() {
  const [year, setYear] = useState(2026);
  const [days, setDays] = useState<CompanyCalendarDay[]>(() => demoDays(2026));
  const national = demoNational(year);
  const changeYear = (next: number) => {
    setYear(next);
    setDays(demoDays(next));
  };
  return (
    <CompanyCalendarSurface
      year={year}
      onYearChange={changeYear}
      {...YEARS}
      days={days}
      restWeekdays={DEMO_REST_WEEKDAYS}
      national={national}
      today={DEMO_TODAY}
      locale="zh-CN"
      actions={
        <Button variant="outline" onClick={() => setDays(demoDays(year))} testId="enterprise-calendar-demo-regenerate">
          重新生成
        </Button>
      }
      status={<InlineNotice tone="info" message="已同步国家放假安排" testId="enterprise-calendar-demo-status" />}
      renderDayPopover={(day, close) => (
        <CompanyCalendarDayEditor
          day={day}
          restWeekdays={DEMO_REST_WEEKDAYS}
          national={national.find((item) => item.date === day.date) ?? null}
          locale="zh-CN"
          onSet={(date, kind, note) => {
            setDays((current) => setManual(current, date, kind, note));
            close();
          }}
          onRestore={(date) => {
            setDays((current) => restoreAuto(current, date));
            close();
          }}
          testId="enterprise-calendar-demo-editor"
        />
      )}
      testId="enterprise-calendar-demo"
    />
  );
}

function ReadonlyDemo() {
  const [year, setYear] = useState(2026);
  return (
    <CompanyCalendarSurface
      year={year}
      onYearChange={setYear}
      {...YEARS}
      days={demoDays(year)}
      restWeekdays={DEMO_REST_WEEKDAYS}
      national={demoNational(year)}
      today={DEMO_TODAY}
      locale="zh-CN"
      actions={
        <Button variant="link" href="#/enterprise-calendar" testId="enterprise-calendar-readonly-link">
          在 EasyAuth 维护
        </Button>
      }
      testId="enterprise-calendar-readonly-demo"
    />
  );
}

export default function EnterpriseCalendarPage() {
  return (
    <div data-gallery-page="enterprise-calendar" className="flex flex-col gap-8">
      <Demo title="可编辑" description="宿主给 renderDayPopover(这里是 CompanyCalendarDayEditor):点一天设为休息 / 上班,手工指定的可恢复自动。「重新生成」「提示」由宿主经 actions / status 放入。">
        <EditableDemo />
      </Demo>
      <Demo title="只读" description="不给 renderDayPopover 与 onDayClick:格子不是按钮,悬停与读屏仍有日期、状态、来源与国家安排。">
        <ReadonlyDemo />
      </Demo>
      <Demo title="状态" description="加载中、加载失败(可重试)与没有日历数据。">
        <StateGrid columns={2}>
          <Variant label="加载中">
            <CompanyCalendarSurface year={2026} onYearChange={() => undefined} days={[]} restWeekdays={[]} loading locale="zh-CN" testId="enterprise-calendar-loading-demo" />
          </Variant>
          <Variant label="加载失败">
            <CompanyCalendarSurface year={2026} onYearChange={() => undefined} days={[]} restWeekdays={[]} error onRetry={() => undefined} locale="zh-CN" testId="enterprise-calendar-failing-demo" />
          </Variant>
          <Variant label="无数据">
            <CompanyCalendarSurface year={2026} onYearChange={() => undefined} days={[]} restWeekdays={[]} locale="zh-CN" testId="enterprise-calendar-empty-demo" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
