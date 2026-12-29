"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type Dispatch, type MutableRefObject, type SetStateAction } from "react";

import {
  asyncDataGeneration,
  dropAsyncData,
  hasAsyncData,
  loadSharedAsyncData,
  readAsyncData,
  subscribeAsyncData,
  writeAsyncData,
  type AsyncDataEvent,
} from "./async-data-cache";
import { resolveRefreshPolicy, useRefreshTriggers, type RefreshOptions } from "./use-async-data-refresh";

export {
  clearAsyncDataCache,
  invalidateAsyncData,
  prefetchAsyncData,
  readAsyncData,
  replaceAsyncData,
  type PrefetchAsyncDataOptions,
} from "./async-data-cache";

export interface AsyncData<T, E = unknown> {
  /** 画面上的数据。`enabled` 由 true 翻成 false 后停在最后一帧(供弹窗 / 抽屉退场动画),不再更新。 */
  data: T | null;
  /** 首次加载,或显式重载且手里没有数据可画。`enabled` 为 false 时恒为 false。 */
  loading: boolean;
  /** 画面上有数据(缓存命中 / 同一资源重取 / 重载),新结果还在路上;此时 `loading` 为 false。`enabled` 为 false 时恒为 false。 */
  refreshing: boolean;
  /**
   * 画面上的 `data` 属于上一个键(`keepPrevious` 下换了资源),新键的结果还没到。
   * 调用方必须据此禁用输入 / 不把旧行绑到新 id 上。
   */
  stale: boolean;
  error: boolean;
  /** 最近一次失败的原因(通常带 `status`),供错误态按状态码分流;无错误时为 null。停用后与 `data` 一样停在最后一帧。 */
  failure: E | null;
  /** 重新拉取(错误态的「重试」按钮直接绑它)。有数据时保留数据并进入 `refreshing`。 */
  reload: () => void;
}

export interface AsyncDataOptions<T = never, E = unknown> extends RefreshOptions {
  /**
   * 缓存 + 身份键(如 `/orders?page=2`、`/orders/${id}`)。给了就启用内存 stale-while-revalidate:
   * 有缓存先画缓存再后台复查,只改查询串(筛选 / 翻页)时保留上一份数据而不是闪回加载态,
   * 且由键驱动重取(`load` 引用变化不再触发)。null / 不给 = 不缓存,身份即 `load` 引用;空串 `""` 与其他字符串一样是普通的键。
   * 编辑器初始化草稿这类「拿旧数据会写错」的读取不要给。
   */
  key?: string | null;
  /**
   * 换了资源路径(键的 `?` / `#` 之前部分变了)且新键没有缓存时,继续画上一份数据
   * (`loading: false, refreshing: true, stale: true`)直到新结果落地。只在给了 `key` 时生效;默认 false。
   */
  keepPrevious?: boolean;
  /** 这次失败是否说明「这份数据你已经不该看到」:是则清掉画面与缓存。默认 `status` 为 401 / 403 / 404。 */
  isRevoked?: (failure: E) => boolean;
  /**
   * 首屏数据(如服务端渲染 / 路由预取已经拿到的):水合与首帧直接就绪(`loading: false`),不闪加载态。
   * 默认仍在挂载后静默复查一次(画面不动、不亮 `refreshing`,失败时保留这份数据);
   * 给了 `initialDataAt` 且距今不足 `staleAfterMs` 则连这次复查也省掉。只作用于首个键,
   * 客户端导航时缓存里已有该键则以缓存为准。`enabled` 为 false 时不画。
   */
  initialData?: T;
  /** `initialData` 的取得时刻(毫秒时间戳),用来判断它还新不新鲜;不给则视为已过期。 */
  initialDataAt?: number;
  /**
   * 后台轮询间隔(毫秒)。每次轮询静默进行:保留当前数据、不亮 `loading` / `refreshing`,失败时保留数据只亮 `error`;
   * 上一次请求还在途就跳过这一拍,请求之间不会重叠。需要 `enabled` 为 true。
   */
  pollMs?: number;
  /** 页面在后台(`document.hidden`)时暂停轮询,回到前台若已过期就立刻补取并重新计时。默认 true。 */
  pauseWhenHidden?: boolean;
  /**
   * 同键 `replaceAsyncData` 打断了本钩子的在途读取时,是否立即用新信号重读一次(被中止的那次可能正是写之后的重读)。
   * 默认 true;没有读取在途时只改画写穿的数据,从不重读。写方传 `{ refetch: false }` 时一律不重读。
   */
  refetchOnReplace?: boolean;
  /** 窗口重新聚焦 / 标签页回到前台时,数据已过期就静默重取。默认 false。 */
  refetchOnFocus?: boolean;
  /** 距上次成功多久算过期(毫秒)。默认等于 `pollMs`;不轮询时为 0(聚焦即重取)。 */
  staleAfterMs?: number;
}

