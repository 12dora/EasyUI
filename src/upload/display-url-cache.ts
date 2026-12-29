/**
 * `attachment:<id>` 存储 src → 可显示的 blob URL 的缓存(有上限、引用计数、淘汰即 revoke)。
 *
 * 宿主的图片要带鉴权才能取, 只能 fetch 成 Blob 再 `URL.createObjectURL`; 不限量缓存会让长会话里的 blob 越积越多。
 * - `acquire` / `release`: 屏幕上仍在用的 URL 持有引用, 淘汰只会动「无引用」条目里最久未用的(LRU),
 *   所以一屏图片多于 `maxEntries` 时也不会把正在显示的 URL revoke 掉(此时缓存会暂时超过上限, 释放后收敛)。
 * - `resolve` 不持有引用, 只适合短命用途(取到就用、不长期挂在页面上); 长期显示请用 `acquire` 并在卸载时 `release`。
 * - `drop` / `clear`(登出、卸载)无视引用直接 revoke。
 * 同一 id 并发 resolve / acquire 共享一次 load; load 失败不入缓存。
 * 调用方可传 `signal`: 它中止时该调用立即 reject(AbortError)并放弃自己的引用;共享的 load 只在「所有等待者都已放弃」时
 * 才被中止(`load` 收到的 `signal`),所以一个组件卸载不会拖垮另一个仍在等同一张图的组件。
 */

export const ATTACHMENT_SCHEME = "attachment:";

/** 取 Blob 的函数;`signal` 在所有等待者都放弃后中止,宿主应传给 `fetch`。 */
export type BlobLoader = (signal: AbortSignal) => Promise<Blob>;

export interface DisplayUrlRequestOptions {
  /** 调用方放弃(卸载 / 换图)时中止。 */
  signal?: AbortSignal;
}

export interface DisplayUrlCacheOptions {
  /** 最多缓存的 URL 数, 默认 64(至少 1); 有引用的条目不受限。 */
  maxEntries?: number;
  createUrl?(blob: Blob): string;
  revokeUrl?(url: string): void;
}

export interface AcquiredDisplayUrl {
  /** 空串表示加载期间被 `drop` / `clear` 作废。 */
  url: string;
  /** `load` 返回的原始 `Blob` 的 `type`(作废时为空串)。 */
  mime?: string;
  /** 释放引用(幂等)。释放后条目可被淘汰; 条目已被 `drop` / `clear` 时无事发生。 */
  release(): void;
}

export interface DisplayUrlCache {
  /**
   * 命中则直接返回; 否则调用 `load` 取 Blob 并缓存。不持有引用, 条目随时可能被淘汰 —— 短命用途。
   * 加载期间该 id 被 `drop` / `clear` 时, 结果作废并返回空串(不产生无人 revoke 的 URL)。
   */
  resolve(id: string, load: BlobLoader, options?: DisplayUrlRequestOptions): Promise<string>;
  /** 同 `resolve`, 但持有引用直到 `release()`; 持有期间条目不会被淘汰。 */
  acquire(id: string, load: BlobLoader, options?: DisplayUrlRequestOptions): Promise<AcquiredDisplayUrl>;
  /** 只查不触发加载, 也不改变淘汰顺序。 */
  peek(id: string): string | undefined;
  drop(id: string): void;
  /** revoke 全部并清空(登出 / 卸载时调用)。 */
  clear(): void;
}

/** `attachment:<id>` → id; 不是该协议或 id 为空时为 null。协议名大小写不敏感。 */
export function attachmentIdOf(src: string): string | null {
  const text = src.trim();
  if (text.slice(0, ATTACHMENT_SCHEME.length).toLowerCase() !== ATTACHMENT_SCHEME) return null;
  const id = text.slice(ATTACHMENT_SCHEME.length).trim();
  return id === "" ? null : id;
}

interface Entry {
  id: string;
  url: string;
  mime: string;
  refs: number;
}

interface Pending {
  /** 加载期间已声明要持有引用的人数, 加载完成时一次性记到条目上(避免两次微任务之间被淘汰)。 */
  holders: number;
  /** 仍在等这次加载的调用数;降到 0 即中止 `controller`。 */
  waiters: number;
  controller: AbortController;
  promise: Promise<Entry | null>;
}

function abortError(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException("Aborted", "AbortError");
}

/** 登记一个等待者;带 `signal` 的在中止时退出等待(并退还引用),最后一个等待者走后中止底层 load。 */
function joinPending(pending: Pending, hold: boolean, signal: AbortSignal | undefined, abandonLoad: () => void): Promise<Entry | null> {
  pending.waiters += 1;
  if (hold) pending.holders += 1;
  if (!signal) return pending.promise;
  return new Promise<Entry | null>((resolve, reject) => {
    const abandon = () => {
      pending.waiters -= 1;
      if (hold) pending.holders -= 1;
      if (pending.waiters === 0) abandonLoad();
      reject(abortError(signal));
    };
    signal.addEventListener("abort", abandon, { once: true });
    const settled = () => signal.removeEventListener("abort", abandon);
    pending.promise.then(
      (entry) => {
        settled();
        resolve(entry);
      },
      (error: unknown) => {
        settled();
        reject(error);
      },
    );
  });
}

