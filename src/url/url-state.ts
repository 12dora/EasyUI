/**
 * EasyUI URL state — 页面里"该进地址栏"的那几个值(tab、视图、日期区间、勾选项)。
 *
 * 与 `table/table-query.ts` 同一套约定,但不绑定表格:
 *   - 每个键一个 `UrlParam`(解析 / 序列化 / 缺省值 / 相等),写在 schema 里;
 *   - 缺省值不写进地址栏,链接保持干净;
 *   - 多值用**重复键**(`?s=a&s=b`),逗号永远不是分隔符;
 *   - 只改自己声明的键,`?tab=` 之类别人的参数原样保留、位置不动;
 *   - 非法值(旧书签、手改地址栏)一律回退缺省值,绝不抛错。
 *
 * 本模块是**纯函数**(无 React、无路由),服务端也可以 import;
 * React 绑定见 `use-url-state.ts`。
 */

import { isIsoDay } from "../clock-core";

/**
 * 宿主路由,收敛成钩子需要的三样东西(与 `TableHistory` 结构相同,可互相传递)。
 *
 * `search` 带不带前导 `?` 都行;`replace` 收到完整 href,应当 replace(不是 push)且不滚动。
 * 挂了 `EasyRouterProvider`(含 `useLocation`)的宿主可以不写 adapter:`useUrlState(schema)` 省略时由路由层提供
 * (见 `router/router.tsx`);不给 `useLocation` 时服务端首屏读不到地址栏。
 */
export interface HistoryAdapter {
  pathname: string;
  search: string;
  replace: (href: string) => void;
}

/** 一个地址栏参数。`parse` 拿到该键的全部取值(getAll);非法输入必须返回 `defaultValue`。 */
export interface UrlParam<T> {
  readonly defaultValue: T;
  parse(values: readonly string[]): T;
  /** 空数组 = 不写进地址栏。 */
  serialize(value: T): readonly string[];
  equals(a: T, b: T): boolean;
}

export type UrlStateSchema<T> = { readonly [K in keyof T]: UrlParam<T[K]> };

export interface UrlStateOptions {
  /** 键名前缀(`"c."` → `?c.status=…`),同一页面放两个组件时互不串扰。 */
  prefix?: string;
}

const sameScalar = <V>(a: V, b: V): boolean => a === b;

function firstValue(values: readonly string[]): string | undefined {
  return values[0];
}

function stringParam(defaultValue = ""): UrlParam<string> {
  return {
    defaultValue,
    parse: (values) => firstValue(values)?.trim() || defaultValue,
    serialize: (value) => (value.trim() === "" ? [] : [value.trim()]),
    equals: sameScalar,
  };
}

function enumParam<const V extends string>(allowed: readonly V[], defaultValue: V): UrlParam<V> {
  return {
    defaultValue,
    parse: (values) => allowed.find((item) => item === firstValue(values)) ?? defaultValue,
    // 白名单外的值(类型绕过时)不写,读回就是缺省值
    serialize: (value) => (allowed.includes(value) ? [value] : []),
    equals: sameScalar,
  };
}

function intParam(defaultValue: number, range: { min?: number; max?: number } = {}): UrlParam<number> {
  const inRange = (value: number) =>
    Number.isSafeInteger(value) &&
    (range.min === undefined || value >= range.min) &&
    (range.max === undefined || value <= range.max);
  return {
    defaultValue,
    parse: (values) => {
      const raw = firstValue(values)?.trim() ?? "";
      // 严格整数:`12abc`、`1.5`、`1e3` 都不算,parseInt 的宽松解析会放进脏数据
      const value = /^-?\d+$/.test(raw) ? Number(raw) : Number.NaN;
      return inRange(value) ? value : defaultValue;
    },
    // 越界 / NaN / 非整数不写(读回即缺省值),本地镜像因此不会先显示一个 URL 容不下的值
    serialize: (value) => (inRange(value) ? [String(value)] : []),
    equals: sameScalar,
  };
}

