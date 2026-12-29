"use client";

/**
 * 草稿持久化 —— 手机 WebView 随时可能被系统杀掉,填了一半的表单要能原样找回。
 *
 * 只管「存 / 取 / 丢」三件事,不弹任何 UI、不登记未保存改动(那是 `useUnsavedChanges`):
 * 宿主拿 `restored` 决定要不要显示「恢复上次草稿」提示(如 `InlineNotice`),自己把值灌回表单,
 * 提交成功调 `clear()`,用户选「丢弃」调 `discard()`。键由宿主拼(按账号 / 业务对象分键),
 * 内容是否值得保存(空草稿)由 `shouldPersist` 判定,值的序列化细节(日期等)走 `serialize` / `parse`。
 *
 * 写入门控:读到存储后把**此刻的值**记为初始快照,值与它相同(没有真正动过)就既不写也不删 ——
 * 否则「恢复提示还没点」时空表单会把待恢复的草稿覆盖掉,无草稿时也会把未动过的初始值存成下次的
 * 「草稿」。第一次真实编辑(值与快照不同)才开始按 `shouldPersist` 写入 / 删除;`clear` / `discard`
 * 之后同样以当时的值为基线。表单默认值要异步加载(接口、账号信息)时,加载完成前传 `enabled={false}`,
 * 加载完成变 `true` 的那一刻才读存储并取快照,否则「默认值到达」会被当成第一次编辑。
 *
 * `value` 为 `undefined`(如 antd `Form.useWatch` 首帧还没有值)视为「未就绪」:不读存储、不取快照、
 * 不写入,直到拿到第一个非 `undefined` 的值才读存储并以它为快照 —— 宿主不必为这一帧额外门控 `enabled`,
 * 更不会让 `undefined → 真实值` 被当成第一次编辑而覆盖待恢复的草稿。
 *
 * 存储不可用(隐私模式、配额满、被禁用)时一律静默跳过,表单照常可用,只是没有草稿。
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** `localStorage` / `sessionStorage` 的最小子集;宿主也可传自己的实现(内存、原生桥)。 */
export interface PersistedDraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface UsePersistedDraftOptions<T> {
  /** 存储键;宿主按账号 / 对象拼好,库不加前缀。 */
  storageKey: string;
  /** 当前表单值;与初始快照不同后,每次变化按 `shouldPersist` 写入或清除。`undefined` = 未就绪,见文件头说明。 */
  value: T | undefined;
  /** 默认 `JSON.stringify`;抛错视为本次写入失败(静默)。 */
  serialize?: (value: T) => string;
  /** 默认 `JSON.parse`;失败或结果不是对象时返回 `null`。 */
  parse?: (raw: string) => T | null;
  /** 为真才写入,默认恒真;为假则删除已存草稿。宿主用它跳过空草稿。 */
  shouldPersist?: (value: T) => boolean;
  /**
   * 默认 `localStorage`;`null`、不可用或读写抛错 → 永不读写。
   * 需要稳定引用(模块常量或 `useMemo`),换了引用不会重读。
   */
  storage?: PersistedDraftStorage | null;
  /**
   * 默认 `true`;SSR 已预填 / 带参数进入(不该恢复旧草稿)、或默认值尚在异步加载时传 `false`:
   * 为 `false` 期间不读不写,变 `true` 时才读存储并取初始快照。
   */
  enabled?: boolean;
  /**
   * 草稿结构版本,默认 `1`。表单字段改了、旧草稿已不能灌回时递增:版本不符的旧草稿读取时被丢弃并清除,
   * 不会以残缺数据覆盖新表单。
   */
  version?: number;
}

export interface PersistedDraft<T> {
  /** 挂载(或 `storageKey` 变化)后读到的草稿;丢弃或本来没有则为 `null`。 */
  restored: T | null;
  /** 清存储并把 `restored` 置空(不改 `value`,表单重置由宿主做)。 */
  discard: () => void;
  /** 只清存储(提交成功后):清掉之后 `value` 不变就不会被重新写回。 */
  clear: () => void;
}

interface DraftEnvelope {
  v: number;
  d: string;
}

const noopSubscribe = () => () => undefined;

function resolveStorage(storage: PersistedDraftStorage | null | undefined): PersistedDraftStorage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function defaultParse<T>(raw: string): T | null {
  const parsed: unknown = JSON.parse(raw);
  return isRecord(parsed) ? (parsed as T) : null;
}

