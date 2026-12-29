"use client";

import type { ReactNode } from "react";
import type { AsyncData } from "../data/use-async-data";
import type { UiLocale } from "../label-locale";
import { FactGrid } from "../primitives/fact-grid";
import { InlineNotice } from "../primitives/inline-notice";
import { Section } from "../primitives/section";
import { Skeleton } from "../primitives/skeleton";
import { SlideOver } from "../primitives/slide-over";
import type { EnterpriseUsageLabels, UsageKpis, UsagePageDetail, UsagePersonDetail } from "./types";
import { UsageDailyChart, UsageHeatmap } from "./usage-charts";
import { countText, durationText } from "./usage-format";
import { activeDaysOf, incompleteFrom, pageText } from "./usage-model";
import { UsagePagesTable, UsagePeopleTable } from "./usage-tables";

const DAILY_HEIGHT = 160;

interface Common {
  labels: EnterpriseUsageLabels;
  locale: UiLocale;
  testId: string;
}

type PageLabel = ((path: string) => string | null) | undefined;

/** 加载中骨架 / 失败(带重试)/ 明细正文;有旧数据时复查失败,提示条压在旧数据上方(与总览一致),不静默留着旧数据。 */
function DrawerState<T>({ state, labels, testId, children }: { state: AsyncData<T>; labels: EnterpriseUsageLabels; testId: string; children: (data: T) => ReactNode }) {
  const failed = state.error ? <InlineNotice tone="error" message={labels.loadFailed} actionLabel={labels.retry} onAction={state.reload} testId={`${testId}-error`} /> : null;
  if (state.data) {
    return (
      <div className="ui-stack-lg">
        {failed}
        {children(state.data)}
      </div>
    );
  }
  return failed ?? <Skeleton lines={6} testId={`${testId}-loading`} />;
}

function kpiFacts(kpis: UsageKpis, extra: { key: string; label: string; value: string }, labels: EnterpriseUsageLabels, locale: UiLocale) {
  return [
    { key: "visible", label: labels.visibleTime, value: durationText(kpis.visibleSeconds.value, locale) },
    { key: "pageViews", label: labels.pageViews, value: countText(kpis.pageViews.value, locale) },
    extra,
  ];
}

function DailySection({ detail, labels, locale, testId }: Common & { detail: UsagePersonDetail | UsagePageDetail }) {
  return (
    <Section flush title={labels.dailyVisible}>
      <UsageDailyChart
        daily={detail.daily}
        metric="visibleSeconds"
        incompleteFrom={incompleteFrom(detail.range, detail.asOf)}
        height={DAILY_HEIGHT}
        title={labels.dailyVisible}
        labels={labels}
        locale={locale}
        testId={`${testId}-daily`}
      />
    </Section>
  );
}

function PersonBody({ detail, pageLabel, labels, locale, testId }: Common & { detail: UsagePersonDetail; pageLabel: PageLabel }) {
  const facts = kpiFacts(detail.kpis, { key: "activeDays", label: labels.activeDays, value: countText(activeDaysOf(detail.daily), locale) }, labels, locale);
  return (
    <div className="ui-stack-lg" data-test-id={`${testId}-detail`}>
      <FactGrid columns={3} items={facts} testId={`${testId}-facts`} />
      <DailySection detail={detail} labels={labels} locale={locale} testId={testId} />
      <Section flush title={labels.heatmap}>
        <UsageHeatmap heatmap={detail.heatmap} compact labels={labels} locale={locale} testId={`${testId}-heatmap`} />
      </Section>
      <Section flush bodyFlush title={labels.pages}>
        <UsagePagesTable rows={detail.pages} pageLabel={pageLabel} withPeople={false} labels={labels} locale={locale} testId={`${testId}-pages`} />
      </Section>
    </div>
  );
}

/** 个人明细:使用时长 / 访问次数 / 活跃天数,每日使用时长,使用时段,访问过的页面。 */
export function UsagePersonDrawer({ person, state, pageLabel, onClose, labels, locale, testId }: Common & {
  person: { accountId: string; name: string } | null;
  state: AsyncData<UsagePersonDetail>;
  pageLabel: PageLabel;
  onClose: () => void;
}) {
  return (
    <SlideOver open={person !== null} onClose={onClose} title={person?.name ?? ""} size="2xl" locale={locale} testId={testId}>
      {person ? (
        <DrawerState state={state} labels={labels} testId={testId}>
          {(detail) => <PersonBody detail={detail} pageLabel={pageLabel} labels={labels} locale={locale} testId={testId} />}
        </DrawerState>
      ) : null}
    </SlideOver>
  );
}

function PageBody({ detail, labels, locale, testId }: Common & { detail: UsagePageDetail }) {
  const facts = kpiFacts(detail.kpis, { key: "people", label: labels.people, value: countText(detail.kpis.people.value, locale) }, labels, locale);
  return (
    <div className="ui-stack-lg" data-test-id={`${testId}-detail`}>
      <FactGrid columns={3} items={facts} testId={`${testId}-facts`} />
      <DailySection detail={detail} labels={labels} locale={locale} testId={testId} />
      <Section flush bodyFlush title={labels.peopleTable}>
        <UsagePeopleTable rows={detail.people} pageLabel={undefined} withTopPage={false} labels={labels} locale={locale} testId={`${testId}-people`} />
      </Section>
    </div>
  );
}

/** 页面明细:人数 / 访问次数 / 使用时长,每日使用时长,用过这个页面的人。 */
export function UsagePageDrawer({ path, state, pageLabel, onClose, labels, locale, testId }: Common & {
  path: string | null;
  state: AsyncData<UsagePageDetail>;
  pageLabel: PageLabel;
  onClose: () => void;
}) {
  const text = path === null ? null : pageText(path, pageLabel);
  return (
    <SlideOver open={path !== null} onClose={onClose} title={text?.primary ?? ""} description={text?.secondary ?? undefined} size="xl" locale={locale} testId={testId}>
      {path !== null ? (
        <DrawerState state={state} labels={labels} testId={testId}>
          {(detail) => <PageBody detail={detail} labels={labels} locale={locale} testId={testId} />}
        </DrawerState>
      ) : null}
    </SlideOver>
  );
}
