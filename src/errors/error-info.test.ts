import { describe, expect, it } from "vitest";

import { isAbortError, isFrameworkCopy, isServerCopy, readErrorInfo } from "./error-info";

/** 宿主 PlatformRequestError 的等价物: (message, status, detail)。 */
class PlatformRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detail?: unknown,
  ) {
    super(message);
    this.name = "PlatformRequestError";
  }
}

describe("readErrorInfo — Error shapes", () => {
  it("reads PlatformRequestError(message, status, detail object)", () => {
    const info = readErrorInfo(
      new PlatformRequestError("请求失败", 409, { code: "LINE_CONFLICT", message: "明细行冲突", field: "lines" }),
    );
    expect(info).toEqual({
      kind: "http",
      status: 409,
      code: "LINE_CONFLICT",
      message: "明细行冲突",
      field: "lines",
      problems: [],
      requestId: null,
    });
  });

  it("reads PlatformRequestError with a string detail", () => {
    const info = readErrorInfo(new PlatformRequestError("请求失败", 403, "无权访问该客户"));
    expect(info).toMatchObject({ kind: "http", status: 403, code: null, message: "无权访问该客户" });
  });

  it("does not treat Error.message as server copy by default", () => {
    const info = readErrorInfo(new PlatformRequestError("客户已被合并", 404));
    expect(info).toMatchObject({ kind: "http", status: 404, message: null });
  });

  it("trusts Error.message when trustErrorMessage is set and a status exists", () => {
    const info = readErrorInfo(new PlatformRequestError("客户已被合并", 404), { trustErrorMessage: true });
    expect(info.message).toBe("客户已被合并");
  });

  it("reads statusCode / code / body / data on an Error", () => {
    const err = Object.assign(new Error("x"), { statusCode: 422, code: "invalid", body: { detail: "金额必须大于 0" } });
    expect(readErrorInfo(err)).toMatchObject({ status: 422, code: "invalid", message: "金额必须大于 0" });
    const viaData = Object.assign(new Error("x"), { data: { message: "来自 data", code: 4001 } });
    expect(readErrorInfo(viaData)).toMatchObject({ code: "4001", message: "来自 data" });
  });

  it("does not treat a plain app Error message as server text", () => {
    expect(readErrorInfo(new Error("boom"))).toEqual({
      kind: "unknown",
      status: null,
      code: null,
      message: null,
      field: null,
      problems: [],
      requestId: null,
    });
  });

  it("trusts Error.message with a named code but no status only when opted in", () => {
    const err = Object.assign(new Error("库存不足"), { code: "OUT_OF_STOCK" });
    expect(readErrorInfo(err)).toMatchObject({ code: "OUT_OF_STOCK", message: null });
    expect(readErrorInfo(err, { trustErrorMessage: true })).toMatchObject({ code: "OUT_OF_STOCK", message: "库存不足" });
  });

  it("never lets a numeric code make Error.message trusted", () => {
    const err = Object.assign(new Error("库存不足"), { code: 7 });
    expect(readErrorInfo(err, { trustErrorMessage: true })).toMatchObject({ code: null, message: null });
    const envelope = { code: 4001, data: undefined };
    expect(readErrorInfo(Object.assign(new Error("x"), { data: envelope }), { trustErrorMessage: true }).message).toBeNull();
  });
});

describe("readErrorInfo — host generic messages", () => {
  const generic = [
    "Request failed (404)",
    "Request failed (500)",
    "API error: 404 Not Found",
    "Request failed with status code 409",
    "Not Found",
    "Internal Server Error",
    "Bad Gateway",
    "Unprocessable Entity",
  ];

  it.each(generic)("never surfaces %j as server copy, even when trusted", (text) => {
    const err = new PlatformRequestError(text, 404);
    expect(readErrorInfo(err, { trustErrorMessage: true }).message).toBeNull();
    expect(readErrorInfo({ status: 404, title: text }).message).toBeNull();
  });

  it("still surfaces real server copy", () => {
    expect(readErrorInfo({ status: 404, title: "Not Found", detail: "客户不存在" }).message).toBe("客户不存在");
  });
});

