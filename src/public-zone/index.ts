/**
 * `@easy-enterprise/ui/public-zone` — 外网访问 / 外网模式的前端半边(对应后端平台框架 EasyFrame 的公共区守卫)。
 *
 *   import { PublicZoneProvider, PublicZoneState, publicZoneCodeOf, usePublicZone } from "@easy-enterprise/ui/public-zone";
 *
 * 宿主接线见 `docs/enterprise.md` §6。不牵连 antd / next / dingtalk。
 */
export { PublicZoneProvider, usePublicZone, type PublicZone, type PublicZoneProviderProps } from "./context";
export { publicZoneCodeOf, publicZoneStateKindOf, type PublicZoneCode, type PublicZoneStateKind } from "./codes";
export { PUBLIC_ZONE_LABEL_CATALOG, type PublicZoneLabels } from "./labels";
export { PublicZoneState, type PublicZoneStateLabels, type PublicZoneStateProps } from "./state";
