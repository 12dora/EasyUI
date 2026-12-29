import { addDays } from "@easy-enterprise/ui/clock";
import type {
  EnterpriseUsageAdapter,
  UsageClientRow,
  UsageDay,
  UsageHeatCell,
  UsageOverview,
  UsagePageRow,
  UsagePersonRow,
  UsageRangeQuery,
} from "@easy-enterprise/ui/enterprise-usage";

/*
 * 运营数据的演示后端:按查询区间确定性地生成数据(同一天同一人每次一样),工作日上班时段最忙。
 * 人名、路径都是演示值。
 */

const PEOPLE = [
  { accountId: "u-wangxm", name: "王小明", weight: 1.0 },
  { accountId: "u-zhangs", name: "张三", weight: 0.8 },
  { accountId: "u-lis", name: "李四", weight: 0.6 },
  { accountId: "u-zhaom", name: "赵敏", weight: 0.45 },
  { accountId: "u-chenj", name: "陈静", weight: 0.3 },
  { accountId: "u-liuy", name: "刘洋", weight: 0.15 },
];

const PAGES = [
  { path: "/app/customers", weight: 1.0 },
  { path: "/app/contracts/[id]", weight: 0.8 },
  { path: "/app/orders", weight: 0.6 },
  { path: "/app/dashboard", weight: 0.5 },
  { path: "/app/reports/sales", weight: 0.3 },
  { path: "/app/customers/[id]", weight: 0.25 },
  { path: "/app/settings/profile", weight: 0.05 },
];

const PAGE_NAMES: Record<string, string> = {
  "/app/customers": "客户",
  "/app/customers/[id]": "客户详情",
  "/app/contracts/[id]": "合同详情",
  "/app/orders": "订单",
  "/app/dashboard": "工作台",
  "/app/reports/sales": "销售报表",
};

/** 宿主的路由模板 → 页面名;没登记的页面显示路径。 */
export function demoPageLabel(path: string): string | null {
  return PAGE_NAMES[path] ?? null;
}

const CLIENTS: { client: UsageClientRow["client"]; share: number }[] = [
  { client: "browser", share: 0.72 },
  { client: "dingtalk", share: 0.24 },
  { client: "wechat", share: 0.04 },
];

/** 由字符串得到 0–1 的稳定伪随机数。 */
function noise(key: string): number {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10_000) / 10_000;
}

/** ISO 星期(1 = 周一)。 */
function weekdayOf(day: string): number {
  const date = new Date(`${day}T00:00:00Z`);
  return ((date.getUTCDay() + 6) % 7) + 1;
}

function daysOf(q: UsageRangeQuery): string[] {
  const days: string[] = [];
  for (let day = q.from; day <= q.to; day = addDays(day, 1)) days.push(day);
  return days;
}

/** 一个人一天的访问次数与秒数;周末很少。 */
function personDay(person: (typeof PEOPLE)[number], day: string): { views: number; seconds: number } {
  const weekend = weekdayOf(day) >= 6;
  const chance = noise(`${person.accountId}|${day}`);
  if (chance > person.weight * (weekend ? 0.15 : 0.95)) return { views: 0, seconds: 0 };
  const views = Math.round(4 + chance * 30 * person.weight);
  return { views, seconds: Math.round(views * (90 + noise(`${day}|${person.accountId}|s`) * 150)) };
}

interface Visit {
  person: (typeof PEOPLE)[number];
  day: string;
  views: number;
  seconds: number;
}

function visitsOf(q: UsageRangeQuery, accountId?: string): Visit[] {
  const people = accountId ? PEOPLE.filter((person) => person.accountId === accountId) : PEOPLE;
  return daysOf(q).flatMap((day) => people.map((person) => ({ person, day, ...personDay(person, day) }))).filter((visit) => visit.views > 0);
}