describe("readErrorInfo — DOMException and browser error constants", () => {
  it("does not read DOMException.code (0 / 22) as a business code", () => {
    const denied = new DOMException("Write permission denied.", "NotAllowedError");
    expect(readErrorInfo(denied)).toMatchObject({ kind: "unknown", code: null, message: null });
    const quota = new DOMException("full", "QuotaExceededError");
    expect(readErrorInfo(quota, { trustErrorMessage: true })).toMatchObject({ code: null, message: null });
  });

  it("ignores numeric codes on Error-like layers but keeps string codes", () => {
    const geo = { name: "GeolocationPositionError", code: 1, message: "User denied Geolocation" };
    expect(readErrorInfo(geo).code).toBeNull();
    expect(readErrorInfo(Object.assign(new Error("x"), { code: 22 })).code).toBeNull();
    expect(readErrorInfo(Object.assign(new Error("x"), { code: "E_BUSY" })).code).toBe("E_BUSY");
  });

  it("still reads numeric codes from plain envelope layers", () => {
    expect(readErrorInfo({ status: 400, code: 40012, message: "输入有误" })).toMatchObject({ code: "40012", message: "输入有误" });
  });
});

describe("readErrorInfo — payload shapes", () => {
  it("reads axios-like { response: { status, data } }", () => {
    const err = Object.assign(new Error("Request failed with status code 409"), {
      code: "ERR_BAD_REQUEST",
      response: { status: 409, data: { code: "version_conflict", message: "数据已更新" } },
    });
    expect(readErrorInfo(err)).toMatchObject({
      kind: "http",
      status: 409,
      code: "version_conflict",
      message: "数据已更新",
    });
  });

  it("reads problem+json including errors[0]", () => {
    const info = readErrorInfo({
      type: "https://example.com/probs/validation",
      title: "校验失败",
      status: 422,
      detail: "客户名称不能为空",
      code: "VALIDATION",
      errors: [{ field: "name", code: "required", message: "必填" }],
    });
    expect(info).toMatchObject({
      status: 422,
      code: "VALIDATION",
      message: "客户名称不能为空",
      field: "name",
    });
  });

  it("falls back to problem title and errors[0] fields", () => {
    const info = readErrorInfo({ title: "校验失败", status: 422, errors: [{ field: "email", code: "bad_format" }] });
    expect(info).toMatchObject({ message: "校验失败", field: "email", code: "bad_format" });
  });

  it("reads FastAPI { detail: 'text' }", () => {
    const info = readErrorInfo({ status: 400, detail: "金额不能为负" });
    expect(info).toMatchObject({ kind: "http", status: 400, message: "金额不能为负", code: null });
  });

  it("reads FastAPI { detail: { code, message, field } }", () => {
    const info = readErrorInfo({ response: { status: 400, data: { detail: { code: "group_taken", message: "已被办理", field: "group" } } } });
    expect(info).toMatchObject({ status: 400, code: "group_taken", message: "已被办理", field: "group" });
  });

  it("reads the field of a FastAPI validation item but not its msg as copy by default", () => {
    const info = readErrorInfo({ status: 422, detail: [{ loc: ["body", "customer", "name"], msg: "field required", type: "missing" }] });
    expect(info).toMatchObject({ status: 422, field: "name", message: null });
    expect(readErrorInfo({ detail: [{ loc: ["body", "name"], msg: "客户名称不能为空" }] })).toMatchObject({ field: "name", message: null });
    expect(readErrorInfo({ status: 422, errors: [{ msg: "库存不足" }] }).message).toBe("库存不足");
    // 同一个对象无论嵌套还是当根传入, 读取结果一致
    const item = { loc: ["body", "name"], msg: "field required" };
    expect(readErrorInfo(item)).toEqual(readErrorInfo({ detail: [item] }));
    expect(readErrorInfo({ errors: [{ loc: ["body", "age"], msg: "x" }] })).toMatchObject({ field: "age", message: null });
  });

  it("skips numeric loc parts when deriving the field", () => {
    const info = readErrorInfo({ status: 422, detail: [{ loc: ["body", "lines", 0], msg: "bad" }] });
    expect(info.field).toBe("lines");
  });

  it("reads { error: { code, message } }", () => {
    const info = readErrorInfo({ error: { code: "RATE_LIMITED", message: "请求过于频繁" } });
    expect(info).toMatchObject({ kind: "unknown", code: "RATE_LIMITED", message: "请求过于频繁" });
  });

  it("parses JSON string bodies and ignores non-JSON text bodies", () => {
    const json = readErrorInfo({ status: 400, body: '{"code":"bad_input","message":"输入有误"}' });
    expect(json).toMatchObject({ code: "bad_input", message: "输入有误" });
    const html = readErrorInfo({ status: 502, body: "<html>Bad Gateway</html>" });
    expect(html).toMatchObject({ status: 502, message: null });
  });

  it("preserves code case and stringifies numeric codes", () => {
    expect(readErrorInfo({ status: 400, code: "LINE_CONFLICT" }).code).toBe("LINE_CONFLICT");
    expect(readErrorInfo({ status: 400, code: "binding_missing" }).code).toBe("binding_missing");
    expect(readErrorInfo({ status: 400, code: 40012 }).code).toBe("40012");
  });

  it("ignores generic library messages", () => {
    const err = Object.assign(new Error("Request failed with status code 500"), { status: 500 });
    expect(readErrorInfo(err).message).toBeNull();
  });
});

