"use client";

import { EnterprisePermissionDeniedPage } from "../enterprise/surface-helpers";
import { resolveUiLocale } from "../label-locale";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import type { EnterpriseUsageSurfaceProps } from "./types";
import { UsageBody } from "./usage-body";
import { ENTERPRISE_USAGE_LABEL_CATALOG } from "./usage-labels";

// Re-export public API
export type {
  EnterpriseUsageAdapter,
  EnterpriseUsageLabels,
  EnterpriseUsageSurfaceProps,
  UsageClient,
  UsageClientRow,
  UsageDay,
  UsageHeatCell,
  UsageKpi,
  UsageKpis,
  UsageOverview,
  UsagePageDetail,
  UsagePageRow,
  UsagePersonDetail,
  UsagePersonRow,
  UsageRange,
  UsageRangeQuery,
} from "./types";
export { ENTERPRISE_USAGE_LABEL_CATALOG } from "./usage-labels";
export { UsagePeriodHeader, type UsagePeriodHeaderProps } from "./usage-period-header";
export type { PeriodValue } from "../primitives/period-picker-model";
export { useUsagePeriod, type UsagePeriod, type UsagePeriodOptions } from "./use-usage-period";
export { REPORT_TZ, USAGE_RANGE_OPTIONS, incompleteFrom, kpiDelta, usageRange, usageRangeEnding, type UsageRangeDays } from "./usage-model";

// ── Surface ─────────────────────────────────────────────────────────────────

/**
 * 运营数据:谁在用、何时用、用多久、用哪些页面(页面级使用统计)。数据经宿主适配器取自
 * EasyFrame `GET /api/v1/ops/usage*`;统计周期(近 7 / 30 / 90 天或自定义)在地址栏 `?days=`(缺省 30 天不写)/ `?period=`。
 */
export function EnterpriseUsageSurface({
  adapter,
  canView,
  pageLabel,
  labels: labelsProp,
  extraSections,
  headerTabs,
  title: titleProp,
  locale: localeProp,
  testId = "enterprise-usage",
}: EnterpriseUsageSurfaceProps) {
  const locale = resolveUiLocale(localeProp, useUiLocale());
  const labels = useDefaultLabels(ENTERPRISE_USAGE_LABEL_CATALOG, labelsProp, locale);
  const title = titleProp ?? labels.title;
  if (!canView) {
    // 无权限时仍有且只有一个 H1:告诉对方这是哪一页;不发任何请求。
    return <EnterprisePermissionDeniedPage title={title} message={labels.permissionDenied} testId={testId} surface="usage" headerTabs={headerTabs} />;
  }
  return (
    <UsageBody
      adapter={adapter}
      pageLabel={pageLabel}
      extraSections={extraSections}
      headerTabs={headerTabs}
      title={title}
      labels={labels}
      locale={locale}
      testId={testId}
    />
  );
}
