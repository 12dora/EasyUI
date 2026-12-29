"use client";

import { AppErrorState, Button } from "@easy-enterprise/ui";
import { ErrorBoundary, useErrorReporter, type ErrorReport, type ErrorSink } from "@easy-enterprise/ui/errors";
import { useCallback, useState } from "react";

const MAX_REPORTS = 5;

/** 内存 sink:只保留最近 5 条,演示上报内容;真实宿主换成 createBeaconSink(url)。 */
export function useMemorySink(): { reports: ErrorReport[]; sink: ErrorSink } {
  const [reports, setReports] = useState<ErrorReport[]>([]);
  const sink = useCallback<ErrorSink>((report) => {
    setReports((previous) => [report, ...previous].slice(0, MAX_REPORTS));
  }, []);
  return { reports, sink };
}

function timeOf(iso: string): string {
  return iso.slice(11, 19);
}

/** 上报记录:窄舞台下每条折成两行,不横向溢出。 */
export function ReportLog({ reports }: { reports: readonly ErrorReport[] }) {
  if (reports.length === 0) {
    return <p className="text-caption text-ink-faint" data-part="report-log-empty">暂无上报</p>;
  }
  return (
    <ul className="flex flex-col divide-y divide-hairline rounded-[var(--radius-surface,0.5rem)] border border-hairline" data-part="report-log">
      {reports.map((report, index) => (
        <li key={`${report.occurredAt}-${index}`} className="flex min-w-0 flex-col gap-1 px-3 py-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 text-body">
            <span className="font-medium text-ink">{report.source}</span>
            <span className="text-ink-soft">{report.name}</span>
            <span className="min-w-0 break-words text-ink">{report.message}</span>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-ink-faint tabular-nums">
            <span>{report.page}</span>
            <span>webView: {report.webView}</span>
            <span title={report.occurredAt}>{timeOf(report.occurredAt)} UTC</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** 点击后在渲染期抛错,交给外层 ErrorBoundary。 */
function CrashingPanel() {
  const [crashed, setCrashed] = useState(false);
  if (crashed) throw new Error("合同明细渲染失败:lines 为空");
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-surface,0.5rem)] border border-hairline px-3 py-3">
      <span className="text-body text-ink-soft">合同明细 · 共 12 行</span>
      <Button variant="ghost-danger" onClick={() => setCrashed(true)}>
        模拟渲染错误
      </Button>
    </div>
  );
}

export function BoundaryDemo() {
  return (
    <ErrorBoundary
      fallback={({ reset }) => (
        <AppErrorState
          kind="unexpected"
          title="明细加载失败"
          description="已自动上报,可重试。"
          retry={{ label: "重试", onRetry: reset }}
        />
      )}
    >
      <CrashingPanel />
    </ErrorBoundary>
  );
}

export function ManualReportButton() {
  const { report } = useErrorReporter();
  return (
    <Button onClick={() => report(new Error("导出任务超时"), { tags: { module: "export" } })}>上报手动错误</Button>
  );
}
