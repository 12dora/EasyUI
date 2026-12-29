/** 计数角标的缺省上限:超过即显示「99+」(导航角标、底栏角标同一口径)。 */
export const BADGE_COUNT_MAX = 99;

/**
 * 计数角标文字:`count > max` → `"${max}+"`,否则整数本身;`count <= 0` 或非有限数返回 `""`(= 不画角标)。
 * `max` 向下取整,至少 1;传 `Infinity` 不封顶。读屏文案(`badgeLabel`)照写真实数字,不用这个。
 */
export function formatBadgeCount(count: number, max: number = BADGE_COUNT_MAX): string {
  if (!Number.isFinite(count) || count <= 0) return "";
  const value = Math.trunc(count);
  if (value <= 0) return "";
  const limit = Number.isFinite(max) ? Math.max(1, Math.floor(max)) : Number.POSITIVE_INFINITY;
  return value > limit ? `${limit}+` : String(value);
}