/** 内部状态:`staleFrom` 是画面上数据所属的旧键(非 null 即 `stale`),不对外暴露。 */
interface Slot<T> {
  data: T | null;
  loading: boolean;
  refreshing: boolean;
  error: boolean;
  failure: unknown;
  staleFrom: string | null;
}

type SetSlot<T> = Dispatch<SetStateAction<Slot<T>>>;

const REVOKING_STATUSES: ReadonlySet<number> = new Set([401, 403, 404]);

function isRevokedByStatus(failure: unknown): boolean {
  const status = typeof failure === "object" && failure !== null ? (failure as { status?: unknown }).status : undefined;
  return typeof status === "number" && REVOKING_STATUSES.has(status);
}

function loadingSlot<T>(loading: boolean): Slot<T> {
  return { data: null, loading, refreshing: false, error: false, failure: null, staleFrom: null };
}

/** 首屏数据就绪的状态(无请求在途)。 */
function readySlot<T>(data: T): Slot<T> {
  return { data, loading: false, refreshing: false, error: false, failure: null, staleFrom: null };
}

/** 首帧状态:缓存(非水合)优先于 `initialData`;水合帧两者都不碰缓存,与服务端标记一致。 */
function initialSlot<T>(enabled: boolean, hydrated: boolean, key: string | null, seed: T | undefined): Slot<T> {
  if (!enabled) return loadingSlot(false);
  const cached = hydrated ? cachedSlot<T>(key) : null;
  if (cached) return cached;
  return seed === undefined || seed === null ? loadingSlot(true) : readySlot(seed);
}

/**
 * 停用(门禁由开到关)的最后一帧:留着手里的数据 / 错误供退场动画,不再加载、不再复查。
 * 在途读取由加载 effect 的清理中止,结果不会落地;重新打开时由 `nextSlot` 决定画什么,这一帧绝不当新数据用。
 */
function frozenSlot<T>(previous: Slot<T>): Slot<T> {
  return { ...previous, loading: false, refreshing: false };
}

/** 画面上是已落地的数据(不在加载 / 复查 / 出错):首屏数据的静默复查据此判断。 */
function isSettled<T>(slot: Slot<T>): boolean {
  return slot.data !== null && !slot.loading && !slot.refreshing && !slot.error;
}

/** 缓存命中的状态;`readAsyncData` 给的是深拷贝,画面上那份与缓存互不影响。 */
function cachedSlot<T>(key: string | null, refreshing = true): Slot<T> | null {
  if (key === null || !hasAsyncData(key)) return null;
  return { data: readAsyncData<T>(key) ?? null, loading: false, refreshing, error: false, failure: null, staleFrom: null };
}

