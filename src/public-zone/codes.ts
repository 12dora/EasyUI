/**
 * 外网模式的拒绝码(EasyFrame `public_zone` 守卫,答复体 `{ detail, code }`):
 * - 401 `public_login_required`:外网只认钉钉 H5 免登的会话;
 * - 401 `public_session_expired`:外网会话超过有效期,处理与 `public_login_required` 完全相同(钉钉内就地重新免登);
 * - 403 `remote_access_denied`:账号没有「外网访问」权限;
 * - 403 `public_zone_blocked`:该接口在外网不可用。
 *
 * 纯函数,不依赖 React;错误形状交给 `readErrorInfo`(平台请求错误、axios、FastAPI `detail`、`{ error: { code } }`……都认)。
 */
import { readErrorInfo } from "../errors/error-info";

export type PublicZoneCode = "public_login_required" | "public_session_expired" | "remote_access_denied" | "public_zone_blocked";

/** 外网状态页的三种画面。 */
export type PublicZoneStateKind = "open-in-dingtalk" | "remote-access-denied" | "unavailable-outside";

const CODE_STATUS: Readonly<Record<PublicZoneCode, number>> = {
  public_login_required: 401,
  public_session_expired: 401,
  remote_access_denied: 403,
  public_zone_blocked: 403,
};

const CODE_KIND: Readonly<Record<PublicZoneCode, PublicZoneStateKind>> = {
  public_login_required: "open-in-dingtalk",
  public_session_expired: "open-in-dingtalk",
  remote_access_denied: "remote-access-denied",
  public_zone_blocked: "unavailable-outside",
};

function isPublicZoneCode(value: string | null): value is PublicZoneCode {
  return value !== null && Object.prototype.hasOwnProperty.call(CODE_STATUS, value);
}

/**
 * 错误 → 外网拒绝码;不是外网拒绝返回 null。读 `code`(自身、`detail.code`、`response.data.code` 等层)与状态码:
 * 带了状态码时须与该码的状态一致(401 / 403),防止别的业务码撞名;错误对象没有状态码时只看 `code`。
 */
export function publicZoneCodeOf(error: unknown): PublicZoneCode | null {
  if (error === null || error === undefined) return null;
  const info = readErrorInfo(error);
  if (!isPublicZoneCode(info.code)) return null;
  return info.status === null || info.status === CODE_STATUS[info.code] ? info.code : null;
}

/** 拒绝码 → 状态页画面。 */
export function publicZoneStateKindOf(code: PublicZoneCode): PublicZoneStateKind {
  return CODE_KIND[code];
}
