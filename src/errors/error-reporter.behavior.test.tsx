// @vitest-environment happy-dom
/**
 * 用户风险:报错上报要么漏报(全局异常没人接),要么刷屏(同一错误每秒千条),
 * 要么反噬(sink 自己抛错把页面拖垮)。这里锁住 Provider 的投递、去重、限流、
 * 脱敏、全局监听与「永不抛错」。
 */
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ErrorReporterProvider, useErrorReporter, type ErrorReporterApi, type ErrorReporterProps } from "./error-reporter";
import { COMPONENT_STACK_LIMIT, MESSAGE_LIMIT, STACK_LIMIT, type ErrorReport } from "./report";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let api: ErrorReporterApi;

function Probe() {
  api = useErrorReporter();
  return null;
}

type ProviderOverrides = Partial<Omit<ErrorReporterProps, "children" | "sink">>;

async function mountProvider(sink: (report: ErrorReport) => unknown, overrides: ProviderOverrides = {}) {
  view = await mount(
    <ErrorReporterProvider appVersion="1.2.3" sink={sink as ErrorReporterProps["sink"]} page={() => "/orders"} {...overrides}>
      <Probe />
    </ErrorReporterProvider>,
  );
}

function collector() {
  const reports: ErrorReport[] = [];
  return { reports, sink: (report: ErrorReport) => void reports.push(report) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-01T04:00:00.000Z"));
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("ErrorReporterProvider 投递", () => {
  it("补全环境字段:版本、页面、用户、UA、WebView、时间", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink, { user: { id: "u1", name: "王小明" } });
    api.report(new RangeError("boom"));
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      name: "RangeError",
      message: "boom",
      source: "manual",
      page: "/orders",
      appVersion: "1.2.3",
      user: { id: "u1", name: "王小明" },
      webView: "browser",
      occurredAt: "2026-03-01T04:00:00.000Z",
    });
    expect(reports[0]?.userAgent).toBe(navigator.userAgent);
    expect(reports[0]?.stack).toBeTruthy();
  });

  it("透传 source / digest / componentStack / tags,字符串错误也能报", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink);
    api.report("just text", { source: "boundary", digest: "d-1", componentStack: "at Page", tags: { area: "billing" } });
    expect(reports[0]).toMatchObject({ name: "Error", message: "just text", source: "boundary", digest: "d-1", componentStack: "at Page", tags: { area: "billing" } });
  });

  it("page 默认取 location.pathname", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink, { page: undefined });
    api.report(new Error("x"));
    expect(reports[0]?.page).toBe(window.location.pathname);
  });

  it("page 函数抛错时回落空串,仍然上报", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink, {
      page: () => {
        throw new Error("no router");
      },
    });
    api.report(new Error("x"));
    expect(reports[0]?.page).toBe("");
  });

  it("props 更新后 report 使用最新的 user / sink,api 引用保持稳定", async () => {
    const first = collector();
    const second = collector();
    await mountProvider(first.sink);
    const firstApi = api;
    await view?.rerender(
      <ErrorReporterProvider appVersion="2.0.0" sink={second.sink} user={{ id: "u2" }} page={() => "/p"}>
        <Probe />
      </ErrorReporterProvider>,
    );
    expect(api).toBe(firstApi);
    api.report(new Error("later"));
    expect(first.reports).toHaveLength(0);
    expect(second.reports[0]).toMatchObject({ appVersion: "2.0.0", user: { id: "u2" }, page: "/p" });
  });
});

