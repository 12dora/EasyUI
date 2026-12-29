"use client";

import { useMemo, type ReactNode } from "react";
import { useAppClock } from "../clock";
import { Icon } from "../icons";
import { resolveUiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { EmptyState } from "../primitives/empty-state";
import { Select } from "../primitives/field";
import { hasContent } from "../primitives/has-content";
import { InlineNotice } from "../primitives/inline-notice";
import { PageHeader } from "../primitives/page-header";
import { Skeleton } from "../primitives/skeleton";
import { WorkbenchTemplate } from "../templates/workbench-template";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { ENTERPRISE_CALENDAR_LABEL_CATALOG } from "./calendar-labels";
import { CalendarLegendRow } from "./calendar-legend";
import { CALENDAR_MONTHS_CLASS } from "./calendar-month-grid";
import { monthsOf, summaryOf, yearRange, type CalendarSummaryCounts } from "./calendar-model";
import { CompanyCalendarYear } from "./calendar-year";
import type { CompanyCalendarSurfaceProps, EnterpriseCalendarLabels } from "./types";

interface SwitcherProps {
  year: number;
  min: number;
  max: number;
  labels: EnterpriseCalendarLabels;
  onChange: (year: number) => void;
  testId: string;
}

/** 年份切换:上一年 / 下拉 / 下一年,到范围两端对应按钮不可点。 */
function YearSwitcher({ year, min, max, labels, onChange, testId }: SwitcherProps) {
  const years = Array.from({ length: max - min + 1 }, (_, index) => min + index);
  return (
    <div className="flex items-center gap-1" role="group" aria-label={labels.yearLabel} data-part="calendar-year-switcher" data-test-id={testId}>
      <Button iconOnly variant="outline" size="sm" aria-label={labels.prevYear} disabled={year <= min} onClick={() => onChange(year - 1)} testId={`${testId}-prev`}>
        <Icon glyph="chevronLeft" size={16} />
      </Button>
      <Select size="sm" width="auto" aria-label={labels.yearLabel} value={String(year)} onChange={(event) => onChange(Number(event.target.value))} testId={`${testId}-select`}>
        {years.map((value) => (
          <option key={value} value={String(value)}>
            {labels.yearOption(value)}
          </option>
        ))}
      </Select>
      <Button iconOnly variant="outline" size="sm" aria-label={labels.nextYear} disabled={year >= max} onClick={() => onChange(year + 1)} testId={`${testId}-next`}>
        <Icon glyph="chevronRight" size={16} />
      </Button>
    </div>
  );
}

/** 加载中的主体:与年历同形的月卡骨架(读屏念「加载中」)。 */
function YearSkeleton({ label, testId }: { label: string; testId: string }) {
  return (
    <div className="@container/calendar-months" role="status" aria-label={label} data-test-id={testId}>
      <div className={CALENDAR_MONTHS_CLASS}>
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} shape="rect" height={340} radius="surface" />
        ))}
      </div>
    </div>
  );
}

interface ErrorNoticeProps {
  error: boolean | string;
  labels: EnterpriseCalendarLabels;
  onRetry: (() => void) | undefined;
  testId: string;
}

/** 加载失败的提示:`error` 给字符串就用它当文案,否则用默认文案;有 `onRetry` 才出「重试」。 */
function ErrorNotice({ error, labels, onRetry, testId }: ErrorNoticeProps) {
  return (
    <InlineNotice
      tone="error"
      message={typeof error === "string" ? error : labels.loadFailed}
      actionLabel={onRetry ? labels.retry : undefined}
      onAction={onRetry}
      testId={testId}
    />
  );
}

interface SurfaceState {
  failed: boolean;
  /** 失败但已有数据:提示放在年历上方(加载中先让位给骨架)。 */
  inlineError: boolean;
  showGrid: boolean;
  showEmpty: boolean;
  /** 失败且没有任何数据:提示顶替主体(加载中仍显示骨架)。 */
  errorOnly: boolean;
}

/** 由 `loading` / `error`(`false` 与空字符串都算没出错)/ 有无数据推出各块的显隐。 */
function surfaceState(loading: boolean, error: boolean | string, hasData: boolean): SurfaceState {
  const failed = error !== false && error !== "";
  return {
    failed,
    inlineError: failed && hasData && !loading,
    showGrid: !loading && hasData,
    showEmpty: !loading && !failed && !hasData,
    errorOnly: failed && !hasData && !loading,
  };
}

interface HeaderProps {
  title: string;
  subtitle: CompanyCalendarSurfaceProps["subtitle"];
  tabs: CompanyCalendarSurfaceProps["headerTabs"];
  actions: CompanyCalendarSurfaceProps["actions"];
  switcher: SwitcherProps;
  /** 有年历时才给:给了就写全年天数与图例。 */
  summary: CalendarSummaryCounts | null;
  testId: string;
}

