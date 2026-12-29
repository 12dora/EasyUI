/**
 * `useAsyncData` 的内存缓存(stale-while-revalidate 的「stale」那一半)。
 *
 * key 由宿主自定(通常是去掉前缀的请求路径加查询串,如 `/orders?page=2`):同一个 key 就是同一份数据,
 * 回到页面时先画上一次的结果再后台复查。只存在模块内存里(随页面加载结束),不落盘。
 * 与钩子分文件,是为了让宿主的身份存储能在换人 / 登出时清掉它,而不必依赖 React。
 */

import { abortFlight, currentFlight, detachFlights, settledQuietly, shareLoad, startPrefetch, whenAborted } from "./in-flight";

/** 条目上限:超出按最久未使用淘汰,长时间停留的标签页不会无限长大。 */
export const ASYNC_DATA_MAX_ENTRIES = 100;

const entries = new Map<string, unknown>();

/**
 * 按键的代号(per-key generation):一个键的代号 = 最近一次「清空」或「命中该键的前缀失效」发生的时刻(单调递增的事件计数)。
 * 在途请求起飞时记下自己键的代号,落地时代号没变才写回缓存 —— 只有这个键自己被清空 / 失效过,才算「写之前发出的旧响应」。
 * 别的键的失效不影响它,缓存与屏幕上画的那份因此始终一致(`replaceAsyncData` 更新函数的 `prev` 就是屏幕上的值)。
 */
let clock = 0;
/** 最近一次清空(以及被挤出失效表的旧失效)的时刻:对所有键生效。 */
let clearedAt = 0;
/** 前缀 → 最近一次失效时刻;Map 的插入顺序即时间顺序。 */
const invalidations = new Map<string, number>();
/**
 * 失效表上限:超出时最老的一条并入 `clearedAt`。并入后 `clearedAt` 对所有键生效,
 * 比实际失效更保守:更早起飞的在途请求(包括与被挤出前缀无关的键)一律不再写回缓存 —— 宁可少写一次,也不让旧响应复活。
 */
const MAX_INVALIDATIONS = 200;

function stamp(): number {
  clock += 1;
  return clock;
}

function recordInvalidation(prefix: string): void {
  invalidations.delete(prefix);
  invalidations.set(prefix, stamp());
  if (invalidations.size <= MAX_INVALIDATIONS) return;
  const [oldest, at] = invalidations.entries().next().value as [string, number];
  invalidations.delete(oldest);
  clearedAt = Math.max(clearedAt, at);
}

/** 挂着的 `useAsyncData` 要知道的缓存事件:整份清空(换人 / 登出)、按前缀失效(写操作之后),或整键写穿。 */
export type AsyncDataEvent =
  | { readonly kind: "clear"; readonly refetch: boolean }
  | { readonly kind: "invalidate"; readonly prefix: string }
  /** `refetch` 为 false 时写方要求所有订阅者都不因这次写穿重读(见 `replaceAsyncData`)。 */
  | { readonly kind: "replace"; readonly key: string; readonly refetch: boolean };

const listeners = new Set<(event: AsyncDataEvent) => void>();

