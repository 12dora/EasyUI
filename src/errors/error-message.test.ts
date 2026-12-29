import { afterEach, describe, expect, it } from "vitest";

import { toast, toastBus } from "../toast";
import { createErrorMessages, errorMessageOf, toastError, type ErrorCopy } from "./error-message";

afterEach(() => toast.clear());

const COPY: ErrorCopy = {
  fallback: "操作失败,请稍后重试",
  known: { LINE_CONFLICT: "明细行冲突" },
  status: { 401: "登录已过期", 403: "无权限", 404: "记录不存在", 500: "服务异常" },
  network: "网络连接失败",
  timeout: "请求超时",
};

const http = (status: number, extra: Record<string, unknown> = {}) => ({ status, ...extra });

describe("errorMessageOf — priority", () => {
  it("known[code] beats status copy and server message", () => {
    const err = http(404, { code: "LINE_CONFLICT", detail: "服务端文案" });
    expect(errorMessageOf(err, COPY)).toBe("明细行冲突");
  });

  it("matches known codes case-insensitively after the exact lookup", () => {
    expect(errorMessageOf(http(409, { code: "line_conflict" }), COPY)).toBe("明细行冲突");
    const copy = { ...COPY, known: { line_conflict: "小写", LINE_CONFLICT: "大写" } };
    expect(errorMessageOf(http(409, { code: "LINE_CONFLICT" }), copy)).toBe("大写");
  });

  it("does not resolve prototype keys as codes", () => {
    expect(errorMessageOf(http(400, { code: "constructor" }), { fallback: "兜底", known: {} })).toBe("兜底");
  });

  it("status copy beats server message", () => {
    expect(errorMessageOf(http(403, { detail: "服务端文案" }), COPY)).toBe("无权限");
  });

  it("falls back from unknown 5xx to the 500 copy, but exact 5xx wins", () => {
    expect(errorMessageOf(http(502), COPY)).toBe("服务异常");
    expect(errorMessageOf(http(503), { ...COPY, status: { 500: "服务异常", 503: "维护中" } })).toBe("维护中");
    expect(errorMessageOf(http(422), { ...COPY, status: { 500: "服务异常" } })).toBe("操作失败,请稍后重试");
  });

  it("server message beats network / timeout / fallback", () => {
    expect(errorMessageOf(http(422, { detail: "金额必须大于 0" }), COPY)).toBe("金额必须大于 0");
  });

  it("never shows framework English or a validation list as server copy", () => {
    const list = http(422, { detail: [{ loc: ["body", "amount"], msg: "field required", type: "missing" }] });
    expect(errorMessageOf(list, COPY)).toBe(COPY.fallback);
    expect(errorMessageOf(http(400, { detail: "Not authenticated" }), COPY)).toBe(COPY.fallback);
    expect(errorMessageOf(http(413, { detail: "Request Entity Too Large" }), COPY)).toBe(COPY.fallback);
  });

  it("forwards the isServerCopy override to the reader", () => {
    const allow = { ...COPY, isServerCopy: (v: unknown) => (v === "Not authenticated" ? true : undefined) };
    expect(errorMessageOf(http(400, { detail: "Not authenticated" }), allow)).toBe("Not authenticated");
    const deny = { ...COPY, isServerCopy: () => false };
    expect(errorMessageOf(http(422, { detail: "金额必须大于 0" }), deny)).toBe(COPY.fallback);
  });

  it("network and timeout copy apply to those kinds", () => {
    expect(errorMessageOf(new TypeError("Failed to fetch"), COPY)).toBe("网络连接失败");
    expect(errorMessageOf(new DOMException("t", "TimeoutError"), COPY)).toBe("请求超时");
  });

  it("uses timeout copy for 408 / 504 without a status copy, status copy still wins", () => {
    expect(errorMessageOf(http(504), COPY)).toBe("请求超时");
    expect(errorMessageOf(http(408), COPY)).toBe("请求超时");
    expect(errorMessageOf(http(504), { ...COPY, status: { 504: "网关超时" } })).toBe("网关超时");
  });

  it("falls back when nothing matches or the specific copy is missing", () => {
    expect(errorMessageOf(new Error("boom"), COPY)).toBe(COPY.fallback);
    expect(errorMessageOf(null, COPY)).toBe(COPY.fallback);
    expect(errorMessageOf(new TypeError("Failed to fetch"), { fallback: "兜底" })).toBe("兜底");
  });

  it("ignores blank copy entries", () => {
    expect(errorMessageOf(http(404), { fallback: "兜底", status: { 404: " " } })).toBe("兜底");
  });

  it("returns an empty string for aborted requests", () => {
    expect(errorMessageOf(new DOMException("x", "AbortError"), COPY)).toBe("");
  });
});

