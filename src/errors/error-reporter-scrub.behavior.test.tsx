// @vitest-environment happy-dom
/**
 * 用户风险:上报里的 OAuth code / token 随 URL 一起进了日志系统。这里锁住 Provider 恒先清洗、
 * 宿主 beforeSend 只看到清洗后的报告、`scrub` 选项生效。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ErrorReporterProvider, useErrorReporter, type ErrorReporterApi, type ErrorReporterProps } from "./error-reporter";
import type { ErrorReport } from "./report";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let api: ErrorReporterApi;

function Probe() {
  api = useErrorReporter();
  return null;
}

async function mountProvider(sink: (report: ErrorReport) => unknown, overrides: Partial<Omit<ErrorReporterProps, "children" | "sink">> = {}) {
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

describe("ErrorReporterProvider 恒先清洗", () => {
  it("缺省清洗 URL 里的敏感参数:page、message、stack 都不带出 token", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink, { page: () => "/cb?code=abc123&tab=1" });
    const error = new Error("GET https://api.example.com/me?access_token=s3cr3t&id=7 failed");
    error.stack = "Error: x\n    at https://app.example.com/a.js?token=zzz:1:2";
    api.report(error, { tags: { from: "https://x.example.com/#id_token=eyJ.abc" } });
    const report = reports[0];
    expect(JSON.stringify(report)).not.toMatch(/abc123|s3cr3t|zzz|eyJ/);
    expect(report?.page).toBe("/cb?code=[redacted]&tab=1");
    expect(report?.message).toContain("id=7");
  });

  it("宿主 beforeSend 收到的已是清洗后的报告,且仍可丢弃", async () => {
    const seen: string[] = [];
    const { reports, sink } = collector();
    await mountProvider(sink, {
      page: () => "/cb?code=abc123",
      beforeSend: (report) => {
        seen.push(report.page);
        return report.message.includes("noise") ? null : report;
      },
    });
    api.report(new Error("noise"));
    api.report(new Error("real"));
    expect(seen).toEqual(["/cb?code=[redacted]", "/cb?code=[redacted]"]);
    expect(reports.map((r) => r.message)).toEqual(["real"]);
    expect(reports[0]?.page).toBe("/cb?code=[redacted]");
  });

  it("scrub 选项追加参数名与替换文本;beforeSend 返回原样报告也无法取回未清洗数据", async () => {
    const { reports, sink } = collector();
    await mountProvider(sink, {
      scrub: { extraParams: ["tenantKey"], replacement: "***" },
      beforeSend: (report) => report,
      page: () => "/cb?tenant_key=t-9&code=abc123&tab=1",
    });
    api.report(new Error("x"));
    expect(reports[0]?.page).toBe("/cb?tenant_key=***&code=***&tab=1");
  });
});
