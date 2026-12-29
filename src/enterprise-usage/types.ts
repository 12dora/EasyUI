import type { ReactNode } from "react";
import type { UiLocale } from "../label-locale";

/**
 * 运营数据(页面级使用统计)的查询载荷:与 EasyFrame `GET /api/v1/ops/usage*` 一一对应(camelCase)。
 * 日 / 小时分桶与日期一律按固定报表时区 `Asia/Shanghai`;时间戳为带偏移的 ISO-8601。
 */

/** 查询区间:`YYYY-MM-DD`,含首尾,报表时区。 */
export interface UsageRangeQuery {
  from: string;
  to: string;
}

/** 终端:浏览器 / 钉钉 / 微信 / 飞书。 */
export type UsageClient = "browser" | "dingtalk" | "wechat" | "feishu";

export interface UsageRange {
  from: string;
  to: string;
  days: number;
  /** 上一周期:`from` 之前同样天数。 */
  prevFrom: string;
  prevTo: string;
}

/** 本期值与上一周期值(整数)。 */
export interface UsageKpi {
  value: number;
  prev: number;
}

export interface UsageKpis {
  /** 至少有一次访问的账号数(个人明细里为 1 / 0)。 */
  people: UsageKpi;
  pageViews: UsageKpi;
  /** round(sum(visible_ms) / 1000)。 */
  visibleSeconds: UsageKpi;
}

/** 每天一行,零值补齐,升序。 */
export interface UsageDay {
  day: string;
  people: number;
  pageViews: number;
  visibleSeconds: number;
}

/** 恰好 7 × 24 格;`weekday` 为 ISO 星期(1 = 周一),`hour` 0–23。 */
export interface UsageHeatCell {
  weekday: number;
  hour: number;
  pageViews: number;
  visibleSeconds: number;
  people: number;
}

export interface UsageClientRow {
  client: UsageClient;
  people: number;
  pageViews: number;
  visibleSeconds: number;
}

/** 页面排行的一行;`path` 是路由模板(如 `/app/contracts/[id]`)。 */
export interface UsagePageRow {
  path: string;
  people: number;
  pageViews: number;
  visibleSeconds: number;
}

export interface UsagePersonRow {
  accountId: string;
  /** 宿主账号显示名;账号已删除时为账号 id。 */
  name: string;
  pageViews: number;
  activeDays: number;
  visibleSeconds: number;
  lastActiveAt: string;
  /** 区间内使用时长最多的页面(页面明细里 = 该页面)。 */
  topPath: string;
}

interface UsageReportBase {
  asOf: string;
  range: UsageRange;
  kpis: UsageKpis;
  daily: UsageDay[];
}

/** `GET /api/v1/ops/usage?from&to`。 */
export interface UsageOverview extends UsageReportBase {
  heatmap: UsageHeatCell[];
  /** 只含有访问的终端,按访问次数降序。 */
  clients: UsageClientRow[];
  /** 按使用时长降序的前 100 个页面。 */
  pages: UsagePageRow[];
  /** 区间内有访问的全部人员,按使用时长降序。 */
  people: UsagePersonRow[];
}

/** `GET /api/v1/ops/usage/people/{accountId}?from&to`。 */
export interface UsagePersonDetail extends UsageReportBase {
  person: { accountId: string; name: string };
  heatmap: UsageHeatCell[];
  pages: UsagePageRow[];
}

/** `GET /api/v1/ops/usage/pages?path&from&to`。 */
export interface UsagePageDetail extends UsageReportBase {
  path: string;
  people: UsagePersonRow[];
}

/** 宿主适配器:把三条查询路由接到自己的 API 客户端上,`signal` 必须透传给请求。 */
export interface EnterpriseUsageAdapter {
  overview(q: UsageRangeQuery, signal?: AbortSignal): Promise<UsageOverview>;
  person(accountId: string, q: UsageRangeQuery, signal?: AbortSignal): Promise<UsagePersonDetail>;
  /** 可选:给了才能从页面排行打开页面明细。 */
  page?(path: string, q: UsageRangeQuery, signal?: AbortSignal): Promise<UsagePageDetail>;
}

/** 本面全部文案;缺省取 `ENTERPRISE_USAGE_LABEL_CATALOG`(按语言),宿主逐键覆盖。 */
export interface EnterpriseUsageLabels {
  title: string;
  permissionDenied: string;
  loadFailed: string;
  retry: string;
  /** 统计周期切换的读屏名。 */
  range: string;
  rangeOption: (days: number) => string;
  /** 周期条里自定义周期(月 / 周 / 日期区间)的一项。 */
  rangeCustom: string;
  /** KPI 涨跌的对比基准。 */
  versus: (days: number) => string;
  empty: string;
  people: string;
  pageViews: string;
  visibleTime: string;
  unitPeople: string;
  unitViews: string;
  unitHours: string;
  unitMinutes: string;
  trend: string;
  trendMetric: string;
  heatmap: string;
  /** 周一 … 周日。 */
  weekdays: readonly string[];
  heatSlot: (weekday: string, hour: string) => string;
  heatValue: (duration: string, people: string) => string;
  heatSummary: (slot: string, duration: string) => string;
  heatSummaryEmpty: string;
  less: string;
  more: string;
  clients: string;
  clientNames: Record<UsageClient, string>;
  pages: string;
  page: string;
  activeDays: string;
  lastActive: string;
  topPage: string;
  peopleTable: string;
  /** 人员表首列表头(姓名)。 */
  personName: string;
  /** 页面排行的人数列表头。 */
  pagePeople: string;
  noRows: string;
  dailyVisible: string;
}

export interface EnterpriseUsageSurfaceProps {
  adapter: EnterpriseUsageAdapter;
  /** 没有查看权限(`ops.usage.view`)时只画页头 + 无权限提示,不请求数据。 */
  canView: boolean;
  /** 路由模板 → 页面名(`/app/contracts/[id]` → 「合同详情」);返回 null 显示路径本身。 */
  pageLabel?: (path: string) => string | null;
  labels?: Partial<EnterpriseUsageLabels>;
  /** 宿主自己的卡片,排在标准分区之后。 */
  extraSections?: ReactNode;
  /** 宿主分区页签,放进页头 `tabs`(统计周期条仍在页头下方);无权限页同样显示,不因换成拒绝态而消失再出现。 */
  headerTabs?: ReactNode;
  /** 缺省取文案目录的 `title`(「运营数据」)。 */
  title?: string;
  /** 文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 根节点 `data-test-id`,缺省 `"enterprise-usage"`;部件为 `${testId}-<部件>`。 */
  testId?: string;
}
