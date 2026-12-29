import {
  defaultScopeForCode,
  isGrantable,
  isHighRisk,
  type CatalogGroupNode,
} from "./grants";
import type { LocalAccountsPermissionCatalogItem, LocalGrant } from "./types";

/** 单项在当前操作者下是否可勾选(基线/不可授予/高危越权都不可选)。 */
export function isToggleable(
  item: LocalAccountsPermissionCatalogItem,
  baselineSet: ReadonlySet<string>,
  isLocalSuperadmin: boolean,
): boolean {
  if (baselineSet.has(item.code)) return false;
  if (!isGrantable(item)) return false;
  if (isHighRisk(item) && !isLocalSuperadmin) return false;
  return true;
}

/** 子树内全部目录项(含嵌套组)。 */
export function collectSubtreeItems(node: CatalogGroupNode): LocalAccountsPermissionCatalogItem[] {
  const items = [...node.items];
  for (const child of node.children) items.push(...collectSubtreeItems(child));
  return items;
}

/** 组头是否标「默认拥有」:子树含基线权限,且祖先组头还没标过(只标最外一层)。 */
export function shouldShowGroupBaselineHint(
  items: readonly LocalAccountsPermissionCatalogItem[],
  baselineSet: ReadonlySet<string>,
  ancestorAlreadyShows: boolean,
): boolean {
  if (ancestorAlreadyShows) return false;
  return items.some((item) => baselineSet.has(item.code));
}

/**
 * 「从已有账号复制」导入时的白名单式过滤(fail-closed):只放行当前目录中可授予、
 * 且操作者有权持有的代码——目录未加载/加载失败时白名单为空,导入结果为空而不是
 * 照单全收;作用域不合法时回退到默认作用域。
 */
export function filterImportedGrants(
  grants: readonly LocalGrant[],
  catalog: readonly LocalAccountsPermissionCatalogItem[],
  isLocalSuperadmin: boolean,
): LocalGrant[] {
  const allowed = new Map(catalog.filter((item) => isGrantable(item)).map((item) => [item.code, item]));
  const filtered: LocalGrant[] = [];
  for (const grant of grants) {
    const item = allowed.get(grant.code);
    if (!item) continue;
    if (isHighRisk(item) && !isLocalSuperadmin) continue;
    const scopes = item.grantableScopes ?? [];
    const scope = scopes.includes(grant.scope) ? grant.scope : defaultScopeForCode(item);
    if (!scope) continue;
    filtered.push({ code: grant.code, scope });
  }
  return filtered;
}
