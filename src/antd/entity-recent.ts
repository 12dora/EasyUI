/**
 * EntityPicker 的「最近使用」存储(MRU):纯函数、无 React,可单测、可在服务端导入。
 *
 * 存的是整条记录(而不只是 id):空查询时要直接列出最近选过的客户 / 人员 / 产品,
 * 不能为了显示名字再逐个回查接口。记录须可 JSON 序列化,调用方只放展示需要的字段。
 *
 * 存储一律包在 try/catch 里:Safari 隐私模式、钉钉内置浏览器禁用存储、配额已满、
 * 数据被别的版本写坏 —— 都只当作「没有最近使用」,绝不让选择器崩溃。
 *
 * 注意:最近使用的记录**不会**再经过 `load` 校验 —— 已删除 / 停用的记录仍会出现在列表里,
 * 直到被挤出。记录结构改版时请给 `parse` 做校验(返回 null 即丢弃),或在 `storageKey` 里带版本号。
 */

/** 默认最多保留几条。 */
export const ENTITY_RECENT_DEFAULT_MAX = 8;

export type EntityRecentStorage = Pick<Storage, "getItem" | "setItem">;

export interface EntityRecentOptions<T extends { id: string } = { id: string }> {
  /** 存储键,按业务区分(如 `app.recent.customers`);不同租户 / 用户请自行拼进键里。 */
  storageKey: string;
  /** 最多几条,默认 8。 */
  max?: number;
  /** 默认 `localStorage`;测试或宿主自有存储可替换。 */
  storage?: EntityRecentStorage;
  /**
   * 校验并还原一条存储的记录;返回 null(或抛错)即丢弃。默认只要求 `id` 是字符串。
   * 宿主改了记录结构(例如 getLabel 依赖新字段)时用它挡住旧数据。
   */
  parse?(raw: unknown): T | null;
}

function defaultStorage(): EntityRecentStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    // 某些 WebView 里仅仅读取 localStorage 属性就会抛 SecurityError。
    return null;
  }
}

function storageOf<T extends { id: string }>(options: EntityRecentOptions<T>): EntityRecentStorage | null {
  return options.storage ?? defaultStorage();
}

function limitOf<T extends { id: string }>(options: EntityRecentOptions<T>): number {
  const max = options.max ?? ENTITY_RECENT_DEFAULT_MAX;
  return Number.isFinite(max) && max > 0 ? Math.floor(max) : 0;
}

function hasId(value: unknown): value is { id: string } {
  return typeof value === "object" && value !== null && typeof (value as { id?: unknown }).id === "string";
}

/** 逐条校验:parse 抛错 / 返回 null / 结果没有字符串 id 的都丢弃。 */
function parseEntries<T extends { id: string }>(entries: readonly unknown[], parse: EntityRecentOptions<T>["parse"]): T[] {
  const out: T[] = [];
  for (const raw of entries) {
    const item = parseOne(raw, parse);
    if (item) out.push(item);
  }
  return out;
}

function parseOne<T extends { id: string }>(raw: unknown, parse: EntityRecentOptions<T>["parse"]): T | null {
  if (!parse) return hasId(raw) ? (raw as T) : null;
  try {
    const item = parse(raw);
    return hasId(item) ? item : null;
  } catch {
    return null;
  }
}

/** 按 id 去重,保留第一次出现的那条(即最近的)。 */
export function dedupeById<T extends { id: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

/** 读出最近使用(最近的在前);存储不可用 / 内容损坏时返回空数组。 */
export function readEntityRecent<T extends { id: string }>(options: EntityRecentOptions<T>): T[] {
  const storage = storageOf(options);
  if (!storage) return [];
  try {
    const raw = storage.getItem(options.storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return dedupeById(parseEntries(parsed, options.parse)).slice(0, limitOf(options));
  } catch {
    return [];
  }
}

/** 把刚选中的记录放到最前(去重、截断)并写回;返回写入后的列表。写入失败也返回新列表。 */
export function pushEntityRecent<T extends { id: string }>(options: EntityRecentOptions<T>, picked: readonly T[]): T[] {
  const next = dedupeById([...picked, ...readEntityRecent(options)]).slice(0, limitOf(options));
  const storage = storageOf(options);
  if (!storage) return next;
  try {
    storage.setItem(options.storageKey, JSON.stringify(next));
  } catch {
    // 配额已满 / 存储被禁用:本次只在内存里生效。
  }
  return next;
}