describe("errorMessageOf — serverMessage policy", () => {
  const client = http(400, { detail: "金额不能为负" });
  const server = http(500, { detail: "NullPointerException at X" });
  const copy = (serverMessage?: ErrorCopy["serverMessage"]): ErrorCopy => ({ fallback: "兜底", serverMessage });

  it('defaults to "4xx": shows 4xx messages, hides 5xx internals', () => {
    expect(errorMessageOf(client, copy())).toBe("金额不能为负");
    expect(errorMessageOf(server, copy())).toBe("兜底");
  });

  it('"4xx" also shows business messages that carry no status', () => {
    expect(errorMessageOf({ error: { code: "X", message: "业务提示" } }, copy("4xx"))).toBe("业务提示");
  });

  it('"never" always uses fallback', () => {
    expect(errorMessageOf(client, copy("never"))).toBe("兜底");
  });

  it('"always" shows 5xx messages too', () => {
    expect(errorMessageOf(server, copy("always"))).toBe("NullPointerException at X");
  });
});

describe("createErrorMessages", () => {
  const messageOf = createErrorMessages(COPY);

  it("uses the base copy without overrides", () => {
    expect(messageOf(http(404))).toBe("记录不存在");
  });

  it("merges known / status maps with the override winning", () => {
    expect(messageOf(http(409, { code: "LINE_CONFLICT" }), { known: { LINE_CONFLICT: "本页:行冲突" } })).toBe("本页:行冲突");
    expect(messageOf(http(409, { code: "LINE_CONFLICT" }), { known: { OTHER: "x" } })).toBe("明细行冲突");
    expect(messageOf(http(404), { status: { 404: "客户不存在" } })).toBe("客户不存在");
    expect(messageOf(http(403), { status: { 404: "客户不存在" } })).toBe("无权限");
  });

  it("overrides scalar fields only when defined", () => {
    expect(messageOf(new Error("x"), { fallback: "页面兜底" })).toBe("页面兜底");
    expect(messageOf(new Error("x"), { fallback: undefined })).toBe(COPY.fallback);
    expect(messageOf(http(500, { detail: "d" }), { serverMessage: "always", status: {} })).toBe("服务异常");
  });

  it("does not mutate the base copy", () => {
    messageOf(http(404), { known: { Z: "z" }, status: { 404: "改" } });
    expect(COPY.known).toEqual({ LINE_CONFLICT: "明细行冲突" });
    expect(COPY.status?.[404]).toBe("记录不存在");
  });
});