/** 页头区:标题 / 页签 / 操作,下面一行年份切换 + 全年天数 + 图例。 */
function SurfaceHeader({ title, subtitle, tabs, actions, switcher, summary, testId }: HeaderProps) {
  const { labels } = switcher;
  return (
    <div className="ui-stack-lg">
      <PageHeader title={title} subtitle={subtitle} tabs={tabs} actions={actions} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <YearSwitcher {...switcher} />
          {summary ? (
            <p className="text-body tabular-nums text-ink-soft" data-part="calendar-summary" data-test-id={`${testId}-summary`}>
              {labels.summary(summary.work, summary.holiday, summary.extra)}
            </p>
          ) : null}
        </div>
        {summary ? <CalendarLegendRow labels={labels} testId={`${testId}-legend`} /> : null}
      </div>
    </div>
  );
}

/** 提示位:失败但已有数据时先放错误提示,再放宿主的 `status`;两者都没有则不占位。 */
function noticeSlotOf(status: ReactNode, notice: ReactNode | null): ReactNode {
  if (!hasContent(status) && !notice) return undefined;
  return (
    <div className="flex flex-col gap-2">
      {notice}
      {status}
    </div>
  );
}

/** 解析语言、文案、今天与三态(默认值集中在这里,组件本体只做拼装)。 */
function useSurfaceBasics(props: CompanyCalendarSurfaceProps) {
  const locale = resolveUiLocale(props.locale, useUiLocale());
  const labels = useDefaultLabels(ENTERPRISE_CALENDAR_LABEL_CATALOG, props.labels, locale);
  const clockToday = useAppClock().today();
  const today = props.today ?? clockToday;
  const loading = props.loading ?? false;
  const error = props.error ?? false;
  const hasData = props.days.length > 0 || props.restWeekdays.length > 0;
  return {
    locale,
    labels,
    today,
    loading,
    error,
    testId: props.testId ?? "enterprise-calendar",
    title: props.title ?? labels.title,
    range: yearRange(Number(today.slice(0, 4)), props.year, props.minYear, props.maxYear),
    state: surfaceState(loading, error, hasData),
  };
}

/**
 * 公司日历页体:页头(标题、页签、操作)→ 年份切换 + 全年天数 + 图例 → 提示位 → 一年 12 个月的格子与放假安排。
 * 数据全部经 props 进来,库内不取数:`year` 受控(`onYearChange`),`days` 可稀疏、`restWeekdays` 补全其余日子;
 * 加载中显示骨架,失败显示带「重试」的提示(已有数据时留着年历、提示放在上方),没有任何日历数据显示空态。
 * 可编辑的宿主传 `renderDayPopover`(如 `CompanyCalendarDayEditor`),只读的宿主什么都不传:格子不可点。
 */
export function CompanyCalendarSurface(props: CompanyCalendarSurfaceProps) {
  const { year, onYearChange, days, restWeekdays, national, onDayClick, renderDayPopover } = props;
  const { subtitle, headerTabs, status, actions, onRetry } = props;
  const { locale, labels, today, loading, error, testId, title, range, state } = useSurfaceBasics(props);
  const summary = useMemo(() => summaryOf(monthsOf({ year, days, restWeekdays, labels })), [year, days, restWeekdays, labels]);
  const notice = <ErrorNotice error={error} labels={labels} onRetry={onRetry} testId={`${testId}-error`} />;
  const header = (
    <SurfaceHeader
      title={title}
      subtitle={subtitle}
      tabs={headerTabs}
      actions={actions}
      switcher={{ year, min: range.min, max: range.max, labels, onChange: onYearChange, testId: `${testId}-year` }}
      summary={state.showGrid ? summary : null}
      testId={testId}
    />
  );
  const grid = (
    <CompanyCalendarYear
      year={year}
      days={days}
      restWeekdays={restWeekdays}
      national={national}
      today={today}
      onDayClick={onDayClick}
      renderDayPopover={renderDayPopover}
      labels={labels}
      locale={locale}
      testId={`${testId}-grid`}
    />
  );
  const empty = state.showEmpty ? <EmptyState surface="card" title={labels.empty} testId={`${testId}-empty`} /> : null;
  return (
    <section data-test-id={testId} data-enterprise-surface="calendar">
      <WorkbenchTemplate
        header={header}
        notice={noticeSlotOf(status, state.inlineError ? notice : null)}
        loading={loading}
        skeleton={<YearSkeleton label={labels.loading} testId={`${testId}-loading`} />}
        error={state.errorOnly ? notice : undefined}
        main={state.showGrid ? grid : empty}
        staggerChildren={false}
        locale={locale}
      />
    </section>
  );
}
