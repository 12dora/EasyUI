/**
 * 运营数据面行为测试共用夹具:样例报表、假适配器、挂载与查询。只给测试用,不进任何导出入口。
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach, vi } from "vitest";

import { createAppClock, type AppClock } from "../clock-core";
import { AppClockProvider } from "../clock";
import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { UiLocale } from "../label-locale";
import { EnterpriseUsageSurface } from "./index";
import type { EnterpriseUsageAdapter, UsageClientRow, UsageOverview, UsagePageDetail, UsagePersonDetail, UsagePersonRow, UsageRange, UsageRangeQuery } from "./types";

/** 北京时间 2026-12-01 10:30。 */
export const CLOCK = createAppClock({ now: () => new Date("2026-12-01T02:30:00Z") });
export const AS_OF = "2026-12-01T10:30:00+08:00";

export const RANGE_30 = { from: "2026-11-02", to: "2026-12-01" };
export const RANGE_7 = { from: "2026-11-25", to: "2026-12-01" };
export const RANGE_90 = { from: "2026-09-03", to: "2026-12-01" };

const DAY_MS = 86_400_000;
const kpi = (value: number, prev: number) => ({ value, prev });

/** 区间天数取自查询本身(换周期后 KPI 的「较前 N 天」跟着变)。 */
export function rangeOf(q: UsageRangeQuery): UsageRange {
  const days = Math.round((Date.parse(`${q.to}T00:00:00Z`) - Date.parse(`${q.from}T00:00:00Z`)) / DAY_MS) + 1;
  return { from: q.from, to: q.to, days, prevFrom: "2026-01-01", prevTo: "2026-01-02" };
}

const daily = [
  { day: "2026-11-30", people: 2, pageViews: 30, visibleSeconds: 5400 },
  { day: "2026-12-01", people: 1, pageViews: 5, visibleSeconds: 600 },
];
/** 周二 09:00,2.5 小时、2 人。 */
const heatmap = [{ weekday: 2, hour: 9, pageViews: 20, visibleSeconds: 9000, people: 2 }];

export const PEOPLE: UsagePersonRow[] = [
  { accountId: "u-wang", name: "王小明", pageViews: 20, activeDays: 2, visibleSeconds: 4200, lastActiveAt: "2026-12-01T09:30:00+08:00", topPath: "/app/contracts/[id]" },
  { accountId: "u-zhang", name: "张三", pageViews: 15, activeDays: 1, visibleSeconds: 1800, lastActiveAt: "2026-11-30T16:00:00+08:00", topPath: "/app/customers" },
];

const TWO_CLIENTS: UsageClientRow[] = [
  { client: "browser", people: 2, pageViews: 30, visibleSeconds: 5000 },
  { client: "dingtalk", people: 1, pageViews: 5, visibleSeconds: 1000 },
];

export interface OverviewOptions {
  empty?: boolean;
  clients?: UsageClientRow[];
  people?: UsagePersonRow[];
}

export function overviewOf(q: UsageRangeQuery, options: OverviewOptions = {}): UsageOverview {
  if (options.empty) {
    return { asOf: AS_OF, range: rangeOf(q), kpis: { people: kpi(0, 3), pageViews: kpi(0, 40), visibleSeconds: kpi(0, 900) }, daily: [], heatmap: [], clients: [], pages: [], people: [] };
  }
  return {
    asOf: AS_OF,
    range: rangeOf(q),
    kpis: { people: kpi(2, 1), pageViews: kpi(35, 28), visibleSeconds: kpi(6000, 4000) },
    daily,
    heatmap,
    clients: options.clients ?? TWO_CLIENTS,
    pages: [
      { path: "/app/contracts/[id]", people: 2, pageViews: 20, visibleSeconds: 4000 },
      { path: "/app/customers", people: 1, pageViews: 15, visibleSeconds: 2000 },
    ],
    people: options.people ?? PEOPLE,
  };
}

