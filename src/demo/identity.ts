/**
 * 演示身份：原型阶段没有登录后端，用本机存储记住「当前扮演谁」，切换时在本页广播、
 * 其他标签页经 `storage` 事件得知。纯逻辑、不依赖 React，服务端也可安全导入（无 window 时回落默认身份）。
 * 身份目录（键、文案、对应人员 / 权限）归宿主所有，这里只管存取与通知。
 */

export interface DemoRoleInfo<K extends string = string> {
  key: K;
  label: string;
  /** 补充说明（如「华东一组 · 王小明」），切换器用作悬停提示。 */
  description?: string;
}

export interface DemoIdentity<K extends string> {
  readonly roles: readonly DemoRoleInfo<K>[];
  /** 无存储、存储值无效或在服务端时的身份；也是 `useDemoRole` 的服务端快照。 */
  readonly defaultRole: K;
  /** 存储键;跨标签页监听据此只理会本身份的写入。手工拼装的身份对象可不给(此时任何存储写入都会复核身份)。 */
  readonly storageKey?: string;
  /** 存储中的有效身份，否则 `defaultRole`；服务端（无 window）恒为 `defaultRole`。 */
  current(): K;
  /** 写入存储（隐私模式写失败则只在本页生效）并在本页派发 `eventName`。 */
  set(key: K): void;
  /** 删掉存储里的身份与本页内存值,回到 `defaultRole`,并在本页派发 `eventName`(测试复位 / 退出演示)。 */
  reset(): void;
  info(key?: K): DemoRoleInfo<K>;
  /** 本页切换（CustomEvent）与其他标签页写入（storage 事件）都会通知；返回取消函数。 */
  subscribe(listener: (key: K) => void): () => void;
}

export interface CreateDemoIdentityOptions<K extends string> {
  storageKey: string;
  /** 默认 `${storageKey}:changed`。 */
  eventName?: string;
  roles: readonly DemoRoleInfo<K>[];
  defaultRole: K;
  /** 默认 `window.localStorage`（惰性读取，访问抛错时视为无存储）。没有 `removeItem` 时 `reset()` 改写入默认身份。 */
  storage?: StorageLike;
}

type StorageLike = Pick<Storage, "getItem" | "setItem"> & Partial<Pick<Storage, "removeItem">>;

function hasWindow(): boolean {
  return typeof window !== "undefined";
}

function resolveStorage(explicit: StorageLike | undefined): StorageLike | null {
  if (explicit) return explicit;
  if (!hasWindow()) return null;
  try {
    return window.localStorage;
  } catch {
    // 部分浏览器在禁用存储时访问 localStorage 本身就会抛错
    return null;
  }
}

function clearStored(storage: StorageLike | null, key: string, fallback: string): void {
  if (!storage) return;
  try {
    if (storage.removeItem) storage.removeItem(key);
    else storage.setItem(key, fallback);
  } catch {
    // 隐私模式下删不掉也无妨:内存值已清,读不到存储时本就回落默认身份
  }
}

function readStored(storage: StorageLike | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function createDemoIdentity<K extends string>(opts: CreateDemoIdentityOptions<K>): DemoIdentity<K> {
  const { storageKey, roles, defaultRole } = opts;
  const eventName = opts.eventName ?? `${storageKey}:changed`;
  const isRole = (value: unknown): value is K => roles.some((role) => role.key === value);
  // 写存储失败（隐私模式）时记在内存里，保证本页切换仍然生效
  let unsaved: K | null = null;

  const current = (): K => {
    // 显式注入存储时（测试 / 自定义持久化）不受 window 约束
    if (!opts.storage && !hasWindow()) return defaultRole;
    if (unsaved !== null) return unsaved;
    const value = readStored(resolveStorage(opts.storage), storageKey);
    return isRole(value) ? value : defaultRole;
  };

  const info = (key: K = current()): DemoRoleInfo<K> =>
    roles.find((role) => role.key === key)
    ?? roles.find((role) => role.key === defaultRole)
    ?? { key: defaultRole, label: defaultRole };

  const set = (key: K): void => {
    const storage = resolveStorage(opts.storage);
    try {
      if (!storage) throw new Error("no storage");
      storage.setItem(storageKey, key);
      unsaved = null;
    } catch {
      // 隐私模式 / 配额满：只在本页生效
      unsaved = key;
    }
    if (hasWindow()) window.dispatchEvent(new CustomEvent<K>(eventName, { detail: key }));
  };

  const reset = (): void => {
    unsaved = null;
    clearStored(resolveStorage(opts.storage), storageKey, defaultRole);
    if (hasWindow()) window.dispatchEvent(new CustomEvent<K>(eventName, { detail: defaultRole }));
  };

  const subscribe = (listener: (key: K) => void): (() => void) => {
    if (!hasWindow()) return () => undefined;
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      listener(isRole(detail) ? detail : current());
    };
    // key 为 null 表示其他标签页清空了整个存储
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) listener(current());
    };
    window.addEventListener(eventName, onChanged);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(eventName, onChanged);
      window.removeEventListener("storage", onStorage);
    };
  };

  return { roles, defaultRole, storageKey, current, set, reset, info, subscribe };
}