function safely<R>(run: () => R, fallback: R): R {
  try {
    return run();
  } catch {
    return fallback;
  }
}

function unwrap(raw: string, version: number): string | null {
  const envelope: unknown = JSON.parse(raw);
  if (!isRecord(envelope) || envelope.v !== version || typeof envelope.d !== "string") return null;
  return envelope.d;
}

function wrap(serialized: string, version: number): string {
  const envelope: DraftEnvelope = { v: version, d: serialized };
  return JSON.stringify(envelope);
}

/** 读并解出草稿;任何一步失败(坏 JSON、版本不符、parse 抛错)都返回 `null`,版本不符 / 损坏的旧记录顺手清掉。 */
function readDraft<T>(
  storage: PersistedDraftStorage | null,
  key: string,
  version: number,
  parse: (raw: string) => T | null,
): T | null {
  if (!storage) return null;
  const raw = safely(() => storage.getItem(key), null);
  if (!raw) return null;
  const draft = safely(() => {
    const inner = unwrap(raw, version);
    return inner === null ? null : parse(inner);
  }, null);
  if (draft === null) safely(() => storage.removeItem(key), undefined);
  return draft;
}

export function usePersistedDraft<T>(options: UsePersistedDraftOptions<T>): PersistedDraft<T> {
  const { storageKey, value, enabled = true } = options;
  const missing = value === undefined;
  // 客户端首次提交后才读存储:服务端与首次水合渲染恒为 `false`,不会出现不匹配。
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [restored, setRestored] = useState<T | null>(null);
  const latest = useRef(options);
  // 当前值的序列化快照;`holdRef` 非空时,序列化结果等于它的写入 / 删除被跳过
  // (读存储时的初始值、`clear` / `discard` 之后尚未改动的值)。
  const latestRaw = useRef<string | null>(null);
  const holdRef = useRef<string | null>(null);
  const writtenRef = useRef<string | null>(null);
  const readFor = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    const token = enabled ? storageKey : null;
    // 每个键只读一次:StrictMode 的 effect 重放不能把刚写进去的初始值当成「上次的草稿」读回来。
    // 值未就绪(`undefined`)时不读也不记快照,等第一个真实值到达再读。
    if (!hydrated || missing || readFor.current === token) return;
    readFor.current = token;
    const { serialize = JSON.stringify, parse = defaultParse<T>, version = 1, storage } = latest.current;
    const draft = enabled ? readDraft<T>(resolveStorage(storage), storageKey, version, parse) : null;
    holdRef.current = safely(() => serialize(latest.current.value as T), null);
    writtenRef.current = null;
    setRestored(draft);
  }, [hydrated, enabled, storageKey, missing]);

  useEffect(() => {
    if (!hydrated || !enabled || missing) return;
    persistValue(latest.current, latestRaw, holdRef, writtenRef);
  }, [hydrated, enabled, storageKey, value, missing]);

  const removeStored = useCallback(() => {
    const { storage } = latest.current;
    const target = resolveStorage(storage);
    if (target) safely(() => target.removeItem(latest.current.storageKey), undefined);
    holdRef.current = latestRaw.current;
    writtenRef.current = null;
  }, []);

  const discard = useCallback(() => {
    removeStored();
    setRestored(null);
  }, [removeStored]);

  return { restored, discard, clear: removeStored };
}

/** `value` 变化后的写入决策:序列化失败 / 被 hold 挡住不动;`shouldPersist` 假删除;否则去重后写入。 */
function persistValue<T>(
  opts: UsePersistedDraftOptions<T>,
  latestRaw: { current: string | null },
  holdRef: { current: string | null },
  writtenRef: { current: string | null },
): void {
  const { storageKey, value, serialize = JSON.stringify, shouldPersist, version = 1 } = opts;
  if (value === undefined) return;
  const storage = resolveStorage(opts.storage);
  const serialized = safely(() => serialize(value), null);
  latestRaw.current = serialized;
  if (!storage || serialized === null) return;
  if (serialized === holdRef.current) return;
  holdRef.current = null;
  if (shouldPersist && !safely(() => shouldPersist(value), true)) {
    safely(() => storage.removeItem(storageKey), undefined);
    writtenRef.current = null;
    return;
  }
  const payload = wrap(serialized, version);
  if (payload === writtenRef.current) return;
  writtenRef.current = payload;
  safely(() => storage.setItem(storageKey, payload), undefined);
}
