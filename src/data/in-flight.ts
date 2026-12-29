/**
 * 在途读取登记表:同一个键同一时刻只飞一份请求,预取(`prefetchAsyncData`)与钩子加载(`useAsyncData`)共用。
 *
 * - 每份在途记着起飞时这个键的代号;代号变了(这个键被清空 / 失效)就不再被并入,新读取另起一份。
 * - 钩子加载按订阅者计数:某个订阅者中止 / 卸载只减一,减到零才中止共享的请求。
 * - 预取不计数:调用方信号、清空 / 失效、写穿时中止。
 * - 一份在途一旦被中止就立即从表里摘掉,之后的读取绝不会并入一份作废的请求。
 *
 * 只登记、不碰缓存条目;写缓存与事件由 `async-data-cache` 负责。不对外导出。
 */

/** 预取:不计数,结算(含失败、被中止)后 `done` 一律 resolve。 */
interface PrefetchFlight {
  readonly kind: "prefetch";
  readonly generation: number;
  readonly controller: AbortController;
  readonly done: Promise<void>;
}

/** 钩子加载:`result` 原样带出成功或失败,每个订阅者各自处理;`refs` 为当前订阅者数。 */
interface LoadFlight {
  readonly kind: "load";
  readonly generation: number;
  readonly controller: AbortController;
  readonly result: Promise<unknown>;
  refs: number;
}

export type Flight = PrefetchFlight | LoadFlight;

const flights = new Map<string, Flight>();

/** 同一个键、同一代号内仍在飞(未被中止)的那一份;没有则 `null`。 */
export function currentFlight(key: string, generation: number): Flight | null {
  const flight = flights.get(key);
  return flight && flight.generation === generation && !flight.controller.signal.aborted ? flight : null;
}

/** 登记一份在途:中止或结算时从表里摘掉(只摘自己,同键可能已换成新的一份)。 */
function track<F extends Flight>(key: string, flight: F, settled: Promise<unknown>): F {
  const drop = () => {
    if (flights.get(key) === flight) flights.delete(key);
  };
  flight.controller.signal.addEventListener("abort", drop, { once: true });
  void settled.then(drop, drop);
  flights.set(key, flight);
  return flight;
}

/** 调用方信号中止时连带中止库内部的控制器;返回解绑函数。 */
export function linkSignal(signal: AbortSignal | undefined, controller: AbortController): () => void {
  if (!signal) return () => undefined;
  const stop = () => controller.abort(signal.reason);
  signal.addEventListener("abort", stop, { once: true });
  return () => signal.removeEventListener("abort", stop);
}

/** 信号中止时 resolve:不理会信号、永不结算的 `load` 也不会让等待方永远挂着。 */
export function whenAborted(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) resolve();
    else signal.addEventListener("abort", () => resolve(), { once: true });
  });
}

/** 起飞一份预取。`run` 自己吞掉失败;调用方信号中止时连带中止。 */
export function startPrefetch(key: string, generation: number, run: (signal: AbortSignal) => Promise<void>, signal: AbortSignal | undefined): Promise<void> {
  const controller = new AbortController();
  const unlink = linkSignal(signal, controller);
  const done = run(controller.signal).finally(unlink);
  return track(key, { kind: "prefetch", generation, controller, done }, done).done;
}

/** 预取并入在途的钩子加载:等它结算或被中止,永远 resolve(失败静默),不占订阅计数。 */
export function settledQuietly(flight: LoadFlight): Promise<void> {
  const quiet = () => undefined;
  return Promise.race([flight.result.then(quiet, quiet), whenAborted(flight.controller.signal)]);
}

/** 经 async 函数调用:`load` 同步抛错也变成失败的 Promise,每个订阅者照常走失败分支。 */
async function invoke<T>(load: (signal: AbortSignal) => Promise<T>, signal: AbortSignal): Promise<T> {
  return load(signal);
}

function startLoad<T>(key: string, generation: number, load: (signal: AbortSignal) => Promise<T>): LoadFlight {
  const controller = new AbortController();
  const result = invoke(load, controller.signal);
  return track(key, { kind: "load", generation, controller, result, refs: 0 }, result);
}

/**
 * 钩子加载:同键同代号已有加载在飞就并入(先到者的 `load` 生效,后到者的不调用 —— 同一个键必须是同一份资源),
 * 否则起飞一份。`signal` 是订阅者自己的信号:中止只让订阅计数减一,减到零才中止共享的请求。
 * 并入者拿到的是 `copy` 过的结果:各订阅者就地改自己手里的数据(排序、表单回填)互不影响。
 */
export function shareLoad<T>(key: string, generation: number, load: (signal: AbortSignal) => Promise<T>, signal: AbortSignal, copy: (value: T) => T): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  const running = currentFlight(key, generation);
  const flight = running?.kind === "load" ? running : startLoad(key, generation, load);
  flight.refs += 1;
  const leave = () => {
    flight.refs -= 1;
    if (flight.refs <= 0) flight.controller.abort(signal.reason);
  };
  signal.addEventListener("abort", leave, { once: true });
  const detach = () => signal.removeEventListener("abort", leave);
  void flight.result.then(detach, detach);
  const result = flight.result as Promise<T>;
  return running === flight ? result.then(copy) : result;
}

/** 写穿:中止这个键的在途(预取或加载),其结果不会盖过写穿的数据,之后的读取另起一份。 */
export function abortFlight(key: string): void {
  const flight = flights.get(key);
  if (!flight) return;
  flights.delete(key);
  flight.controller.abort();
}

/**
 * 清空 / 失效(命中键的代号已变):键以 `prefix` 开头的在途一律摘掉(清空传 `""` = 全部),新读取不再并入旧代号的请求;
 * 前缀不命中的键的在途照常保留。
 * 预取直接中止(结果过不了代号闸,不如省下网络);钩子加载交给订阅计数 —— 受事件影响的钩子会中止自己的信号,
 * 减到零即中止;不受影响的钩子照常等它落地,不会收到一个凭空的中止错误。
 */
export function detachFlights(prefix: string): void {
  for (const [key, flight] of [...flights]) {
    if (!key.startsWith(prefix)) continue;
    flights.delete(key);
    if (flight.kind === "prefetch") flight.controller.abort();
  }
}