describe("去重与限流", () => {
  it("同名同消息同页面在 dedupeMs 内只报一次,过后再报", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink);
    api.report(new Error("same"));
    api.report(new Error("same"));
    api.report(new Error("other"));
    expect(reports.map((r) => r.message)).toEqual(["same", "other"]);
    vi.setSystemTime(new Date("2026-03-01T04:00:10.000Z"));
    api.report(new Error("same"));
    expect(reports).toHaveLength(3);
  });

  it("dedupeMs 可调", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink, { dedupeMs: 0 });
    api.report(new Error("same"));
    api.report(new Error("same"));
    expect(reports).toHaveLength(2);
  });

  it("默认 60s 内最多 20 条,rateLimit 可调", async () => {
    const defaults = collector();
    await mountProvider(defaults.sink);
    for (let i = 0; i < 30; i += 1) api.report(new Error(`e${i}`));
    expect(defaults.reports).toHaveLength(20);
    await view?.unmount();

    const custom = collector();
    await mountProvider(custom.sink, { rateLimit: { max: 2, windowMs: 1000 } });
    for (let i = 0; i < 5; i += 1) api.report(new Error(`c${i}`));
    expect(custom.reports).toHaveLength(2);
    vi.setSystemTime(new Date("2026-03-01T04:00:02.000Z"));
    api.report(new Error("c-late"));
    expect(custom.reports).toHaveLength(3);
  });
});

describe("beforeSend", () => {
  it("返回 null 即丢弃,且不占去重与限流额度", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink, {
      rateLimit: { max: 1, windowMs: 60_000 },
      beforeSend: (report) => (report.message.includes("noise") ? null : report),
    });
    api.report(new Error("noise"));
    api.report(new Error("noise"));
    api.report(new Error("real"));
    expect(reports.map((r) => r.message)).toEqual(["real"]);
  });

  it("可以脱敏改写", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink, { beforeSend: (report) => ({ ...report, message: report.message.replace(/\d{11}/, "***") }) });
    api.report(new Error("phone 13800000000 invalid"));
    expect(reports[0]?.message).toBe("phone *** invalid");
  });

  it("beforeSend 自己抛错时丢弃,不会把原始数据送出", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink, {
      beforeSend: () => {
        throw new Error("redactor bug");
      },
    });
    expect(() => api.report(new Error("x"))).not.toThrow();
    expect(reports).toHaveLength(0);
  });
});

describe("全局监听", () => {
  it("window error 事件以 source=window 上报", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink);
    window.dispatchEvent(new ErrorEvent("error", { error: new Error("uncaught"), message: "uncaught" }));
    expect(reports[0]).toMatchObject({ message: "uncaught", source: "window" });
  });

  it("没有 error 对象时(跨域脚本)退回 event.message", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink);
    window.dispatchEvent(new ErrorEvent("error", { message: "Script error." }));
    expect(reports[0]).toMatchObject({ message: "Script error.", source: "window" });
  });

  it("unhandledrejection 以 source=promise 上报 reason", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink);
    window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new Error("rejected") }));
    expect(reports[0]).toMatchObject({ message: "rejected", source: "promise" });
  });

  it("AbortError 被忽略(用户取消请求不是故障)", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink);
    const abort = new DOMException("The operation was aborted", "AbortError");
    window.dispatchEvent(new ErrorEvent("error", { error: abort, message: abort.message }));
    window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: abort }));
    expect(reports).toHaveLength(0);
  });

  it("captureGlobal=false 不挂监听", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink, { captureGlobal: false });
    window.dispatchEvent(new ErrorEvent("error", { error: new Error("x"), message: "x" }));
    window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new Error("y") }));
    expect(reports).toHaveLength(0);
  });

  it("Next 控制流错误(redirect / notFound)被忽略", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink);
    const control = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" });
    window.dispatchEvent(new ErrorEvent("error", { error: control, message: control.message }));
    window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: control }));
    expect(reports).toHaveLength(0);
  });

  it("卸载时用同一个处理函数移除 error 与 unhandledrejection 两个监听", async () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");
    try {
      await mountProvider(() => undefined);
      const added = new Map(addSpy.mock.calls.filter(([type]) => type === "error" || type === "unhandledrejection").map(([type, handler]) => [type, handler]));
      expect([...added.keys()].sort()).toEqual(["error", "unhandledrejection"]);
      await view?.unmount();
      view = null;
      for (const [type, handler] of added) {
        expect(removeSpy.mock.calls.some(([t, h]) => t === type && h === handler)).toBe(true);
      }
    } finally {
      addSpy.mockRestore();
      removeSpy.mockRestore();
    }
  });

  it("卸载的 Provider 不再收到全局错误,仍挂载的那个恰好收到一次", async () => {
    const gone = collector();
    const live = collector();
    await mountProvider(gone.sink);
    const staleApi = api;
    const second = await mount(
      <ErrorReporterProvider appVersion="1" sink={live.sink} page={() => "/live"}>
        <Probe />
      </ErrorReporterProvider>,
    );
    await view?.unmount();
    view = second;
    window.dispatchEvent(new ErrorEvent("error", { error: new Error("late"), message: "late" }));
    expect(() => staleApi.report(new Error("late 2"))).not.toThrow();
    expect(gone.reports).toHaveLength(0);
    expect(live.reports.map((r) => r.message)).toEqual(["late"]);
  });
});