function boolParam(defaultValue = false): UrlParam<boolean> {
  return {
    defaultValue,
    parse: (values) => {
      const raw = firstValue(values);
      if (raw === "1") return true;
      return raw === "0" ? false : defaultValue;
    },
    serialize: (value) => [value ? "1" : "0"],
    equals: sameScalar,
  };
}

function isoDayParam(defaultValue: string | null = null): UrlParam<string | null> {
  return {
    defaultValue,
    parse: (values) => {
      const raw = firstValue(values);
      return raw !== undefined && isIsoDay(raw) ? raw : defaultValue;
    },
    serialize: (value) => (value && isIsoDay(value) ? [value] : []),
    equals: sameScalar,
  };
}

/** 去空、去重;声明了白名单就丢掉白名单外的值,并按白名单顺序排,同一选择永远得到同一条 URL。 */
function normaliseList<V extends string>(values: readonly string[], allowed: readonly V[] | undefined): V[] {
  const unique = [...new Set(values.filter((value) => value !== ""))];
  if (!allowed) return unique as V[];
  return allowed.filter((item) => unique.includes(item));
}

function listParam<const V extends string>(allowed?: readonly V[]): UrlParam<readonly V[]> {
  const empty: readonly V[] = [];
  return {
    defaultValue: empty,
    parse: (values) => normaliseList(values, allowed),
    serialize: (value) => normaliseList(value, allowed),
    equals: (a, b) => a.length === b.length && a.every((item, index) => item === b[index]),
  };
}

/**
 * 参数类型工厂。
 *
 * - `string`:去首尾空白,空串视为缺省;缺省值非空时,"清空"无法落到地址栏(会读回缺省值)。
 * - `enum`:白名单外 → 缺省值。
 * - `int`:严格整数,越界 / NaN → 缺省值。
 * - `bool`:`1` / `0`。
 * - `isoDay`:`YYYY-MM-DD` 且是真实日历日(`2026-02-30` 不会滚到 3 月);缺省值非空时,置 `null`
 *   无法落到地址栏(省略的键读回缺省值),与 `string` 相同。
 * - `list`:重复键;去重;给了白名单则按白名单顺序,不给则为自由字符串(保持出现顺序)。
 */
export const urlParam = {
  string: stringParam,
  enum: enumParam,
  int: intParam,
  bool: boolParam,
  isoDay: isoDayParam,
  list: listParam,
};

type LooseSchema = Readonly<Record<string, UrlParam<unknown>>>;

function loose<T>(schema: UrlStateSchema<T>): LooseSchema {
  return schema as unknown as LooseSchema;
}

function keyOf(name: string, options?: UrlStateOptions): string {
  return `${options?.prefix ?? ""}${name}`;
}

/** 地址栏查询串 → 状态。缺的、非法的键都补缺省值,调用方永远拿到完整状态。 */
export function parseUrlState<T>(search: string, schema: UrlStateSchema<T>, options?: UrlStateOptions): T {
  const params = new URLSearchParams(search);
  const state: Record<string, unknown> = {};
  for (const [name, param] of Object.entries(loose(schema))) {
    state[name] = param.parse(params.getAll(keyOf(name, options)));
  }
  return state as T;
}

/** 状态 → 自己拥有的键的取值;等于缺省值的键不出现。 */
function serializeOwned<T>(
  next: T,
  schema: UrlStateSchema<T>,
  options?: UrlStateOptions,
): Map<string, readonly string[]> {
  const owned = new Map<string, readonly string[]>();
  const values = next as Record<string, unknown>;
  for (const [name, param] of Object.entries(loose(schema))) {
    const value = values[name];
    if (param.equals(value, param.defaultValue)) continue;
    const serialized = param.serialize(value);
    if (serialized.length > 0) owned.set(keyOf(name, options), serialized);
  }
  return owned;
}