describe("readErrorInfo — Response-like and request ids", () => {
  it("reads status + x-request-id from Response headers", () => {
    const res = new Response("", { status: 503, headers: { "x-request-id": "req-1" } });
    expect(readErrorInfo(res)).toMatchObject({ kind: "http", status: 503, requestId: "req-1" });
  });

  it("reads headers from a response nested in an error", () => {
    const err = { response: { status: 500, headers: new Headers({ "X-Request-Id": "abc" }) } };
    expect(readErrorInfo(err).requestId).toBe("abc");
  });

  it("reads plain-object headers case-insensitively", () => {
    expect(readErrorInfo({ status: 500, headers: { "X-Request-ID": "p-9" } }).requestId).toBe("p-9");
  });

  it("reads requestId / request_id / traceId fields", () => {
    expect(readErrorInfo({ status: 500, requestId: "r1" }).requestId).toBe("r1");
    expect(readErrorInfo({ status: 500, data: { request_id: "r2" } }).requestId).toBe("r2");
    expect(readErrorInfo({ status: 500, detail: { traceId: "r3" } }).requestId).toBe("r3");
  });
});

describe("readErrorInfo — kinds", () => {
  it("maps DOMException AbortError to aborted", () => {
    const info = readErrorInfo(new DOMException("The user aborted a request.", "AbortError"));
    expect(info).toMatchObject({ kind: "aborted", status: null, code: null, message: null });
  });

  it("maps any name ending in TimeoutError to timeout", () => {
    class PlatformTimeoutError extends Error {
      override name = "PlatformTimeoutError";
    }
    expect(readErrorInfo(new PlatformTimeoutError("请求超时"))).toMatchObject({ kind: "timeout", code: null, message: null });
  });

  it("maps TimeoutError to timeout", () => {
    const info = readErrorInfo(new DOMException("signal timed out", "TimeoutError"));
    expect(info).toMatchObject({ kind: "timeout", code: null, message: null });
  });

  it("maps axios ECONNABORTED / ERR_CANCELED", () => {
    expect(readErrorInfo(Object.assign(new Error("timeout of 5000ms exceeded"), { code: "ECONNABORTED" })).kind).toBe("timeout");
    expect(readErrorInfo(Object.assign(new Error("canceled"), { code: "ERR_CANCELED" })).kind).toBe("aborted");
  });

  it("maps fetch TypeErrors to network", () => {
    for (const message of ["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed"]) {
      expect(readErrorInfo(new TypeError(message))).toMatchObject({ kind: "network", message: null });
    }
  });

  it("maps Node fetch failed with a transport cause to network and keeps the transport code", () => {
    const err = new TypeError("fetch failed", { cause: Object.assign(new Error("connect"), { code: "ECONNREFUSED" }) });
    expect(readErrorInfo(err)).toMatchObject({ kind: "network", code: "ECONNREFUSED" });
  });

  it("keeps 408 / 504 as http with the status", () => {
    expect(readErrorInfo({ status: 408 })).toMatchObject({ kind: "http", status: 408 });
    expect(readErrorInfo({ response: { status: 504 } })).toMatchObject({ kind: "http", status: 504 });
  });

  it("prefers the business code over the axios transport code", () => {
    const err = { code: "ERR_BAD_REQUEST", response: { status: 400, data: { code: "LINE_CONFLICT" } } };
    expect(readErrorInfo(err).code).toBe("LINE_CONFLICT");
  });
});