/** Map 迭代按插入顺序: 靠前的最久未用。 */
function createEntryStore(maxEntries: number, revokeUrl: (url: string) => void) {
  const entries = new Map<string, Entry>();
  /** `keep`: 刚加入的条目不淘汰(否则刚返回的 URL 立刻失效)。 */
  const evictOverflow = (keep?: Entry): void => {
    for (const [id, entry] of entries) {
      if (entries.size <= maxEntries) return;
      if (entry.refs > 0 || entry === keep) continue;
      entries.delete(id);
      revokeUrl(entry.url);
    }
  };
  return {
    get: (id: string) => entries.get(id),
    isLive: (entry: Entry) => entries.get(entry.id) === entry,
    touch(entry: Entry): void {
      if (entries.get(entry.id) !== entry) return;
      entries.delete(entry.id);
      entries.set(entry.id, entry);
    },
    add(entry: Entry): void {
      entries.set(entry.id, entry);
      evictOverflow(entry);
    },
    evictOverflow: () => evictOverflow(),
    remove(id: string): void {
      const entry = entries.get(id);
      if (!entry) return;
      entries.delete(id);
      revokeUrl(entry.url);
    },
    clear(): void {
      for (const entry of entries.values()) revokeUrl(entry.url);
      entries.clear();
    },
  };
}

export function createDisplayUrlCache(options: DisplayUrlCacheOptions = {}): DisplayUrlCache {
  const maxEntries = Math.max(1, Math.floor(options.maxEntries ?? 64));
  const createUrl = options.createUrl ?? ((blob: Blob) => URL.createObjectURL(blob));
  const store = createEntryStore(maxEntries, options.revokeUrl ?? ((url: string) => URL.revokeObjectURL(url)));
  const inflight = new Map<string, Pending>();

  const startLoad = (id: string, loadBlob: BlobLoader): Pending => {
    const controller = new AbortController();
    const pending: Pending = { holders: 0, waiters: 0, controller, promise: Promise.resolve(null) };
    pending.promise = new Promise<Blob>((resolve) => resolve(loadBlob(controller.signal))).then(
      (blob) => {
        if (inflight.get(id) !== pending) return null;
        inflight.delete(id);
        const entry: Entry = { id, url: createUrl(blob), mime: blob.type, refs: pending.holders };
        store.add(entry);
        return entry;
      },
      (error: unknown) => {
        if (inflight.get(id) === pending) inflight.delete(id);
        throw error;
      },
    );
    // 所有等待者都放弃后无人接这个 promise:吞掉其 reject,避免未处理的 rejection。
    pending.promise.catch(() => undefined);
    inflight.set(id, pending);
    return pending;
  };

  const request = (id: string, loadBlob: BlobLoader, hold: boolean, signal?: AbortSignal): Promise<Entry | null> => {
    const cached = store.get(id);
    if (cached) {
      store.touch(cached);
      if (hold) cached.refs += 1;
      return Promise.resolve(cached);
    }
    if (signal?.aborted) return Promise.reject(abortError(signal));
    const pending = inflight.get(id) ?? startLoad(id, loadBlob);
    const abandonLoad = () => {
      if (inflight.get(id) === pending) inflight.delete(id);
      pending.controller.abort();
    };
    return joinPending(pending, hold, signal, abandonLoad);
  };

  /** 丢弃某键在途的加载:取消请求,等待者收到 AbortError。 */
  const abandon = (id: string): void => {
    const pending = inflight.get(id);
    if (!pending) return;
    inflight.delete(id);
    pending.controller.abort();
  };

  const handleOf = (entry: Entry | null): AcquiredDisplayUrl => {
    if (!entry) return { url: "", mime: "", release: () => undefined };
    let released = false;
    return {
      url: entry.url,
      mime: entry.mime,
      release() {
        if (released) return;
        released = true;
        entry.refs = Math.max(0, entry.refs - 1);
        store.touch(entry);
        if (store.isLive(entry)) store.evictOverflow();
      },
    };
  };

  return {
    resolve: (id, loadBlob, options) => request(id, loadBlob, false, options?.signal).then((entry) => entry?.url ?? ""),
    acquire: (id, loadBlob, options) => request(id, loadBlob, true, options?.signal).then(handleOf),
    peek: (id) => store.get(id)?.url,
    drop(id) {
      abandon(id);
      store.remove(id);
    },
    clear() {
      for (const id of [...inflight.keys()]) abandon(id);
      store.clear();
    },
  };
}

const PASSTHROUGH = /^(https?:|data:|blob:)/i;

/** http(s) / data / blob: 可直接放进 `<img src>`, 不需要走缓存。 */
export function isPassthroughSrc(src: string): boolean {
  return PASSTHROUGH.test(src.trim());
}

/**
 * 富文本 `resolveImageSrc` 的现成实现: http(s) / data / blob 原样返回, `attachment:<id>` 走缓存的 `resolve`,
 * 其余(含空 id)返回空串 —— 绝不把 `attachment:` 直接放进 `<img src>`。
 * 注意 `resolve` 不持有引用: 一屏图片可能多于 `maxEntries` 的场景, 请自己用 `cache.acquire` 并在卸载时 release。
 */
export function resolveStoredSrc(
  src: string,
  cache: Pick<DisplayUrlCache, "resolve">,
  load: (id: string, signal: AbortSignal) => Promise<Blob>,
  options?: DisplayUrlRequestOptions,
): string | Promise<string> {
  const text = src.trim();
  if (isPassthroughSrc(text)) return text;
  const id = attachmentIdOf(text);
  return id === null ? "" : cache.resolve(id, (signal) => load(id, signal), options);
}