function kpis(visits: readonly Visit[], prev: readonly Visit[]) {
  const sum = (list: readonly Visit[], key: "views" | "seconds") => list.reduce((total, visit) => total + visit[key], 0);
  const people = (list: readonly Visit[]) => new Set(list.map((visit) => visit.person.accountId)).size;
  return {
    people: { value: people(visits), prev: people(prev) },
    pageViews: { value: sum(visits, "views"), prev: sum(prev, "views") },
    visibleSeconds: { value: sum(visits, "seconds"), prev: sum(prev, "seconds") },
  };
}

function dailyOf(q: UsageRangeQuery, visits: readonly Visit[]): UsageDay[] {
  return daysOf(q).map((day) => {
    const list = visits.filter((visit) => visit.day === day);
    return {
      day,
      people: new Set(list.map((visit) => visit.person.accountId)).size,
      pageViews: list.reduce((total, visit) => total + visit.views, 0),
      visibleSeconds: list.reduce((total, visit) => total + visit.seconds, 0),
    };
  });
}

/** 上班时段权重(下标 = 小时):9–12、14–18 点最忙,8 / 12 / 13 / 18 点次之,晚上少量,深夜为 0。 */
const HOUR_WEIGHTS: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0, 0.35, 1, 1, 1, 0.35, 0.35, 1, 1, 1, 1, 0.35, 0.12, 0.12, 0.12, 0, 0,
];

function hourWeight(hour: number): number {
  return HOUR_WEIGHTS[hour] ?? 0;
}

function heatmapOf(visits: readonly Visit[]): UsageHeatCell[] {
  const cells: UsageHeatCell[] = [];
  for (let weekday = 1; weekday <= 7; weekday += 1) {
    const list = visits.filter((visit) => weekdayOf(visit.day) === weekday);
    const seconds = list.reduce((total, visit) => total + visit.seconds, 0);
    const views = list.reduce((total, visit) => total + visit.views, 0);
    const people = new Set(list.map((visit) => visit.person.accountId)).size;
    for (let hour = 0; hour < 24; hour += 1) {
      const share = (hourWeight(hour) * (0.7 + noise(`${weekday}|${hour}`) * 0.6)) / 8.5;
      cells.push({
        weekday,
        hour,
        pageViews: Math.round(views * share),
        visibleSeconds: Math.round(seconds * share),
        people: people > 0 && share > 0 ? Math.max(1, Math.round(people * Math.min(1, share * 6))) : 0,
      });
    }
  }
  return cells;
}

function pagesOf(visits: readonly Visit[]): UsagePageRow[] {
  const total = PAGES.reduce((sum, page) => sum + page.weight, 0);
  return PAGES.map((page) => {
    const share = page.weight / total;
    const users = visits.filter((visit) => noise(`${visit.person.accountId}|${page.path}`) < page.weight + 0.2);
    return {
      path: page.path,
      people: new Set(users.map((visit) => visit.person.accountId)).size,
      pageViews: Math.round(visits.reduce((sum, visit) => sum + visit.views, 0) * share),
      visibleSeconds: Math.round(visits.reduce((sum, visit) => sum + visit.seconds, 0) * share),
    };
  })
    .filter((row) => row.pageViews > 0)
    .sort((a, b) => b.visibleSeconds - a.visibleSeconds || b.pageViews - a.pageViews || a.path.localeCompare(b.path));
}

function peopleOf(visits: readonly Visit[], topPath?: string): UsagePersonRow[] {
  return PEOPLE.map((person) => {
    const list = visits.filter((visit) => visit.person.accountId === person.accountId);
    const last = list.at(-1);
    return {
      accountId: person.accountId,
      name: person.name,
      pageViews: list.reduce((total, visit) => total + visit.views, 0),
      activeDays: list.length,
      visibleSeconds: list.reduce((total, visit) => total + visit.seconds, 0),
      lastActiveAt: last ? `${last.day}T${String(9 + Math.floor(noise(last.day) * 9)).padStart(2, "0")}:${String(Math.floor(noise(person.name) * 60)).padStart(2, "0")}:00+08:00` : "",
      topPath: topPath ?? PAGES[Math.floor(noise(person.accountId) * 3)]?.path ?? "/app/customers",
    };
  })
    .filter((row) => row.pageViews > 0)
    .sort((a, b) => b.visibleSeconds - a.visibleSeconds || a.name.localeCompare(b.name));
}