describe("toastError", () => {
  it("pushes an error toast with the resolved message and a code-based id", () => {
    const id = toastError(http(409, { code: "LINE_CONFLICT" }), COPY);
    expect(id).toBe("error:LINE_CONFLICT");
    expect(toastBus.getSnapshot()).toMatchObject([{ id: "error:LINE_CONFLICT", variant: "error", message: "明细行冲突" }]);
  });

  it("falls back to status then kind for the id", () => {
    expect(toastError(http(404), COPY)).toBe("error:404");
    expect(toastError(new TypeError("Failed to fetch"), COPY)).toBe("error:network");
    expect(toastError(new Error("boom"), COPY)).toBe("error:unknown");
  });

  it("dedupes the same failure into one toast", () => {
    toastError(http(404), COPY);
    toastError(http(404), COPY);
    expect(toastBus.getSnapshot()).toHaveLength(1);
  });

  it("returns null and shows nothing for aborted requests", () => {
    expect(toastError(new DOMException("x", "AbortError"), COPY)).toBeNull();
    expect(toastBus.getSnapshot()).toHaveLength(0);
  });

  it("appends the request id only when a label is given and an id exists", () => {
    const err = http(500, { requestId: "req-42" });
    toastError(err, COPY, { requestIdLabel: "请求号" });
    expect(toastBus.getSnapshot()[0]?.message).toBe("服务异常（请求号 req-42）");
    toast.clear();
    toastError(err, COPY, { requestIdLabel: "Request ID", locale: "en-US" });
    expect(toastBus.getSnapshot()[0]?.message).toBe("服务异常 (Request ID req-42)");
    expect(toastBus.getSnapshot()[0]).not.toHaveProperty("locale");
    toast.clear();
    toastError(err, COPY);
    expect(toastBus.getSnapshot()[0]?.message).toBe("服务异常");
    toast.clear();
    toastError(http(500), COPY, { requestIdLabel: "请求号" });
    expect(toastBus.getSnapshot()[0]?.message).toBe("服务异常");
  });

  it("lets options override id and duration and does not leak requestIdLabel", () => {
    const id = toastError(http(404), COPY, { id: "customer-load", duration: 0, requestIdLabel: "请求号" });
    expect(id).toBe("customer-load");
    const item = toastBus.getSnapshot()[0];
    expect(item).toMatchObject({ id: "customer-load", duration: 0 });
    expect(item).not.toHaveProperty("requestIdLabel");
  });

  it("formatRequestId customises the suffix and works without a label", () => {
    const err = http(500, { requestId: "req-42" });
    toastError(err, COPY, { formatRequestId: (m, id) => `${m} (#${id})` });
    expect(toastBus.getSnapshot()[0]?.message).toBe("服务异常 (#req-42)");
    toast.clear();
    toastError(http(500), COPY, { formatRequestId: (m, id) => `${m} (#${id})` });
    expect(toastBus.getSnapshot()[0]?.message).toBe("服务异常");
    toast.clear();
    toastError(err, COPY, { requestIdLabel: "请求号", formatRequestId: (m, id) => `${m}/${id}` });
    expect(toastBus.getSnapshot()[0]).toMatchObject({ message: "服务异常/req-42" });
    expect(toastBus.getSnapshot()[0]).not.toHaveProperty("formatRequestId");
  });

  it("uses the default 15s error duration", () => {
    toastError(http(404), COPY);
    expect(toastBus.getSnapshot()[0]?.duration).toBe(15000);
  });
});

describe("errorMessageOf — host Error messages and hooks", () => {
  class PlatformRequestError extends Error {
    constructor(message: string, readonly status: number) {
      super(message);
    }
  }
  const copy: ErrorCopy = { fallback: "兜底" };

  it("never shows host-made English messages for 4xx (no status copy)", () => {
    expect(errorMessageOf(new PlatformRequestError("Request failed (404)", 404), copy)).toBe("兜底");
    expect(errorMessageOf(new PlatformRequestError("API error: 404 Not Found", 404), copy)).toBe("兜底");
    expect(errorMessageOf(new PlatformRequestError("Request failed (404)", 404), { ...copy, trustErrorMessage: true })).toBe("兜底");
  });

  it("shows Error.message only when trustErrorMessage is set", () => {
    const err = new PlatformRequestError("客户已被合并", 409);
    expect(errorMessageOf(err, copy)).toBe("兜底");
    expect(errorMessageOf(err, { ...copy, trustErrorMessage: true })).toBe("客户已被合并");
  });

  it("does not show a DOMException message or id", () => {
    const denied = new DOMException("Write permission denied.", "NotAllowedError");
    expect(errorMessageOf(denied, copy)).toBe("兜底");
    expect(toastError(denied, copy)).toBe("error:unknown");
    expect(toastBus.getSnapshot()[0]?.message).toBe("兜底");
  });

  it("applies the read hook in errorMessageOf and toastError", () => {
    class PlatformTimeoutError extends Error {}
    const withHook: ErrorCopy = {
      ...copy,
      timeout: "请求超时",
      read: (cause) => (cause instanceof PlatformTimeoutError ? { kind: "timeout" } : {}),
    };
    expect(errorMessageOf(new PlatformTimeoutError("x"), withHook)).toBe("请求超时");
    expect(toastError(new PlatformTimeoutError("x"), withHook)).toBe("error:timeout");
    expect(toastBus.getSnapshot()[0]?.message).toBe("请求超时");
  });

  it("createErrorMessages lets overrides set trustErrorMessage / read", () => {
    const messageOf = createErrorMessages(copy);
    const err = new PlatformRequestError("客户已被合并", 409);
    expect(messageOf(err)).toBe("兜底");
    expect(messageOf(err, { trustErrorMessage: true })).toBe("客户已被合并");
  });
});