describe("readErrorInfo — safety", () => {
  it("returns an empty info for non-object values", () => {
    for (const value of [null, undefined, 42, "oops", true, Symbol("x")]) {
      expect(readErrorInfo(value)).toMatchObject({ kind: "unknown", status: null, code: null, message: null });
    }
  });

  it("survives cyclic references", () => {
    const a: Record<string, unknown> = { status: 500 };
    a.response = a;
    a.cause = { cause: a, code: "LOOP" };
    expect(readErrorInfo(a)).toMatchObject({ status: 500, code: "LOOP" });
  });

  it("is depth-guarded", () => {
    let deep: Record<string, unknown> = { code: "TOO_DEEP", status: 418 };
    for (let i = 0; i < 20; i += 1) deep = { response: deep };
    const info = readErrorInfo(deep);
    expect(info.code).toBeNull();
    expect(info.status).toBeNull();
  });

  it("never throws on hostile getters or proxies", () => {
    const hostile = new Proxy({}, { get: () => { throw new Error("nope"); } });
    expect(() => readErrorInfo(hostile)).not.toThrow();
    const getter = { get status(): number { throw new Error("nope"); }, code: "OK_CODE" };
    expect(readErrorInfo(getter).code).toBe("OK_CODE");
  });
});

describe("readErrorInfo — read hook", () => {
  it("merges the hook patch over the built-in result", () => {
    const err = new Error("boom");
    const info = readErrorInfo(err, {
      read: (cause, base) => ({ kind: cause === err ? "timeout" : base.kind, code: "CUSTOM", message: undefined }),
    });
    expect(info).toMatchObject({ kind: "timeout", code: "CUSTOM", message: null });
  });

  it("receives the built-in info and can read host-specific fields", () => {
    const err = { status: 400, detail: { hint: "请先绑定账号" } };
    const info = readErrorInfo(err, {
      read: (_cause, base) => ({ message: base.message ?? "请先绑定账号" }),
    });
    expect(info).toMatchObject({ status: 400, message: "请先绑定账号" });
  });

  it("ignores a throwing hook", () => {
    const info = readErrorInfo({ status: 404 }, { read: () => { throw new Error("bad hook"); } });
    expect(info).toMatchObject({ kind: "http", status: 404 });
  });
});