export function personDetail(accountId: string, q: UsageRangeQuery): UsagePersonDetail {
  const row = PEOPLE.find((person) => person.accountId === accountId);
  if (!row) throw new Error(`unknown account ${accountId}`);
  return {
    asOf: AS_OF,
    range: rangeOf(q),
    person: { accountId: row.accountId, name: row.name },
    kpis: { people: kpi(1, 1), pageViews: kpi(row.pageViews, 0), visibleSeconds: kpi(row.visibleSeconds, 0) },
    daily,
    heatmap,
    pages: [{ path: "/app/orders", people: 1, pageViews: 3, visibleSeconds: 300 }],
  };
}

export function pageDetail(path: string, q: UsageRangeQuery): UsagePageDetail {
  return { asOf: AS_OF, range: rangeOf(q), path, kpis: { people: kpi(2, 0), pageViews: kpi(20, 0), visibleSeconds: kpi(4000, 0) }, daily, people: PEOPLE };
}

export function fakeAdapter(options: OverviewOptions & { withPage?: boolean } = {}) {
  return {
    overview: vi.fn((q: UsageRangeQuery, _signal?: AbortSignal) => Promise.resolve(overviewOf(q, options))),
    person: vi.fn((accountId: string, q: UsageRangeQuery, _signal?: AbortSignal) => Promise.resolve(personDetail(accountId, q))),
    page: options.withPage ? vi.fn((path: string, q: UsageRangeQuery, _signal?: AbortSignal) => Promise.resolve(pageDetail(path, q))) : undefined,
  };
}

/** 一次挂起的总览请求:测试决定何时(以什么顺序)落地。 */
export interface PendingOverview {
  q: UsageRangeQuery;
  signal: AbortSignal | undefined;
  resolve: () => void;
}

/** 每次总览请求都挂起,记进 `calls`,由测试逐个 `resolve()`。 */
export function deferredOverview() {
  const calls: PendingOverview[] = [];
  const overview = vi.fn(
    (q: UsageRangeQuery, signal?: AbortSignal) =>
      new Promise<UsageOverview>((resolve) => {
        calls.push({ q, signal, resolve: () => resolve(overviewOf(q)) });
      }),
  );
  return { calls, overview };
}

export const pageLabel = (path: string) => (path === "/app/contracts/[id]" ? "合同详情" : null);

let view: MountedView | null = null;

/** 每个用例:减少动态(主体直接替换,不走淡入淡出计时器);结束卸载并清掉地址栏查询串。 */
export function installSurfaceHooks(): void {
  beforeEach(() => {
    installReducedMotion(true);
  });
  afterEach(async () => {
    await view?.unmount();
    view = null;
    window.history.replaceState(null, "", "/");
  });
}

export interface SurfaceOptions {
  canView?: boolean;
  clock?: AppClock;
  locale?: UiLocale;
  headerTabs?: ReactNode;
}

export function surface(adapter: EnterpriseUsageAdapter, options: SurfaceOptions = {}) {
  return (
    <AppClockProvider clock={options.clock ?? CLOCK}>
      <EnterpriseUsageSurface adapter={adapter} canView={options.canView ?? true} pageLabel={pageLabel} locale={options.locale ?? "zh-CN"} headerTabs={options.headerTabs} />
    </AppClockProvider>
  );
}

export async function mountSurface(adapter: EnterpriseUsageAdapter, options: SurfaceOptions = {}): Promise<MountedView> {
  view = await mount(surface(adapter, options));
  await settle(30);
  return view;
}

export const q = (selector: string): HTMLElement | null => document.body.querySelector<HTMLElement>(selector);
export const byId = (id: string): HTMLElement | null => q(`[data-test-id='${id}']`);

export function must(element: HTMLElement | null, what: string): HTMLElement {
  if (!element) throw new Error(`missing ${what}`);
  return element;
}

export const rangeOption = (days: number): HTMLElement => must(q(`[data-test-id='enterprise-usage-range'] [data-range='${days}']`), `${days}-day option`);

export const customOption = (): HTMLElement => must(q("[data-test-id='enterprise-usage-range'] [data-range='custom']"), "custom option");

/** 自定义周期选择器里的粒度按钮(月 / 周 / 区间)。 */
export function granularityOption(label: string): HTMLElement {
  const buttons = Array.from(document.body.querySelectorAll<HTMLElement>("[data-test-id='enterprise-usage-period-granularity'] button"));
  return must(buttons.find((button) => button.textContent === label) ?? null, `${label} granularity`);
}