function pathOf(key: string): string {
  return key.split(/[?#]/, 1)[0];
}

/**
 * 换键:新键有缓存就画缓存;没有缓存时,只有路径相同(只改了查询串)才留着上一份数据标成复查中 ——
 * 换了资源默认回加载态,绝不把 A 的数据当成 B 的;显式 `keepPrevious` 才留着 A 并标 `stale`。
 * `stale` 只看资源路径:数据的出处路径与新键路径不同才算,同路径换查询串(翻页)不算。
 */
function rekeyedSlot<T>(previousKey: string | null, key: string | null, previous: Slot<T>, keepPrevious: boolean): Slot<T> {
  const cached = cachedSlot<T>(key);
  if (cached) return cached;
  if (previousKey === null || key === null || previous.data === null) return loadingSlot(true);
  if (pathOf(previousKey) !== pathOf(key) && !keepPrevious) return loadingSlot(true);
  const origin = previous.staleFrom ?? previousKey;
  return { ...previous, loading: false, refreshing: true, error: false, failure: null, staleFrom: pathOf(origin) !== pathOf(key) ? origin : null };
}

interface Seen {
  enabled: boolean;
  key: string | null;
  /** 是否已脱离水合:水合那一帧必须与服务端一致(不读模块缓存),水合完成后再补缓存。 */
  hydrated: boolean;
}

/** 水合完成:还停在首次加载态(没数据)的补上缓存,其余原样。 */
function hydratedSlot<T>(key: string | null, previous: Slot<T>): Slot<T> {
  if (previous.data !== null || !previous.loading) return previous;
  return cachedSlot<T>(key) ?? previous;
}

/**
 * 渲染期同步的下一份状态:
 * 门禁由开到关停在最后一帧(留着数据、不加载),弹窗 / 抽屉退场动画期间内容不塌成空态;
 * 关着时换键 / 水合完成都不动这一帧(不发请求、不读缓存);
 * 仅水合完成(门禁与键没变)时,还在首次加载态的补上缓存;
 * 门禁由关到开是「重新打开」(有缓存画缓存,否则回加载态、丢掉停用前那一帧);一直开着只是换键。
 */
function nextSlot<T>(seen: Seen, next: Seen, previous: Slot<T>, keepPrevious: boolean): Slot<T> {
  if (!next.enabled) return seen.enabled ? frozenSlot(previous) : previous;
  if (seen.enabled && seen.key === next.key) {
    return hydratedSlot(next.key, previous);
  }
  if (!seen.enabled) return cachedSlot<T>(next.key) ?? loadingSlot(true);
  return rekeyedSlot(seen.key, next.key, previous, keepPrevious);
}

/** 画面上的数据来自另一个资源路径(`keepPrevious` 换资源后留下的)。 */
function staleAcrossPath<T>(key: string | null, slot: Slot<T>): boolean {
  return slot.staleFrom !== null && (key === null || pathOf(slot.staleFrom) !== pathOf(key));
}

/**
 * 失败:带键(或是后台静默复查)且手里有数据、又没被撤销时保留数据只亮错误;否则清掉数据。
 * 手里的数据属于另一个资源时也清掉:错误不能挂在别人的数据上。
 */
function failedSlot<T>(key: string | null, previous: Slot<T>, failure: unknown, revoked: boolean, background: boolean): Slot<T> {
  if ((key !== null || background) && previous.data !== null && !revoked && !staleAcrossPath(key, previous)) {
    return { ...previous, loading: false, refreshing: false, error: true, failure, staleFrom: null };
  }
  return { data: null, loading: false, refreshing: false, error: true, failure, staleFrom: null };
}

/**
 * 失效事件要不要让失败态的钩子重取:
 * 没有数据可画的失败态不重取(调用方常在读取失败时顺手失效本资源,否则成了「失败 → 失效 → 重取 → 失败」死循环);
 * 「保留旧数据 + 亮错误」的失败态必须重取(写操作之后画着写之前的行是错的),但每次失败后只重取一次:
 * 失效触发的重取又失败了,后续失效不再重取,直到成功或 `reload()`。
 */
function retriesAfterFailure<T>(current: Slot<T>, invalidateRetried: boolean): boolean {
  return !current.error || (current.data !== null && !invalidateRetried);
}

/** 这条缓存事件与本钩子有关吗:清空一律有关;写穿看整键;失效看前缀。 */
function concerns<T>(event: AsyncDataEvent, key: string | null, current: Slot<T>, invalidateRetried: boolean): boolean {
  if (event.kind === "clear") return true;
  if (event.kind === "replace") return key === event.key;
  return key !== null && key.startsWith(event.prefix) && retriesAfterFailure(current, invalidateRetried);
}

function reloadingSlot<T>(previous: Slot<T>): Slot<T> {
  const hasData = previous.data !== null;
  return { ...previous, loading: !hasData, refreshing: hasData, error: false, failure: null };
}

/** 写穿改画写入的数据;要重读时有数据亮 `refreshing`、没数据回加载态。清空且不重取(登出)时落在空闲态,不会永远转圈。 */
function eventSlot<T>(event: AsyncDataEvent, previous: Slot<T>, rereads: boolean): Slot<T> {
  if (event.kind === "replace") {
    const painted = cachedSlot<T>(event.key, false) ?? previous;
    return rereads ? reloadingSlot(painted) : painted;
  }
  if (event.kind === "clear") return loadingSlot(event.refetch);
  if (previous.data === null) return loadingSlot(true);
  return { ...previous, loading: false, refreshing: true, error: false, failure: null };
}

/** 事件之后要不要重读:失效与「清空并重取」总是重读;写穿只在打断了在途读取、且写方与钩子都没关掉时重读。 */
function rereadsAfter(event: AsyncDataEvent, busy: boolean, refetchOnReplace: boolean): boolean {
  if (event.kind === "replace") return busy && event.refetch && refetchOnReplace;
  return event.kind === "invalidate" || event.refetch;
}

/** 在途读取(未落地且未被中止)才算占着位置,被缓存事件中止的不算。 */
function isBusy(inFlight: MutableRefObject<AbortController | null>): boolean {
  return inFlight.current !== null && !inFlight.current.signal.aborted;
}

interface CacheEventWiring<T> {
  enabled: boolean;
  key: string | null;
  state: Slot<T>;
  setState: SetSlot<T>;
  refetch: () => void;
  refetchOnReplace: boolean;
  /** 本钩子当前在途读取的控制器(落地 / 卸载后清空)。 */
  inFlight: MutableRefObject<AbortController | null>;
  /** 失败后已由失效事件重取过一次(成功或 `reload()` 时复位)。 */
  invalidateRetried: MutableRefObject<boolean>;
}

/**
 * 缓存被清空 / 失效 / 写穿时挂着的钩子也要跟上:中止在途读取(其结果不再落地),改状态,需要时重取。
 * 写穿打断了在途读取时立即重读(新信号,不会并入被中止的那次)。
 * 停用时只听清空(登出 / 换人):丢掉停在画面上的最后一帧、不重取;失效 / 写穿一概不理。
 */
function useCacheEvents<T>({ enabled, key, state, setState, refetch, refetchOnReplace, inFlight, invalidateRetried }: CacheEventWiring<T>): void {
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  });
  useEffect(() => {
    if (!enabled) {
      return subscribeAsyncData((event) => {
        if (event.kind === "clear") setState(loadingSlot(false));
      });
    }
    return subscribeAsyncData((event) => {
      if (!concerns(event, key, latest.current, invalidateRetried.current)) return;
      if (event.kind === "invalidate" && latest.current.error) invalidateRetried.current = true;
      const rereads = rereadsAfter(event, isBusy(inFlight), refetchOnReplace);
      inFlight.current?.abort();
      setState((previous) => eventSlot(event, previous, rereads));
      if (rereads) refetch();
    });
  }, [enabled, inFlight, invalidateRetried, key, refetch, refetchOnReplace, setState]);
}

