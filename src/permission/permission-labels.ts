/**
 * 权限守卫的默认文案(纯数据, 服务端也可 import)。
 * 宿主经 `PermissionProvider` 的 `labels` / `locale` 覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface PermissionLabels {
  /** 服务端判为不可用(`{ allowed: false }`)却没给原因时的兜底原因。 */
  actionDenied: string;
}

export const PERMISSION_LABEL_CATALOG: BilingualLabels<PermissionLabels> = {
  name: "permission",
  "zh-CN": { actionDenied: "当前不可用" },
  en: { actionDenied: "Unavailable" },
};
