/**
 * 快照 × 实时身份的对账规则,以及「画面上是否有差别」的判定。纯函数,不碰 React 与存储。
 */

import type { EnterpriseAccountPreferenceKey, EnterpriseAccountPreferences, EnterpriseShellSessionIdentity } from "./types";

/** 随身份走的账户偏好键(表格行高、表单行距、个人外观三项、万/亿换算、重量换算)。 */
const PREFERENCE_KEYS: readonly EnterpriseAccountPreferenceKey[] = ["tableDensity", "rowSpacing", "theme", "accent", "colorScheme", "amountScale", "weightScale"];

/** 取出给了值的偏好键(外观三项可省略:没给就不出现,免得 `undefined` 盖掉另一边的值)。 */
function definedPreferences(source: Partial<EnterpriseAccountPreferences>): Partial<EnterpriseAccountPreferences> {
  const picked: Record<string, unknown> = {};
  for (const key of PREFERENCE_KEYS) if (source[key] !== undefined) picked[key] = source[key];
  return picked as Partial<EnterpriseAccountPreferences>;
}

/**
 * 换了账号(或没有快照)整份替换;同一账号取实时身份,但在 `/auth/session` 落地之前沿用快照里的
 * 权限申请地址与账户偏好(含个人外观) —— 否则申请按钮会闪没再出现、宽松档每次重载先闪一帧紧凑。
 *
 * `sessionSettled` 关掉沿用:`/auth/session` 已答复,它的答案(null 也算)就是权威;
 * 不然一个已取消配置的地址会被快照在每次同标签重载时再送回来。
 */
export function reconcileShellIdentity<I extends EnterpriseShellSessionIdentity>(cached: I | null, fresh: I, sessionSettled = false): I {
  if (!cached || cached.accountId !== fresh.accountId || sessionSettled) return fresh;
  const carried = definedPreferences(cached);
  if (fresh.permissionRequestUrl !== null || cached.permissionRequestUrl === null) return { ...fresh, ...carried };
  return { ...fresh, ...carried, permissionRequestUrl: cached.permissionRequestUrl };
}

/**
 * 把 `/auth/session` 的答复补进身份。外观三项与万/亿换算只在答复带了时覆盖(老后端 / 未映射这几项的适配器不带,
 * 身份里已有的值保留)。
 */
export function withSettledSession<I extends EnterpriseShellSessionIdentity>(identity: I, settled: Pick<I, "permissionRequestUrl" | EnterpriseAccountPreferenceKey>): I {
  return { ...identity, ...definedPreferences(settled), permissionRequestUrl: settled.permissionRequestUrl, tableDensity: settled.tableDensity, rowSpacing: settled.rowSpacing };
}

function sameSet(left: ReadonlySet<unknown>, right: ReadonlySet<unknown>): boolean {
  if (left.size !== right.size) return false;
  for (const value of left) if (!right.has(value)) return false;
  return true;
}

function sameArray(left: readonly unknown[], right: readonly unknown[]): boolean {
  return left.length === right.length && left.every((value, index) => sameValue(value, right[index]));
}

function sameRecord(left: Record<string, unknown>, right: Record<string, unknown>): boolean {
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  return keys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && sameValue(left[key], right[key]));
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

/** 两个对象按种类比较:种类不同(一个是 Set / 数组,另一个不是)直接不等。 */
function sameObject(left: object, right: object): boolean {
  if (left instanceof Set || right instanceof Set) return left instanceof Set && right instanceof Set && sameSet(left, right);
  if (Array.isArray(left) || Array.isArray(right)) return Array.isArray(left) && Array.isArray(right) && sameArray(left, right);
  return sameRecord(left as Record<string, unknown>, right as Record<string, unknown>);
}

/** 结构相等:原始值、`Set`(无序)、数组(有序)、普通对象逐键比较。 */
export function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  return isObject(left) && isObject(right) && sameObject(left, right);
}

/** 两份身份在画面上无从区分:对账后据此决定要不要重画(例行复查不该把整棵树重画一遍)。 */
export function sameShellIdentity<I extends EnterpriseShellSessionIdentity>(left: I, right: I): boolean {
  return sameValue(left, right);
}

/** 快照缺省序列化:顶层 `Set` 字段转成数组(JSON 无法表达 `Set`)。 */
export function serializeShellIdentity(identity: object): Record<string, unknown> {
  const entries = Object.entries(identity).map(([key, value]) => [key, value instanceof Set ? [...value] : value] as const);
  return Object.fromEntries(entries);
}