interface LoadRun<T> {
  load: (signal: AbortSignal) => Promise<T>;
  key: string | null;
  controller: AbortController;
  isRevoked: (failure: unknown) => boolean;
  setState: SetSlot<T>;
  invalidateRetried: MutableRefObject<boolean>;
  /** 后台静默复查(轮询 / 回前台 / 首屏数据):失败时保留手里的数据,即使没给 `key`。 */
  background: boolean;
  inFlight: MutableRefObject<AbortController | null>;
  /** 最近一次成功落地的时刻,供「是否过期」判断。 */
  fetchedAt: MutableRefObject<number>;
}

/** 带键时并入同键的在途预取 / 加载(多个钩子一份请求);不带键时身份即 `load`,不共享。 */
async function loadOrJoin<T>(load: (signal: AbortSignal) => Promise<T>, key: string | null, signal: AbortSignal): Promise<T> {
  return key === null ? load(signal) : loadSharedAsyncData(key, load, signal);
}

/** 发出一次读取并按「只认最后一次」落地:控制器一被中止(换键 / 卸载 / 缓存事件),结果即丢弃。 */
function runLoad<T>({ load, key, controller, isRevoked, setState, invalidateRetried, background, inFlight, fetchedAt }: LoadRun<T>): void {
  const startedAt = key === null ? 0 : asyncDataGeneration(key);
  const { signal } = controller;
  // 经 async 函数发起:同步抛错也进失败分支。
  void loadOrJoin(load, key, signal).then(
    (data) => {
      if (signal.aborted) return;
      if (inFlight.current === controller) inFlight.current = null;
      fetchedAt.current = Date.now();
      if (key !== null) writeAsyncData(key, data, startedAt);
      invalidateRetried.current = false;
      setState({ data, loading: false, refreshing: false, error: false, failure: null, staleFrom: null });
    },
    (failure: unknown) => {
      if (signal.aborted) return;
      if (inFlight.current === controller) inFlight.current = null;
      const revoked = isRevoked(failure);
      if (key !== null && revoked) dropAsyncData(key);
      setState((previous) => failedSlot(key, previous, failure, revoked, background));
    },
  );
}