/** 订阅缓存事件;返回退订函数。 */
export function subscribeAsyncData(listener: (event: AsyncDataEvent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(event: AsyncDataEvent): void {
  for (const listener of [...listeners]) listener(event);
}

/** 服务端模块级缓存会被所有请求共享(串人),所以服务端上所有写操作与事件都是空操作。 */
function onServer(): boolean {
  return typeof window === "undefined";
}

const PLAIN_PROTOTYPES: readonly unknown[] = [null, Object.prototype, Array.prototype, Map.prototype, Set.prototype, Date.prototype];

function childValues(value: object): unknown[] {
  if (value instanceof Date) return [];
  if (value instanceof Map) return [...value.keys(), ...value.values()];
  if (value instanceof Set) return [...value.values()];
  return Object.values(value);
}

/**
 * 值是否全由普通数据构成。`structuredClone` 会悄悄剥掉类实例的原型(dayjs、Decimal、模型类),
 * 之后只在缓存命中的渲染里崩 —— 含此类值时整条按引用存取,不拷贝。
 */
function isPlainData(value: unknown, seen = new WeakSet<object>()): boolean {
  if (typeof value === "function" || typeof value === "symbol") return false;
  if (typeof value !== "object" || value === null) return true;
  if (seen.has(value)) return true;
  seen.add(value);
  if (!PLAIN_PROTOTYPES.includes(Object.getPrototypeOf(value))) return false;
  return childValues(value).every((child) => isPlainData(child, seen));
}

/** 存一份深拷贝:调用方就地改自己手里的数据(排序、表单回填)不会污染缓存;非普通数据按引用。 */
function snapshot(value: unknown): unknown {
  if (value === undefined || value === null || typeof structuredClone !== "function") return value;
  if (!isPlainData(value)) return value;
  try {
    return structuredClone(value);
  } catch {
    // 含函数等不可克隆的值:退回原引用,至少不让钩子崩掉。
    return value;
  }
}

/** 这个键当前的代号;请求起飞时取一次,落地时交给 `writeAsyncData` 比对。 */
export function asyncDataGeneration(key: string): number {
  let generation = clearedAt;
  for (const [prefix, at] of invalidations) if (at > generation && key.startsWith(prefix)) generation = at;
  return generation;
}

export function hasAsyncData(key: string): boolean {
  return entries.has(key);
}

/**
 * 读已提交的缓存:命中刷新「最近使用」,普通数据返回深拷贝(就地改碰不到缓存本体);含类实例(dayjs、Decimal、模型类)
 * 的值返回原引用,就地改会改到缓存。未命中返回 `undefined`。
 * 只看已落地的条目,不等待、不并入在途的预取或钩子加载。
 */
export function readAsyncData<T>(key: string): T | undefined {
  if (!entries.has(key)) return undefined;
  const stored = entries.get(key);
  entries.delete(key);
  entries.set(key, stored);
  return snapshot(stored) as T | undefined;
}

/**
 * 写入一份结果。`startedAt` 是请求发出时这个键的代号(`asyncDataGeneration(key)`):期间这个键发生过清空或失效
 * (登出、换人、写操作后主动失效),这份结果可能属于上一个人或写之前,不再进缓存;别的键的失效不影响它。
 */
export function writeAsyncData(key: string, value: unknown, startedAt: number): void {
  if (onServer() || startedAt !== asyncDataGeneration(key)) return;
  entries.delete(key);
  entries.set(key, snapshot(value));
  if (entries.size <= ASYNC_DATA_MAX_ENTRIES) return;
  const oldest = entries.keys().next().value;
  if (oldest !== undefined) entries.delete(oldest);
}

export function dropAsyncData(key: string): void {
  entries.delete(key);
}

/**
 * 登出 / 换人时整份清掉:下一个人绝不能先看到上一个人的列表。
 *
 * 挂着的 `useAsyncData` 同步丢掉手里的数据、作废在途响应;`refetch` 为真(默认,换人)时立即
 * 按新身份重取。登出 / 被踢时传 `{ refetch: false }`:页面马上就要离开,此刻重取只会带着空凭据
 * 撞 401,再触发一次多余的复查。
 */
export function clearAsyncDataCache({ refetch = true }: { refetch?: boolean } = {}): void {
  if (onServer()) return;
  clearedAt = stamp();
  invalidations.clear();
  entries.clear();
  detachFlights("");
  emit({ kind: "clear", refetch });
}

/**
 * 按键或前缀失效(例如写操作之后 `invalidateAsyncData("/orders")`)。
 * 键命中的 `useAsyncData` 立即复查(`refreshing`,旧数据留在画面上),命中键在写之前发出的在途响应不再落地;
 * 前缀不命中的键(含它们的在途请求)不受影响。
 */
export function invalidateAsyncData(keyOrPrefix: string): void {
  if (onServer()) return;
  recordInvalidation(keyOrPrefix);
  for (const key of [...entries.keys()]) if (key.startsWith(keyOrPrefix)) entries.delete(key);
  detachFlights(keyOrPrefix);
  emit({ kind: "invalidate", prefix: keyOrPrefix });
}

/**
 * 写接口回传了整份新数据时直接写回缓存(write-through,乐观更新)。
 *
 * 不改任何键的代号:别的键的在途请求照常落地。这个键的在途读取(钩子加载与预取)一律中止 —— 否则写之前发出的旧响应落地
 * 会把缓存和画面盖回写之前的样子。挂着同一个键的 `useAsyncData` 收到事件改画这份新数据;其中被打断了在途读取的,
 * 立即用新信号重读一次(有数据时 `refreshing`):被中止的那次可能正是写之后的重读,只画写穿回包会丢掉别处的改动。
 * 没有读取在途的钩子只改画,不发请求。所有被打断的钩子的重读并成一份请求。
 *
 * `options.refetch` 传 false:写方确信回包就是完整的最新数据,所有订阅者都不重读(钩子侧也可用 `refetchOnReplace: false` 只关自己)。
 *
 * `data` 也可以是更新函数 `(prev) => next`:`prev` 为已提交条目(普通数据为深拷贝;含类实例时为原引用,就地改会改到缓存;
 * 未命中为 `undefined`,不等在途读取),
 * 适合把写接口的局部回包合并进现有数据。无论返回值是否同一引用,都照常发 `replace` 事件。
 * 函数型 `data` 一律按更新函数调用;要存的值本身是函数时包一层:`replaceAsyncData(key, () => fn)`。
 */
export function replaceAsyncData<T>(key: string, data: T | ((prev: T | undefined) => T), options: { refetch?: boolean } = {}): void {
  if (onServer()) return;
  // 更新函数拿到已提交条目的快照(普通数据深拷贝,类实例原引用;未命中为 undefined)。
  const next = typeof data === "function" ? (data as (prev: T | undefined) => T)(entries.has(key) ? (snapshot(entries.get(key)) as T) : undefined) : data;
  abortFlight(key);
  writeAsyncData(key, next, asyncDataGeneration(key));
  emit({ kind: "replace", key, refetch: options.refetch !== false });
}

/**
 * 同一个键当前代号内在途的预取(没有则 `null`)。返回的 Promise 永远 resolve,之后读缓存即可。
 */
export function pendingPrefetch(key: string): Promise<void> | null {
  const flight = currentFlight(key, asyncDataGeneration(key));
  return flight?.kind === "prefetch" ? flight.done : null;
}

/**
 * `useAsyncData` 带键加载的入口(不进公开出口):
 * 同键有预取在飞(刚悬停预热就点进来)时等它结算后读缓存,预取失败 / 被丢弃(缓存里没有)再加载;
 * 加载并入同键同代号的在途加载(多个钩子一份请求),没有则起飞一份。钩子中止只退订,不中止别人还在等的请求。
 * 并入者拿到结果的独立拷贝(普通数据深拷贝,含类实例时按引用,与缓存读取一致)。
 */
export async function loadSharedAsyncData<T>(key: string, load: (signal: AbortSignal) => Promise<T>, signal: AbortSignal): Promise<T> {
  const flight = currentFlight(key, asyncDataGeneration(key));
  if (flight?.kind === "prefetch") {
    await flight.done;
    if (signal.aborted) throw signal.reason;
    if (entries.has(key)) return readAsyncData<T>(key) as T;
  }
  return shareLoad(key, asyncDataGeneration(key), load, signal, (value) => snapshot(value) as T);
}

export interface PrefetchAsyncDataOptions {
  /** 调用方自己的中止信号(如 `AbortSignal.timeout(5000)`):与库内部的信号合并后传给 `load`。 */
  signal?: AbortSignal;
}

async function runPrefetch<T>(key: string, load: (signal: AbortSignal) => Promise<T>, signal: AbortSignal, startedAt: number): Promise<void> {
  try {
    const value = await Promise.race([load(signal), whenAborted(signal)]);
    // 已中止,或飞行期间别人(页面自己的加载、写穿)已经写进了这个键:以对方为准,不覆盖。
    if (signal.aborted || entries.has(key)) return;
    writeAsyncData(key, value, startedAt);
  } catch {
    // 预取只是提速:失败、超时、被中止都静默,页面挂载后照常自己加载并报错。
  }
}

/**
 * 预取一份数据进缓存(悬停 / 聚焦链接、空闲时预热下一页):下次挂载同一个 key 的 `useAsyncData`
 * 先画这份数据(无首屏骨架)再后台复查。
 *
 * - 只在浏览器生效,服务端空操作;键已在缓存里时直接返回,不调用 `load`。
 * - 同一个键已有预取在飞时复用那一份(返回同一个 Promise,后到者的 `load` / `signal` 不生效);
 *   此时挂载的同 key `useAsyncData` 也并入它,不另发请求(预取失败 / 被丢弃则钩子自己加载)。
 * - 同一个键已有钩子加载在飞时并入它:不调用 `load`、不打断也不改画那些钩子,随它结算 resolve(失败静默)。
 * - 调用方信号、清空 / 失效、同键写穿中止预取时立即让出这个键,返回的 Promise 随即 resolve(哪怕 `load` 不理会信号)。
 * - 飞行期间发生过清空或失效(登出、换人、写操作后失效):库给 `load` 的信号被中止,结果也不写回。
 * - 落地时键已被别人写入则保留对方的数据;只填空位,从不覆盖。
 * - 不发任何缓存事件:已挂着的钩子不会被改画(要改画请用 `replaceAsyncData`)。
 * - 失败一律吞掉,返回的 Promise 永远 resolve。
 */
export function prefetchAsyncData<T>(key: string, load: (signal: AbortSignal) => Promise<T>, options: PrefetchAsyncDataOptions = {}): Promise<void> {
  const { signal } = options;
  if (onServer() || entries.has(key) || signal?.aborted) return Promise.resolve();
  const running = currentFlight(key, asyncDataGeneration(key));
  if (running) return running.kind === "prefetch" ? running.done : settledQuietly(running);
  const startedAt = asyncDataGeneration(key);
  return startPrefetch(key, startedAt, (flightSignal) => runPrefetch(key, load, flightSignal, startedAt), signal);
}