describe("报告体积上限", () => {
  it("message / stack / componentStack 按 1k / 8k / 8k 截断", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink);
    const error = new Error("m".repeat(5000));
    error.stack = "s".repeat(50_000);
    api.report(error, { componentStack: "c".repeat(50_000) });
    expect(reports[0]?.message).toHaveLength(MESSAGE_LIMIT);
    expect(reports[0]?.stack).toHaveLength(STACK_LIMIT);
    expect(reports[0]?.componentStack).toHaveLength(COMPONENT_STACK_LIMIT);
  });

  it("未超长的字段原样保留", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink);
    api.report(new Error("short"), { componentStack: "at Page" });
    expect(reports[0]?.message).toBe("short");
    expect(reports[0]?.componentStack).toBe("at Page");
  });

  it("被 reject 的超大对象也不会撑爆报告", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink);
    api.report({ config: "x".repeat(100_000) });
    expect(reports[0]?.message.length).toBeLessThanOrEqual(MESSAGE_LIMIT);
  });
});

describe("上报永不抛错", () => {
  it("sink 同步抛错被吞掉", async () => {
    await mountProvider(() => {
      throw new Error("sink down");
    });
    expect(() => api.report(new Error("x"))).not.toThrow();
  });

  it("sink 异步拒绝被吞掉,不产生 unhandled rejection", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    await mountProvider(() => Promise.reject(new Error("502")));
    expect(() => api.report(new Error("x"))).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 10));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("重入保护:sink 内部再调用 report 不会递归上报", async () => {
    const seen: string[] = [];
    await mountProvider((report) => {
      seen.push(report.message);
      api.report(new Error("from sink"));
    });
    api.report(new Error("outer"));
    expect(seen).toEqual(["outer"]);
  });

  it("sink 失败后后续上报仍然工作", async () => {
    let fail = true;
    const seen: string[] = [];
    await mountProvider((report) => {
      if (fail) throw new Error("down");
      seen.push(report.message);
    });
    api.report(new Error("first"));
    fail = false;
    api.report(new Error("second"));
    expect(seen).toEqual(["second"]);
  });

  it("子组件在挂载 effect 里立即上报也能送达(先于 Provider 的 effect)", async () => {
    const { reports, sink } = collector();
    function Eager() {
      const { report } = useErrorReporter();
      useEffect(() => report(new Error("on mount")), [report]);
      return null;
    }
    view = await mount(
      <ErrorReporterProvider appVersion="1" sink={sink}>
        <Eager />
      </ErrorReporterProvider>,
    );
    expect(reports.map((r) => r.message)).toEqual(["on mount"]);
  });
});

describe("没有 Provider", () => {
  it("useErrorReporter 返回稳定的空实现,report 不抛", async () => {
    const seen: ErrorReporterApi[] = [];
    function Bare() {
      seen.push(useErrorReporter());
      return null;
    }
    view = await mount(<Bare />);
    await view.rerender(<Bare />);
    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(new Set(seen).size).toBe(1);
    expect(() => seen[0]?.report(new Error("x"), { source: "manual" })).not.toThrow();
  });
});
