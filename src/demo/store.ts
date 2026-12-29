/**
 * 演示数据仓库:一个带订阅的可变状态容器,演示路由表(`createDemoServer`)的处理函数用它存「编辑过的数据 / 偏好」。
 * 缺省只存内存,整页刷新就回到夹具;`persist: "session"` 把状态写进 `sessionStorage`(同一标签页内整页刷新后仍在,
 * 关掉标签页即丢,不跨标签页),所以评审时改过的内容与偏好不会因刷新消失。
 *
 * 存储永远是「尽力而为」:不可用(服务端、隐私模式、被禁用)、读到坏数据、版本对不上、写满配额、状态无法序列化,
 * 都静默退回内存,不抛错、不影响演示。状态按不可变数据对待:用 `set(next)` 或 `set((prev) => next)` 换新值,不要原地改 `get()` 的结果。
 * 纯模块,无 React;配合 React 用 `useSyncExternalStore(store.subscribe, store.get)`(持久化的值只在客户端存在,
 * 服务端渲染的演示页请在 effect 里再读)。
 */

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface DemoStoreBase<T> {
  /** 初始状态工厂:首次读取与 `reset()` 时调用,每次应返回新对象。 */
  initial: () => T;
}

export interface DemoStoreSessionPersist<T> {
  persist: "session";
  /** `sessionStorage` 的键;同一页面里不同仓库必须不同。 */
  storageKey: string;
  /** 数据结构版本,默认 1。夹具结构改了就加一:旧版本的存档会被丢弃而不是喂给新代码。 */
  version?: number;
  /** 校验取回的数据;返回 false 视为坏数据并丢弃(缺省只要能 JSON 解析且版本一致就采用)。 */
  validate?: (value: unknown) => value is T;
  /** 注入存储(测试 / 自定义);缺省惰性读取 `window.sessionStorage`,访问抛错视为无存储。 */
  storage?: StorageLike;
}

export type DemoStoreOptions<T> = DemoStoreBase<T> & ({ persist?: undefined } | DemoStoreSessionPersist<T>);

export interface DemoStore<T> {
  /** 当前状态;未改动期间引用稳定(可直接作 `useSyncExternalStore` 的快照)。 */
  get(): T;
  set(next: T | ((prev: T) => T)): void;
  /** 回到 `initial()` 并清掉存档(测试复位 / 退出演示)。 */
  reset(): void;
  /** 本页内任何 `set` / `reset` 都会通知;返回取消函数。 */
  subscribe(listener: () => void): () => void;
}

interface Envelope {
  v: number;
  data: unknown;
}

function resolveStorage(explicit: StorageLike | undefined): StorageLike | null {
  if (explicit) return explicit;
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    // 禁用存储的浏览器上访问 sessionStorage 本身就会抛错
    return null;
  }
}

function isEnvelope(value: unknown): value is Envelope {
  return typeof value === "object" && value !== null && "v" in value && "data" in value;
}

function removeQuietly(storage: StorageLike, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // 删不掉也无妨:下次读到坏数据时同样会被丢弃
  }
}

function load<T>(options: DemoStoreSessionPersist<T>): { value: T } | null {
  const storage = resolveStorage(options.storage);
  if (!storage) return null;
  try {
    const raw = storage.getItem(options.storageKey);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isEnvelope(parsed) && parsed.v === (options.version ?? 1) && (!options.validate || options.validate(parsed.data))) {
      return { value: parsed.data as T };
    }
  } catch {
    // 坏 JSON / 读取被拒:当作没有存档
  }
  removeQuietly(storage, options.storageKey);
  return null;
}

function save<T>(options: DemoStoreSessionPersist<T>, value: T): void {
  const storage = resolveStorage(options.storage);
  if (!storage) return;
  try {
    const envelope: Envelope = { v: options.version ?? 1, data: value };
    storage.setItem(options.storageKey, JSON.stringify(envelope));
  } catch {
    // 配额满 / 隐私模式 / 状态含循环引用:只在内存里生效
  }
}

export function createDemoStore<T>(options: DemoStoreOptions<T>): DemoStore<T> {
  const listeners = new Set<() => void>();
  const persisted = options.persist === "session" ? options : null;
  let current: { value: T } | null = null;

  const notify = (): void => {
    for (const listener of [...listeners]) listener();
  };

  const get = (): T => {
    // 首次读取才碰存储,模块加载期(含服务端)不产生副作用
    current ??= (persisted ? load(persisted) : null) ?? { value: options.initial() };
    return current.value;
  };

  const set = (next: T | ((prev: T) => T)): void => {
    const value = typeof next === "function" ? (next as (prev: T) => T)(get()) : next;
    current = { value };
    if (persisted) save(persisted, value);
    notify();
  };

  const reset = (): void => {
    current = { value: options.initial() };
    if (persisted) {
      const storage = resolveStorage(persisted.storage);
      if (storage) removeQuietly(storage, persisted.storageKey);
    }
    notify();
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return { get, set, reset, subscribe };
}