describe("isServerCopy / isFrameworkCopy", () => {
  it("accepts real strings and { message } objects, rejects framework phrases", () => {
    expect(isServerCopy("客户不存在")).toBe(true);
    expect(isServerCopy({ message: "已被办理", code: "x" })).toBe(true);
    expect(isServerCopy({ message: "Field required" })).toBe(false);
    expect(isServerCopy({ detail: "x" })).toBe(false);
  });

  it("rejects empty values, arrays and other types", () => {
    for (const value of ["", "  ", [], [{ message: "客户不存在" }], 404, null, undefined]) expect(isServerCopy(value)).toBe(false);
  });

  const phrases = [
    "Not Found", "Method Not Allowed", "Internal Server Error", "Bad Request", "Unauthorized", "Forbidden",
    "Unprocessable Entity", "Unprocessable Content", "Not authenticated", "Field required", "Request Entity Too Large",
    "Payload Too Large", "Too Many Requests", "Service Unavailable", "Bad Gateway", "Gateway Timeout", "Not Implemented", "Conflict",
  ];

  it.each(phrases)("treats %j as framework copy in any case, trimmed", (text) => {
    for (const variant of [text, text.toLowerCase(), text.toUpperCase(), `  ${text}. `]) {
      expect(isFrameworkCopy(variant)).toBe(true);
      expect(isServerCopy(variant)).toBe(false);
      expect(readErrorInfo({ status: 400, detail: variant }).message).toBeNull();
      expect(readErrorInfo({ status: 400, detail: { message: variant } }).message).toBeNull();
    }
  });

  it("keeps Chinese and longer English copy, and filters a trusted Error.message", () => {
    for (const text of ["客户不存在", "Customer not found", "Not Found in warehouse A"]) expect(isFrameworkCopy(text)).toBe(false);
    expect(readErrorInfo(new PlatformRequestError("Not authenticated", 401), { trustErrorMessage: true }).message).toBeNull();
  });
});

describe("readErrorInfo — isServerCopy override", () => {
  it("true forces a built-in rejected string to be copy", () => {
    const info = readErrorInfo({ status: 404, detail: "Not Found" }, { isServerCopy: (v) => (v === "Not Found" ? true : undefined) });
    expect(info.message).toBe("Not Found");
  });

  it("false drops a string the built-in rules would keep", () => {
    const reject = (v: unknown) => (typeof v === "string" && v.includes("teapot") ? false : undefined);
    expect(readErrorInfo({ status: 418, detail: "I'm a teapot" }, { isServerCopy: reject }).message).toBeNull();
    expect(readErrorInfo({ status: 400, detail: "客户不存在" }, { isServerCopy: reject }).message).toBe("客户不存在");
  });

  it("undefined (or a throwing hook) leaves the built-in decision", () => {
    expect(readErrorInfo({ status: 404, detail: "Not Found" }, { isServerCopy: () => undefined }).message).toBeNull();
    expect(readErrorInfo({ status: 400, detail: "客户不存在" }, { isServerCopy: () => undefined }).message).toBe("客户不存在");
    expect(readErrorInfo({ status: 400, detail: "客户不存在" }, { isServerCopy: () => { throw new Error("bad hook"); } }).message).toBe("客户不存在");
  });

  it("applies to a trusted Error.message and lets a validation msg through when true", () => {
    const err = new PlatformRequestError("库存不足", 409);
    expect(readErrorInfo(err, { trustErrorMessage: true, isServerCopy: () => false }).message).toBeNull();
    const info = readErrorInfo({ status: 422, detail: [{ loc: ["body", "name"], msg: "x" }] }, { isServerCopy: () => true });
    expect(info).toMatchObject({ field: "name", message: "x" });
  });
});

describe("isAbortError", () => {
  it("detects abort across names, codes and cause chains", () => {
    expect(isAbortError(new DOMException("x", "AbortError"))).toBe(true);
    expect(isAbortError(Object.assign(new Error("x"), { code: "ABORT_ERR" }))).toBe(true);
    expect(isAbortError(new Error("wrapped", { cause: new DOMException("x", "AbortError") }))).toBe(true);
  });

  it("is false for other errors and values", () => {
    expect(isAbortError(new Error("boom"))).toBe(false);
    expect(isAbortError(new DOMException("x", "TimeoutError"))).toBe(false);
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError("AbortError")).toBe(false);
  });
});