const noopSubscribe = () => () => undefined;
const clientSnapshot = () => true;
const serverSnapshot = () => false;

function resolveOptions<T, E>(options: AsyncDataOptions<T, E> | undefined) {
  return {
    key: options?.key ?? null,
    keepPrevious: options?.keepPrevious === true,
    refetchOnReplace: options?.refetchOnReplace !== false,
    // 内部一律按 unknown 判断;调用方的 `E` 只在类型层收窄。
    isRevoked: (options?.isRevoked as ((failure: unknown) => boolean) | undefined) ?? isRevokedByStatus,
    initialData: options?.initialData,
    initialDataAt: options?.initialDataAt,
    refresh: resolveRefreshPolicy(options),
  };
}

interface LoadEffect<T> {
  enabled: boolean;
  key: string | null;
  /** 不带键时 `load` 引用即身份。 */
  identity: unknown;
  token: number;
  loadRef: MutableRefObject<(signal: AbortSignal) => Promise<T>>;
  revokedRef: MutableRefObject<(failure: unknown) => boolean>;
  setState: SetSlot<T>;
  /** 渲染后的最新状态。 */
  latest: MutableRefObject<Slot<T>>;
  inFlight: MutableRefObject<AbortController | null>;
  invalidateRetried: MutableRefObject<boolean>;
  fetchedAt: MutableRefObject<number>;
  /** 后台复查入口:加载 effect 登记,轮询 / 前台恢复 / 聚焦调它;在途则跳过。 */
  refresh: MutableRefObject<(() => void) | null>;
  /** 首渲染的键、身份与过期线:只有「还停在首屏数据」的第一次加载才可能被省掉。 */
  first: MutableRefObject<{ key: string | null; identity: unknown; staleAfterMs: number }>;
}

type SeedCheck<T> = Pick<LoadEffect<T>, "token" | "key" | "identity" | "latest" | "fetchedAt" | "first">;

/** 首个加载时画面上的首屏数据:fresh = 不必再取,stale = 静默复查,none = 不是首屏数据(正常加载)。 */
function seedState<T>({ token, key, identity, latest, fetchedAt, first }: SeedCheck<T>): "fresh" | "stale" | "none" {
  const { key: firstKey, identity: firstIdentity, staleAfterMs } = first.current;
  if (token !== 0 || firstKey !== key || firstIdentity !== identity || !isSettled(latest.current)) return "none";
  return Date.now() - fetchedAt.current < staleAfterMs ? "fresh" : "stale";
}

