/**
 * 列工厂(`searchColumn` / `filterColumn` / `entityColumn` / `dateRangeColumn`)的表头部件缓存。
 *
 * 宿主常在每次渲染里重建列:每次都给 antd 一份新的 `filteredValue` 数组,antd 的筛选下拉就把
 * 漏斗里没提交的勾选重置成新数组的值,表头图标 / 下拉也跟着整份重建。这里按「槽位」(工厂 + 列 key + testId)
 * 加签名(参数与查询切片的值)认条目,同一个键下再按依赖(宿主传入的对象 / 函数,按引用比)区分:
 * 两张表用同一个缺省槽位时,取值不同就落在不同的键上、回调不同就是同一键下的不同条目,互不挤掉。
 * 签名 + 依赖必须覆盖构造部件用到的全部输入,命中时才与重建结果等价。
 */

interface Entry {
  deps: readonly unknown[];
  value: unknown;
}

/** 键(槽位 + 签名)的上限:超了先丢最久没用的;只是少一次命中,不影响正确性,也限住卸载后留下的回调。 */
const MAX_KEYS = 256;
/** 同一个键下按依赖区分的条目上限(同屏几张表共用一个缺省槽位)。 */
const MAX_PER_KEY = 4;
const cache = new Map<string, Entry[]>();

function sameDeps(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((item, index) => Object.is(item, b[index]));
}

/** 写回并移到最近使用的一端(Map 按插入顺序迭代)。 */
function remember(key: string, entries: Entry[]): void {
  cache.delete(key);
  if (cache.size >= MAX_KEYS) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  cache.set(key, entries);
}

/** 签名与依赖都没变时交回上一次 `build` 的结果,否则重建并记住。 */
export function memoHeader<V>(slot: string, signature: string, deps: readonly unknown[], build: () => V): V {
  const key = `${slot}\u0000${signature}`;
  const entries = cache.get(key) ?? [];
  const hit = entries.find((entry) => sameDeps(entry.deps, deps));
  if (hit) {
    remember(key, entries);
    return hit.value as V;
  }
  const value = build();
  remember(key, [{ deps, value }, ...entries].slice(0, MAX_PER_KEY));
  return value;
}

/** 宿主传入的配置对象 → 依赖数组(键名 + 值,按键名排序):内联字面量只要字段引用都没变也算没变。 */
export function shallowDeps(value: object | undefined): unknown[] {
  if (!value) return [undefined];
  const record = value as Record<string, unknown>;
  return Object.keys(record)
    .sort()
    .flatMap((key) => [key, record[key]]);
}

/** 纯数据参数(文案、选项、取值)→ 签名片段。 */
export function signatureOf(...parts: readonly unknown[]): string {
  return JSON.stringify(parts);
}

/**
 * 原生筛选(`filters`)的受控值。antd 收集筛选状态时对它 `.map(String)`,每次得到一个新数组,打开的漏斗
 * 见引用变了就把没提交的勾选重置掉。取值本来就是字符串:这份数组的 `map(String)` 交回它自己,
 * 随表头部件缓存一起稳定(其余 `map` 照常)。
 */
export function stableStringValues(values: readonly string[]): string[] {
  const list = [...values];
  const map = <U>(fn: (value: string, index: number, array: string[]) => U, thisArg?: unknown): U[] =>
    (fn as unknown) === String ? (list as unknown as U[]) : (Array.prototype.map.call(list, fn, thisArg) as U[]);
  Object.defineProperty(list, "map", { value: map, configurable: true, writable: true });
  return list;
}
