import { describe, expect, it } from "vitest";

import { publicZoneCodeOf, publicZoneStateKindOf } from "./codes";

class PlatformRequestError extends Error {
  constructor(message: string, readonly status: number, readonly detail: unknown) {
    super(message);
  }
}

describe("publicZoneCodeOf", () => {
  it("读平台请求错误的 detail.code(EasyFrame 答复体 { detail, code })", () => {
    const body = { detail: "未开通外网访问", code: "remote_access_denied" };
    expect(publicZoneCodeOf(new PlatformRequestError("403", 403, body))).toBe("remote_access_denied");
    expect(publicZoneCodeOf(new PlatformRequestError("401", 401, { detail: "外网仅支持从钉钉打开", code: "public_login_required" }))).toBe("public_login_required");
  });

  it("public_session_expired:401 认,状态码对不上(403)不认", () => {
    expect(publicZoneCodeOf(new PlatformRequestError("401", 401, { detail: "外网会话已过期", code: "public_session_expired" }))).toBe("public_session_expired");
    expect(publicZoneCodeOf({ code: "public_session_expired" })).toBe("public_session_expired");
    expect(publicZoneCodeOf({ status: 403, code: "public_session_expired" })).toBeNull();
  });

  it("读自身 code、axios response.data、FastAPI detail 对象", () => {
    expect(publicZoneCodeOf({ status: 403, code: "public_zone_blocked" })).toBe("public_zone_blocked");
    expect(publicZoneCodeOf({ response: { status: 403, data: { code: "remote_access_denied" } } })).toBe("remote_access_denied");
    expect(publicZoneCodeOf({ status: 403, detail: { code: "public_zone_blocked" } })).toBe("public_zone_blocked");
  });

  it("没有状态码时只看 code;状态码对不上时不认(别的业务码撞名)", () => {
    expect(publicZoneCodeOf({ code: "public_zone_blocked" })).toBe("public_zone_blocked");
    expect(publicZoneCodeOf({ status: 401, code: "remote_access_denied" })).toBeNull();
    expect(publicZoneCodeOf({ status: 403, code: "public_login_required" })).toBeNull();
  });

  it("不是外网拒绝返回 null", () => {
    expect(publicZoneCodeOf(null)).toBeNull();
    expect(publicZoneCodeOf(undefined)).toBeNull();
    expect(publicZoneCodeOf(new TypeError("Failed to fetch"))).toBeNull();
    expect(publicZoneCodeOf({ status: 401 })).toBeNull();
    expect(publicZoneCodeOf({ status: 403, code: "forbidden" })).toBeNull();
    expect(publicZoneCodeOf("public_zone_blocked")).toBeNull();
  });
});

describe("publicZoneStateKindOf", () => {
  it("码 → 状态页画面", () => {
    expect(publicZoneStateKindOf("public_login_required")).toBe("open-in-dingtalk");
    expect(publicZoneStateKindOf("public_session_expired")).toBe("open-in-dingtalk");
    expect(publicZoneStateKindOf("remote_access_denied")).toBe("remote-access-denied");
    expect(publicZoneStateKindOf("public_zone_blocked")).toBe("unavailable-outside");
  });
});
