/**
 * 用户风险:同一个循环报错刷爆上报接口、或者上报函数自己抛错拖垮页面。
 * 这里锁住纯逻辑:UA 识别、错误归一化、去重/限流状态机、beacon 回落。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MESSAGE_LIMIT,
  STACK_LIMIT,
  COMPONENT_STACK_LIMIT,
  createBeaconSink,
  createRateGate,
  detectWebView,
  isFrameworkControlError,
  normalizeError,
  reportFingerprint,
  truncateText,
  type ErrorReport,
} from "./report";

const sampleReport: ErrorReport = {
  name: "Error",
  message: "boom",
  source: "manual",
  page: "/orders",
  appVersion: "1.0.0",
  userAgent: "ua",
  webView: "browser",
  occurredAt: "2026-01-01T00:00:00.000Z",
};

describe("detectWebView", () => {
  it.each([
    ["Mozilla/5.0 (iPhone) AliApp(DingTalk/7.0.0)", "dingtalk"],
    ["Mozilla/5.0 MicroMessenger/8.0 NetType/WIFI", "wechat"],
    ["Mozilla/5.0 Lark/7.1.0", "feishu"],
    ["Mozilla/5.0 Feishu/7.1.0", "feishu"],
    ["Mozilla/5.0 (Macintosh) Chrome/120", "browser"],
    ["", "browser"],
  ])("%s → %s", (ua, expected) => {
    expect(detectWebView(ua)).toBe(expected);
  });
});

describe("normalizeError", () => {
  it("Error 保留 name / message / stack", () => {
    const error = new TypeError("bad");
    const result = normalizeError(error);
    expect(result.name).toBe("TypeError");
    expect(result.message).toBe("bad");
    expect(result.stack).toContain("bad");
  });

  it("字符串、对象、null、undefined 都不抛", () => {
    expect(normalizeError("plain")).toEqual({ name: "Error", message: "plain" });
    expect(normalizeError({ name: "HttpError", message: "502", stack: "at x" })).toEqual({ name: "HttpError", message: "502", stack: "at x" });
    expect(normalizeError({ code: 7 })).toEqual({ name: "NonError", message: '{"code":7}' });
    expect(normalizeError(null)).toEqual({ name: "NonError", message: "null" });
    expect(normalizeError(undefined)).toEqual({ name: "NonError", message: "undefined" });
    expect(normalizeError(42).message).toBe("42");
  });

  it("循环引用对象回落到 String,不抛", () => {
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(normalizeError(loop).message).toBe("[object Object]");
  });
});

describe("字段长度上限", () => {
  it("上限常量为 1k / 8k / 8k", () => {
    expect([MESSAGE_LIMIT, STACK_LIMIT, COMPONENT_STACK_LIMIT]).toEqual([1000, 8000, 8000]);
  });

  it("truncateText 未超长原样返回,超长则总长恰为 limit 且以省略号结尾", () => {
    expect(truncateText("abc", 3)).toBe("abc");
    const cut = truncateText("x".repeat(50), 10);
    expect(cut).toHaveLength(10);
    expect(cut.endsWith("…")).toBe(true);
    expect(truncateText("abc", 0)).toBe("…");
  });

  it("被 reject 的大对象归一化后 message 不超过 MESSAGE_LIMIT", () => {
    const huge = { config: "x".repeat(100_000), token: "t" };
    expect(normalizeError(huge).message.length).toBeLessThanOrEqual(MESSAGE_LIMIT);
    const loop: Record<string, unknown> = { pad: "y".repeat(5000) };
    loop.self = loop;
    expect(normalizeError(loop).message.length).toBeLessThanOrEqual(MESSAGE_LIMIT);
  });
});

describe("isFrameworkControlError", () => {
  it("digest 以 NEXT_ 开头的错误是框架控制流", () => {
    expect(isFrameworkControlError(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" }))).toBe(true);
    expect(isFrameworkControlError({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" })).toBe(true);
  });

  it("普通错误、其他 digest、非对象、取 digest 抛错都不算", () => {
    expect(isFrameworkControlError(new Error("boom"))).toBe(false);
    expect(isFrameworkControlError(Object.assign(new Error("x"), { digest: "123456" }))).toBe(false);
    expect(isFrameworkControlError({ digest: 42 })).toBe(false);
    expect(isFrameworkControlError("NEXT_REDIRECT")).toBe(false);
    expect(isFrameworkControlError(null)).toBe(false);
    expect(
      isFrameworkControlError({
        get digest(): string {
          throw new Error("getter");
        },
      }),
    ).toBe(false);
  });
});

describe("reportFingerprint", () => {
  it("name + message + page 决定指纹", () => {
    const base = { name: "Error", message: "boom", page: "/a" };
    expect(reportFingerprint(base)).toBe(reportFingerprint({ ...base }));
    expect(reportFingerprint(base)).not.toBe(reportFingerprint({ ...base, page: "/b" }));
    expect(reportFingerprint(base)).not.toBe(reportFingerprint({ ...base, message: "other" }));
    expect(reportFingerprint(base)).not.toBe(reportFingerprint({ ...base, name: "TypeError" }));
  });
});

describe("createRateGate", () => {
  it("去重窗口内同指纹只放行一次,窗口过后再放行", () => {
    const gate = createRateGate({ dedupeMs: 1000, max: 100, windowMs: 60_000 });
    expect(gate("a", 0)).toBe(true);
    expect(gate("a", 999)).toBe(false);
    expect(gate("b", 999)).toBe(true);
    expect(gate("a", 1000)).toBe(true);
  });

  it("限流:窗口内超过 max 丢弃,窗口滑过后恢复", () => {
    const gate = createRateGate({ dedupeMs: 0, max: 2, windowMs: 1000 });
    expect(gate("a", 0)).toBe(true);
    expect(gate("b", 100)).toBe(true);
    expect(gate("c", 200)).toBe(false);
    expect(gate("c", 1000)).toBe(true);
  });

  it("被去重的不占限流额度", () => {
    const gate = createRateGate({ dedupeMs: 1000, max: 2, windowMs: 60_000 });
    expect(gate("a", 0)).toBe(true);
    for (let i = 1; i < 10; i += 1) expect(gate("a", i)).toBe(false);
    expect(gate("b", 20)).toBe(true);
  });

  it("被限流的不写入去重表:窗口恢复后同指纹可立即放行", () => {
    const gate = createRateGate({ dedupeMs: 10_000, max: 1, windowMs: 1000 });
    expect(gate("a", 0)).toBe(true);
    expect(gate("b", 10)).toBe(false);
    expect(gate("b", 1000)).toBe(true);
  });

  it("指纹很多时清理过期条目仍然正确", () => {
    const gate = createRateGate({ dedupeMs: 100, max: 10_000, windowMs: 60_000 });
    for (let i = 0; i < 300; i += 1) expect(gate(`k${i}`, i)).toBe(true);
    expect(gate("k0", 1000)).toBe(true);
    expect(gate("k0", 1001)).toBe(false);
  });
});

describe("createBeaconSink", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("优先 sendBeacon,body 是 JSON Blob", async () => {
    const sendBeacon = vi.fn(() => true);
    const fetchMock = vi.fn();
    vi.stubGlobal("navigator", { sendBeacon });
    vi.stubGlobal("fetch", fetchMock);
    await createBeaconSink("/api/errors")(sampleReport);
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const [url, blob] = sendBeacon.mock.calls[0] as unknown as [string, Blob];
    expect(url).toBe("/api/errors");
    expect(blob.type).toBe("application/json");
    expect(JSON.parse(await blob.text())).toEqual(sampleReport);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sendBeacon 被拒绝或不可用时回落 fetch keepalive", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null)));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("navigator", { sendBeacon: () => false });
    await createBeaconSink("/api/errors")(sampleReport);
    vi.stubGlobal("navigator", {});
    await createBeaconSink("/api/errors")(sampleReport);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init).toMatchObject({ method: "POST", keepalive: true, headers: { "content-type": "application/json" } });
    expect(JSON.parse(String(init.body))).toEqual(sampleReport);
  });

  it("sendBeacon 抛错时回落 fetch keepalive,fetch 拒绝也不外泄", async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error("offline")));
    vi.stubGlobal("navigator", {
      sendBeacon: () => {
        throw new Error("blocked");
      },
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(Promise.resolve(createBeaconSink("/x")(sampleReport))).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("Blob 构造抛错同样回落 fetch", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(null)));
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal("navigator", { sendBeacon });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal(
      "Blob",
      class {
        constructor() {
          throw new Error("no blob");
        }
      },
    );
    await createBeaconSink("/x")(sampleReport);
    expect(sendBeacon).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fetch 同步抛错或 report 无法序列化都不外泄", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("fetch", () => {
      throw new Error("sync");
    });
    await expect(Promise.resolve(createBeaconSink("/x")(sampleReport))).resolves.toBeUndefined();
    const circular = { ...sampleReport } as Record<string, unknown>;
    circular.self = circular;
    await expect(Promise.resolve(createBeaconSink("/x")(circular as unknown as ErrorReport))).resolves.toBeUndefined();
  });

  it("无 fetch 也无 sendBeacon 时静默", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("fetch", undefined);
    await expect(Promise.resolve(createBeaconSink("/x")(sampleReport))).resolves.toBeUndefined();
  });
});
