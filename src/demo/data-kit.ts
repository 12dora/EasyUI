/** 演示数据的通用工具:分页、排序、关键字(含拼音)、确定性随机、相对「今天」的日期。纯函数,无 React。 */
import { addDays, APP_TIME_ZONE } from "../clock-core";
import { parseDataTime, safeTimeZone } from "../primitives/data-as-of-format";
import { matchesChineseQuery, type ChineseQuerySubject } from "../search/chinese-query";
import { parseSort } from "../table/table-query";
import { mulberry32 } from "../watermark/codec/prng";

/**
 * 演示夹具标记:演示服务(`createDemoServer` 的 `toResponse`)把它写进每个响应的 `x-easyui-demo` 头,
 * 所以任何包含演示服务的 chunk 里都有这个字符串;`easyui-check-demo-bundle` 在正式构建产物里搜它——
 * 搜得到,说明演示代码没被摇掉、随包下发了。宿主无需手工埋标记;只有不走 `createDemoServer` 的演示数据才需要
 * 自己把它放进一条夹具字符串。不要用在普通界面文案里。值改动要同步 scripts/check-demo-bundle.mjs 的默认标记。
 */
export const DEMO_FIXTURE_MARKER = "eui-demo-fixture-v1";

export interface DemoPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface PaginateOptions {
  /** 页码参数名,默认 `page`。 */
  pageKey?: string;
  /** 每页条数参数名,默认 `pageSize`。 */
  sizeKey?: string;
  /** 缺省每页条数,默认 20。 */
  defaultSize?: number;
  /** 每页上限,默认 100(防止演示接口一次吐出全部数据)。 */
  maxSize?: number;
  /** 排序参数名,默认 `sort`(`key:asc|desc`);false = 不排序,按原顺序分页。 */
  sortKey?: string | false;
}

function positiveInt(raw: string | null, fallback: number): number {
  const value = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function isNil(value: unknown): boolean {
  return value === null || value === undefined;
}

function compareValues(left: unknown, right: unknown): number {
  if (left === right) return 0;
  if (isNil(left)) return isNil(right) ? 0 : 1;
  if (isNil(right)) return -1;
  return (left as string | number) > (right as string | number) ? 1 : -1;
}

/** `key:asc|desc` 排序(空值恒排最后);缺省方向 = 降序,与 EasyUI `parseSort` 同口径;返回新数组,不改原数组。 */
export function sortRows<T>(rows: readonly T[], sort: string | null | undefined): T[] {
  const parsed = parseSort(sort);
  if (!parsed) return [...rows];
  const { key, order } = parsed;
  const sign = order === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const left = (a as Record<string, unknown>)[key];
    const right = (b as Record<string, unknown>)[key];
    // 空值不随升降序翻转,始终在末尾
    if (left === null || left === undefined || right === null || right === undefined) return compareValues(left, right);
    return compareValues(left, right) * sign;
  });
}

/** 先按 `?sort=` 排序再按 `?page=&pageSize=` 分页(与 EasyUI `tableListParams` 同口径)。 */
export function paginate<T>(rows: readonly T[], query: URLSearchParams, options: PaginateOptions = {}): DemoPage<T> {
  const { pageKey = "page", sizeKey = "pageSize", defaultSize = 20, maxSize = 100, sortKey = "sort" } = options;
  const sorted = sortKey === false ? [...rows] : sortRows(rows, query.get(sortKey));
  const page = positiveInt(query.get(pageKey), 1);
  const pageSize = Math.min(maxSize, positiveInt(query.get(sizeKey), defaultSize));
  return { items: sorted.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: sorted.length };
}

/** 逗号分隔的多选筛选值;空 → null(不过滤)。 */
export function multi(query: URLSearchParams, key: string): string[] | null {
  const raw = query.get(key);
  const values = raw ? raw.split(",").filter(Boolean) : [];
  return values.length > 0 ? values : null;
}

function fold(text: string | null | undefined): string {
  return (text ?? "").normalize("NFKC").trim().toLowerCase();
}

/**
 * 关键字匹配:任一字段包含关键字(忽略大小写 / 全角),或 `subject` 按中文检索规则命中
 * (名称 / 别名 / 编码 / 全拼 / 首字母)。关键字为空 → 全部命中。
 */
export function matchesKeyword(
  keyword: string | null | undefined,
  fields: readonly (string | null | undefined)[],
  subject?: ChineseQuerySubject,
): boolean {
  const needle = fold(keyword);
  if (!needle) return true;
  if (fields.some((field) => fold(field).includes(needle))) return true;
  return subject !== undefined && matchesChineseQuery(needle, subject);
}

/** 确定性伪随机,同一种子每次结果相同;返回 [0, 1)。实现归 `watermark/codec/prng.ts` 的 `mulberry32`(唯一属主)。 */
export function seeded(seed: number): () => number {
  return mulberry32(seed);
}

/** 从列表里按随机数取一项;空列表抛 RangeError。 */
export function pick<T>(rng: () => number, list: readonly T[]): T {
  if (list.length === 0) throw new RangeError("pick: empty list");
  const index = Math.min(list.length - 1, Math.floor(rng() * list.length));
  return list[index] as T;
}

/** 相对 today 的日历日(YYYY-MM-DD),纯日历运算,与运行环境时区无关。 */
export function daysAgo(today: string, days: number): string {
  return addDays(today, -days);
}

function formatOffset(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** 相对 today 的时刻:`YYYY-MM-DDTHH:mm:00±hh:mm`,偏移取自 timeZone(默认 Asia/Shanghai)在该时刻的实际偏移。 */
export function atDaysAgo(today: string, days: number, hhmm: string, timeZone: string = APP_TIME_ZONE): string {
  const wall = `${daysAgo(today, days)}T${hhmm}:00`;
  const instant = parseDataTime(wall, safeTimeZone(timeZone));
  if (!instant) throw new RangeError(`Invalid time: ${hhmm}`);
  const asUtc = Date.parse(`${wall}Z`);
  return `${wall}${formatOffset(Math.round((asUtc - instant.getTime()) / 60000))}`;
}

/** 顺序 id 生成器:`sequence("cus-", 1)` → `cus-1`、`cus-2` …(前缀里自带分隔符)。 */
export function sequence(prefix: string, start = 1): () => string {
  let next = start;
  return () => `${prefix}${next++}`;
}