/**
 * 加载 effect:门禁 / 键 / 身份 / 重取令牌变化时发请求。
 * 首个加载若画面上已是新鲜的首屏数据就省掉;是首屏数据但已过期则静默复查(失败保留数据)。
 */
function useLoadEffect<T>(input: LoadEffect<T>): void {
  const { enabled, key, identity, token, loadRef, revokedRef, setState, latest, inFlight, invalidateRetried, fetchedAt, refresh, first } = input;
  useEffect(() => {
    if (!enabled) return undefined;
    const start = (background: boolean) => {
      const controller = new AbortController();
      inFlight.current = controller;
      runLoad({ load: loadRef.current, key, controller, isRevoked: revokedRef.current, setState, invalidateRetried, background, inFlight, fetchedAt });
    };
    const seed = seedState({ token, key, identity, latest, fetchedAt, first });
    if (seed !== "fresh") start(seed === "stale");
    refresh.current = () => {
      if (!isBusy(inFlight)) start(true);
    };
    return () => {
      inFlight.current?.abort();
      inFlight.current = null;
      refresh.current = null;
    };
  }, [enabled, key, identity, token, loadRef, revokedRef, setState, latest, inFlight, invalidateRetried, fetchedAt, refresh, first]);
}

/**
 * 只读数据拉取(stale-while-revalidate)。
 *
 * 用法:`const orders = useAsyncData(useCallback((signal) => fetchOrders(page, signal), [page]), canView, { key: `/orders?page=${page}` });`
 * `load` 请传稳定引用(useCallback):给了 `key` 时由键驱动重取(`load` 取最新一份、引用变化不触发);
 * 不给 `key` 时 `load` 引用就是身份,不稳定会每次渲染都重新请求。`load` 应把 `signal` 传给 fetch,
 * 换键 / 卸载 / 缓存事件时会被中止。`enabled` 为 false 时不发请求、不轮询、不跟缓存失效 / 写穿,
 * `loading` / `refreshing` 恒为 false;首次挂载即为 false 时没有数据。
 *
 * `enabled` 由 true 翻成 false(如弹窗 / 抽屉以 `open` 作门禁)时停在最后一帧:`data` / `error` / `failure`
 * 原样保留,退场动画期间内容不塌成空态;在途请求被中止、结果不落地;`clearAsyncDataCache`(登出 / 换人)仍会丢掉这一帧。
 * 需要「权限收回立刻不画」的,由调用方不再渲染数据区,而不是指望停用清数据。
 *
 * `enabled` 由 false 翻成 true 是「重新打开」:停用前那一帧已过期,绝不当新数据画 —— 有缓存先画缓存并复查,
 * 否则回加载态并丢掉旧数据(停用期间换了键也一样,不会把 A 的数据当成 B 的)。`reload()` 不清数据:有数据时进入 `refreshing`,列表重试不闪成空的。
 *
 * `load` 必须把 `signal` 透传给底层请求。若宿主的请求层会合并相同的 GET,带 `signal` 的请求不要合并,
 * 否则写操作之后的重取可能并入写之前仍在途的那次 GET,拿到旧回包。`invalidateAsyncData` / `clearAsyncDataCache`
 * 按键递增缓存代号:命中该键的失效 / 清空之前发出的在途结果落地时不再写回缓存;别的键的在途结果照常写回,
 * 缓存与画面始终是同一份(`replaceAsyncData` 更新函数的 `prev` 就是画面上的值)。
 * 缓存里的数据应是普通数据(对象 / 数组 / Map / Set / Date 与原始值):含类实例(dayjs、Decimal、模型类)的值
 * 无法安全深拷贝,会按引用存取,画面上的 `data` 与缓存共享同一对象,调用方不得就地修改。
 * 水合期(服务端渲染树的首次客户端渲染)一律从加载态起步,水合完成后再补缓存,避免与服务端标记不一致;
 * 客户端导航的首帧仍立即画缓存。
 *
 * 结果只认最后一次发出的请求;缓存被清空 / 按前缀失效 / 写穿时,上一次在途的响应落地也会被丢弃;
 * 写穿打断了在途读取时立即重读一次(`refetchOnReplace`)。
 * 同一个 `key`(空串也是普通的键;不要缓存就传 `null`) 的多个钩子(及同键预取)共用一份在途请求:先发起者的 `load` 生效,后到者并入、不调用自己的 `load`
 * (同一个键必须指同一份资源,要不同投影就分键,如 `#header`);某个钩子卸载只退订,最后一个退订才中止请求;失败每个钩子各自处理。
 * `reload()` 时若同键别的钩子仍有读取在途也会并入它;写操作之后请用 `invalidateAsyncData` / `replaceAsyncData`。
 * 复查失败:`isRevoked`(默认 401/403/404)清掉数据与缓存;其余失败在带 `key` 时保留数据、只亮 `error`。
 *
 * 轮询与首屏数据:`pollMs` 起后台静默轮询(不亮 `loading` / `refreshing`,在途则跳过、不重叠,失败保留数据),
 * 页面在后台时默认暂停、回前台过期即补取;`refetchOnFocus` 在重新聚焦时同理。`initialData` 让水合与首帧直接就绪。
 * 第二个泛型 `E` 收窄 `failure` 与 `isRevoked` 的参数类型(如 `useAsyncData<Order[], ApiError>`)。
 */
