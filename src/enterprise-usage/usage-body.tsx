"use client";

import { useCallback, useState, type ReactNode } from "react";
import type { AsyncData } from "../data/use-async-data";
import type { UiLocale } from "../label-locale";
import { Card } from "../primitives/card-root";
import { CardGrid } from "../primitives/card-grid";
import { EmptyState } from "../primitives/empty-state";
import { InlineNotice } from "../primitives/inline-notice";
import { Section } from "../primitives/section";
import { WorkbenchTemplate } from "../templates/workbench-template";
import type { EnterpriseUsageAdapter, EnterpriseUsageLabels, UsageOverview, UsagePageRow, UsagePersonRow, UsageRangeQuery } from "./types";
import { UsageClientsCard, UsageHeatmapCard, UsageTrendCard } from "./usage-charts";
import { UsagePageDrawer, UsagePersonDrawer } from "./usage-drawers";
import { UsageKpiRow } from "./usage-kpis";
import { incompleteFrom, isEmptyUsage } from "./usage-model";
import { UsagePeriodHeader } from "./usage-period-header";
import { UsagePagesTable, UsagePeopleTable } from "./usage-tables";
import { useUsageOverview, useUsagePage, useUsagePerson, useUsageScope } from "./use-usage-data";
import { useUsagePeriod } from "./use-usage-period";

const TWO_UP = { base: 1, lg: 2 } as const;

type PageLabel = ((path: string) => string | null) | undefined;

export interface UsageBodyProps {
  adapter: EnterpriseUsageAdapter;
  pageLabel: PageLabel;
  extraSections?: ReactNode;
  headerTabs?: ReactNode;
  title: string;
  labels: EnterpriseUsageLabels;
  locale: UiLocale;
  testId: string;
}

interface MainProps {
  data: UsageOverview;
  pageLabel: PageLabel;
  onPerson: (row: UsagePersonRow) => void;
  onPage?: (row: UsagePageRow) => void;
  extraSections?: ReactNode;
  labels: EnterpriseUsageLabels;
  locale: UiLocale;
  testId: string;
}

function UsageMain({ data, pageLabel, onPerson, onPage, extraSections, labels, locale, testId }: MainProps) {
  if (isEmptyUsage(data)) {
    return (
      <>
        <EmptyState surface="card" title={labels.empty} testId={`${testId}-empty`} />
        {extraSections}
      </>
    );
  }
  const common = { labels, locale, testId };
  const heatmap = <UsageHeatmapCard heatmap={data.heatmap} {...common} />;
  return (
    <>
      <UsageTrendCard daily={data.daily} incompleteFrom={incompleteFrom(data.range, data.asOf)} {...common} />
      {data.clients.length > 1 ? (
        <CardGrid columns={TWO_UP}>
          {heatmap}
          <UsageClientsCard clients={data.clients} {...common} />
        </CardGrid>
      ) : (
        heatmap
      )}
      <Card flush testId={`${testId}-pages`}>
        <Section flush bodyFlush title={labels.pages}>
          <UsagePagesTable rows={data.pages} pageLabel={pageLabel} onOpen={onPage} labels={labels} locale={locale} testId={`${testId}-pages-table`} />
        </Section>
      </Card>
      <Card flush testId={`${testId}-people`}>
        <Section flush bodyFlush title={labels.peopleTable}>
          <UsagePeopleTable rows={data.people} pageLabel={pageLabel} onOpen={onPerson} labels={labels} locale={locale} testId={`${testId}-people-table`} />
        </Section>
      </Card>
      {extraSections}
    </>
  );
}

/** 首屏加载 / 首屏失败(替代主体)/ 有数据时失败(提示条,保留旧数据)。 */
function overviewStatus(overview: AsyncData<UsageOverview>, failed: ReactNode) {
  const hasData = overview.data !== null;
  return {
    loading: overview.loading && !hasData,
    error: overview.error && !hasData ? failed : undefined,
    notice: overview.error && hasData ? failed : null,
  };
}

type Common = Pick<UsageBodyProps, "labels" | "locale" | "testId">;

/** 个人 / 页面明细的打开状态、数据与两个抽屉;没有 `adapter.page` 时页面明细不可开。`scope` 是本面的缓存命名空间。 */
function useUsageDetails(scope: string, adapter: EnterpriseUsageAdapter, range: UsageRangeQuery, pageLabel: PageLabel, common: Common) {
  const [person, setPerson] = useState<UsagePersonRow | null>(null);
  const [pagePath, setPagePath] = useState<string | null>(null);
  const personState = useUsagePerson(scope, adapter, person?.accountId ?? null, range);
  const pageState = useUsagePage(scope, adapter, pagePath, range);
  const openPage = useCallback((row: UsagePageRow) => setPagePath(row.path), []);
  const { labels, locale, testId } = common;
  const drawers = (
    <>
      <UsagePersonDrawer person={person} state={personState} pageLabel={pageLabel} onClose={() => setPerson(null)} labels={labels} locale={locale} testId={`${testId}-person`} />
      {adapter.page ? (
        <UsagePageDrawer path={pagePath} state={pageState} pageLabel={pageLabel} onClose={() => setPagePath(null)} labels={labels} locale={locale} testId={`${testId}-page`} />
      ) : null}
    </>
  );
  return { openPerson: setPerson, openPage: adapter.page ? openPage : undefined, drawers };
}

/** 有数据时的指标行与主区;区间内没有访问时不画指标行(主区是一个空态)。 */
function overviewSlots(data: UsageOverview | null, main: Omit<MainProps, "data">): { kpis?: ReactNode; main: ReactNode } {
  if (!data) return { main: null };
  const kpis = isEmptyUsage(data) ? undefined : <UsageKpiRow kpis={data.kpis} days={data.range.days} labels={main.labels} locale={main.locale} testId={main.testId} />;
  return { kpis, main: <UsageMain data={data} {...main} /> };
}

/** 有查看权限时的整页:页头(数据时间 + 统计周期)→ 指标行 → 图表与表格,外加两个明细抽屉。 */
export function UsageBody({ adapter, pageLabel, extraSections, headerTabs, title, labels, locale, testId }: UsageBodyProps) {
  const { days, setDays, period, setPeriod, range } = useUsagePeriod();
  const scope = useUsageScope();
  const overview = useUsageOverview(scope, adapter, range, true);
  const common = { labels, locale, testId };
  const details = useUsageDetails(scope, adapter, range, pageLabel, common);
  const failed = <InlineNotice tone="error" message={labels.loadFailed} actionLabel={labels.retry} onAction={overview.reload} testId={`${testId}-error`} />;
  const status = overviewStatus(overview, failed);
  const slots = overviewSlots(overview.data, { pageLabel, onPerson: details.openPerson, onPage: details.openPage, extraSections, ...common });
  return (
    <section data-test-id={testId} data-enterprise-surface="usage">
      <WorkbenchTemplate
        header={<UsagePeriodHeader title={title} headerTabs={headerTabs} asOf={overview.data?.asOf ?? null} days={days} onDays={setDays} period={period} onPeriod={setPeriod} {...common} />}
        {...status}
        stale={overview.refreshing}
        staggerChildren={false}
        locale={locale}
        {...slots}
      />
      {details.drawers}
    </section>
  );
}
