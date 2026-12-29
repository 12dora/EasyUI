"use client";

import { AppErrorPage } from "@easy-enterprise/ui/app-error-page";
import { ErrorReporterProvider, errorMessageOf, type ErrorCopy } from "@easy-enterprise/ui/errors";

import { Demo, StateGrid, Variant } from "../demo";
import { BoundaryDemo, ManualReportButton, ReportLog, useMemorySink } from "./errors-parts";

const COPY: ErrorCopy = {
  fallback: "操作失败,请稍后重试",
  known: { LINE_CONFLICT: "明细行已被他人修改,请刷新后重试" },
  status: { 403: "没有权限执行此操作", 500: "服务暂时不可用,请稍后重试" },
  network: "网络连接中断,请检查网络后重试",
};

const CAUSES: ReadonlyArray<{ label: string; cause: unknown }> = [
  { label: "409 · code LINE_CONFLICT", cause: { status: 409, code: "LINE_CONFLICT", message: "line version mismatch" } },
  { label: "403", cause: { status: 403 } },
  { label: "TypeError: Failed to fetch", cause: new TypeError("Failed to fetch") },
  { label: "500(服务端内部信息不外露)", cause: { status: 500, message: "NullPointerException at OrderService" } },
];

function MessageTable() {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 ws-md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]" data-part="error-message-samples">
      {CAUSES.map((item) => (
        <div key={item.label} className="contents">
          <dt className="min-w-0 break-words text-caption text-ink-faint">{item.label}</dt>
          <dd className="min-w-0 text-body text-ink">{errorMessageOf(item.cause, COPY)}</dd>
        </div>
      ))}
    </dl>
  );
}

function ErrorPageSamples() {
  return (
    <StateGrid columns={2}>
      <Variant label="404">
        <AppErrorPage kind="notFound" homeHref="#errors" inShell testId="error-page-not-found" />
      </Variant>
      <Variant label="路由级错误">
        <AppErrorPage kind="unexpected" homeHref="#errors" inShell requestId="3f9a1c" retry={{ onRetry: () => undefined }} testId="error-page-unexpected" />
      </Variant>
    </StateGrid>
  );
}

export default function ErrorsPage() {
  const { reports, sink } = useMemorySink();
  return (
    <div data-gallery-page="errors" className="flex flex-col gap-8">
      {/* 陈列站关闭全局捕获与去重,只记录本页触发的上报,便于反复演示。 */}
      <ErrorReporterProvider appVersion="0.3.0" sink={sink} page={() => "/customers/1024"} captureGlobal={false} dedupeMs={0}>
        <Demo title="错误边界与上报" description="ErrorBoundary 捕获渲染错误后以 source=boundary 自动上报;useErrorReporter().report 用于手动上报。">
          <StateGrid columns={2}>
            <Variant label="ErrorBoundary + AppErrorState">
              <BoundaryDemo />
            </Variant>
            <Variant label="手动上报">
              <ManualReportButton />
            </Variant>
          </StateGrid>
        </Demo>
        <Demo title="上报记录" description="内存 sink,保留最近 5 条。">
          <ReportLog reports={reports} />
        </Demo>
      </ErrorReporterProvider>
      <Demo title="AppErrorPage" description="404、路由级错误页与 global-error 共用;有上一页才给「返回上一页」,只有一个主按钮。">
        <ErrorPageSamples />
      </Demo>
      <Demo title="errorMessageOf" description="优先级:业务错误码 > HTTP 状态 > 4xx 服务端文案 > 网络 / 超时 > 兜底。">
        <MessageTable />
      </Demo>
    </div>
  );
}