export function useAsyncData<T, E = unknown>(load: (signal: AbortSignal) => Promise<T>, enabled = true, options?: AsyncDataOptions<T, E>): AsyncData<T, E> {
  const { key, keepPrevious, refetchOnReplace, isRevoked, initialData, initialDataAt, refresh: policy } = resolveOptions(options);
  const loadRef = useRef(load);
  const revokedRef = useRef(isRevoked);
  useEffect(() => {
    loadRef.current = load;
    revokedRef.current = isRevoked;
  });
  const hydrated = useSyncExternalStore(noopSubscribe, clientSnapshot, serverSnapshot);
  const [stored, setState] = useState<Slot<T>>(() => initialSlot(enabled, hydrated, key, initialData));
  const [token, setToken] = useState(0);
  const [seen, setSeen] = useState<Seen>({ enabled, key, hydrated });
  let state = stored;
  if (seen.enabled !== enabled || seen.key !== key || seen.hydrated !== hydrated) {
    // 渲染期同步(不在 effect 里 setState):重新打开 / 换键 / 停用的那一帧就必须是对的状态。
    // 本次渲染就返回新状态(不是等重渲染才换):同一趟渲染里调用方读到的 `stale` / `data` 已是换键后的,
    // 调用方在渲染期据此同步自己的状态时(如「数据属于哪本账」)不会被这一趟被丢弃的渲染带偏。
    const next = { enabled, key, hydrated };
    state = nextSlot(seen, next, stored, keepPrevious);
    setSeen(next);
    setState(state);
  }
  const refetch = useCallback(() => setToken((value) => value + 1), []);
  const inFlight = useRef<AbortController | null>(null);
  const invalidateRetried = useRef(false);
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  });
  const fetchedAt = useRef(initialDataAt ?? 0);
  const refresh = useRef<(() => void) | null>(null);
  const loadIdentity = key === null ? load : null;
  const first = useRef({ key, identity: loadIdentity, staleAfterMs: policy.staleAfterMs });
  useCacheEvents({ enabled, key, state, setState, refetch, refetchOnReplace, inFlight, invalidateRetried });
  useLoadEffect({ enabled, key, identity: loadIdentity, token, loadRef, revokedRef, setState, latest, inFlight, invalidateRetried, fetchedAt, refresh, first });
  useRefreshTriggers(enabled, policy, refresh, fetchedAt);
  const reload = useCallback(() => {
    if (!enabled) return;
    invalidateRetried.current = false;
    setState(reloadingSlot);
    refetch();
  }, [enabled, refetch]);
  const { staleFrom, ...visible } = state;
  return { ...visible, failure: visible.failure as E | null, stale: staleFrom !== null, reload };
}