/** 去掉前导 `?`;适配器的 `search` 带不带都行。 */
export function normaliseSearch(search: string): string {
  return search.startsWith("?") ? search.slice(1) : search;
}

/** 查询串按 `&` 切成原文片段(丢弃空片段),未改动的参数靠它保持逐字节不变。 */
function splitSegments(search: string): string[] {
  return normaliseSearch(search)
    .split("&")
    .filter((segment) => segment !== "");
}

function segmentKey(segment: string): string {
  const eq = segment.indexOf("=");
  const raw = eq === -1 ? segment : segment.slice(0, eq);
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return raw;
  }
}

const encodeEntry = (key: string, value: string): string => new URLSearchParams([[key, value]]).toString();

/**
 * 当前查询串 + 新状态 → 新查询串(不带 `?`)。
 *
 * 别人的参数**逐字**保留(`?debug` 不会变成 `debug=`,`%20` 不会变成 `+`)且相对顺序不变;
 * 自己的键就地改写(出现在哪就留在哪),新出现的键按 schema 顺序追加。
 * 这样改一个筛选不会让 URL 里其它参数跳位或被重新编码,宿主按原串比较 / 埋点也不会误报变化。
 */
export function mergeUrlState<T>(
  search: string,
  next: T,
  schema: UrlStateSchema<T>,
  options?: UrlStateOptions,
): string {
  const ownedNames = new Set(Object.keys(schema as object).map((name) => keyOf(name, options)));
  const written = serializeOwned(next, schema, options);
  const out: string[] = [];
  const emitted = new Set<string>();
  for (const segment of splitSegments(search)) {
    const key = segmentKey(segment);
    if (!ownedNames.has(key)) {
      out.push(segment);
      continue;
    }
    const values = written.get(key);
    if (!values || emitted.has(key)) continue;
    emitted.add(key);
    for (const item of values) out.push(encodeEntry(key, item));
  }
  for (const [key, values] of written) {
    if (emitted.has(key)) continue;
    for (const item of values) out.push(encodeEntry(key, item));
  }
  return out.join("&");
}

/** `pathname` + 合并后的查询串;查询串为空时就是纯 pathname。 */
export function urlStateHref<T>(
  pathname: string,
  search: string,
  next: T,
  schema: UrlStateSchema<T>,
  options?: UrlStateOptions,
): string {
  const query = mergeUrlState(search, next, schema, options);
  return query ? `${pathname}?${query}` : pathname;
}

/** 合并补丁;值为 `undefined` 的键视为"没改"。 */
export function applyUrlPatch<T>(prev: T, patch: Partial<T>): T {
  const next = { ...prev } as Record<string, unknown>;
  for (const [name, value] of Object.entries(patch as Record<string, unknown>)) {
    if (value !== undefined) next[name] = value;
  }
  return next as T;
}

/** 把指定键(默认全部)恢复成缺省值。 */
export function resetUrlState<T>(prev: T, schema: UrlStateSchema<T>, keys?: readonly (keyof T)[]): T {
  const next = { ...prev } as Record<string, unknown>;
  const defaults = loose(schema);
  const names = keys ? keys.map(String) : Object.keys(defaults);
  for (const name of names) {
    const param = defaults[name];
    if (param) next[name] = param.defaultValue;
  }
  return next as T;
}

/**
 * 把状态过一遍 `parse(serialize(v))`:本地镜像因此永远等于"URL 读回来的样子"
 * (`page: 0` → 1、白名单列表重排、字符串去空白),不会先显示再跳变。
 * 序列化为空(= 不写)的键取缺省值。
 */
export function normalizeUrlState<T>(state: T, schema: UrlStateSchema<T>): T {
  const values = state as Record<string, unknown>;
  const next: Record<string, unknown> = {};
  for (const [name, param] of Object.entries(loose(schema))) {
    const serialized = param.serialize(values[name]);
    next[name] = serialized.length > 0 ? param.parse(serialized) : param.defaultValue;
  }
  return next as T;
}