function rangeOf(q: UsageRangeQuery) {
  const days = daysOf(q).length;
  return { from: q.from, to: q.to, days, prevFrom: addDays(q.from, -days), prevTo: addDays(q.from, -1) };
}

function prevOf(q: UsageRangeQuery): UsageRangeQuery {
  const range = rangeOf(q);
  return { from: range.prevFrom, to: range.prevTo };
}

const asOf = (q: UsageRangeQuery) => `${q.to}T10:30:00+08:00`;

function overview(q: UsageRangeQuery): UsageOverview {
  const visits = visitsOf(q);
  const clients = CLIENTS.map(({ client, share }) => ({
    client,
    people: Math.max(1, Math.round(PEOPLE.length * share)),
    pageViews: Math.round(visits.reduce((sum, visit) => sum + visit.views, 0) * share),
    visibleSeconds: Math.round(visits.reduce((sum, visit) => sum + visit.seconds, 0) * share),
  }));
  return {
    asOf: asOf(q),
    range: rangeOf(q),
    kpis: kpis(visits, visitsOf(prevOf(q))),
    daily: dailyOf(q, visits),
    heatmap: heatmapOf(visits),
    clients,
    pages: pagesOf(visits),
    people: peopleOf(visits),
  };
}

function delay<T>(value: T, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => resolve(value), 320);
    signal?.addEventListener("abort", () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

/** 区间内没有访问:上一周期照常有数(涨跌无从比较),本期全 0。 */
function emptyOverview(q: UsageRangeQuery): UsageOverview {
  const base = overview(q);
  const zero = (prev: number) => ({ value: 0, prev });
  return {
    ...base,
    kpis: { people: zero(base.kpis.people.prev), pageViews: zero(base.kpis.pageViews.prev), visibleSeconds: zero(base.kpis.visibleSeconds.prev) },
    daily: base.daily.map((day) => ({ ...day, people: 0, pageViews: 0, visibleSeconds: 0 })),
    heatmap: base.heatmap.map((cell) => ({ ...cell, people: 0, pageViews: 0, visibleSeconds: 0 })),
    clients: [],
    pages: [],
    people: [],
  };
}

export interface UsageAdapterOptions {
  empty?: boolean;
  failLoad?: boolean;
}

/** 演示适配器:总览、个人明细、页面明细都按区间现算。 */
export function createUsageAdapter(options: UsageAdapterOptions = {}): EnterpriseUsageAdapter {
  return {
    overview(q, signal) {
      if (options.failLoad) return delay(null, signal).then(() => Promise.reject(new Error("加载失败，请稍后重试")));
      return delay(options.empty ? emptyOverview(q) : overview(q), signal);
    },
    person(accountId, q, signal) {
      const visits = visitsOf(q, accountId);
      const person = PEOPLE.find((row) => row.accountId === accountId);
      return delay(
        {
          asOf: asOf(q),
          range: rangeOf(q),
          person: { accountId, name: person?.name ?? accountId },
          kpis: kpis(visits, visitsOf(prevOf(q), accountId)),
          daily: dailyOf(q, visits),
          heatmap: heatmapOf(visits),
          pages: pagesOf(visits),
        },
        signal,
      );
    },
    page(path, q, signal) {
      const weight = (PAGES.find((row) => row.path === path)?.weight ?? 0) + 0.2;
      const onPage = (list: readonly Visit[]) => list.filter((visit) => noise(`${visit.person.accountId}|${path}`) < weight);
      const visits = onPage(visitsOf(q));
      return delay({ asOf: asOf(q), range: rangeOf(q), path, kpis: kpis(visits, onPage(visitsOf(prevOf(q)))), daily: dailyOf(q, visits), people: peopleOf(visits, path) }, signal);
    },
  };
}
