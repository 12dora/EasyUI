"use client";

/**
 * 前端错误上报:Provider 注入 sink(上报到哪里由宿主决定),库只负责
 * 归一化 → 清洗 URL 敏感参数(恒开)→ 宿主 beforeSend 脱敏/丢弃 → 去重 + 限流 → 投递,并保证上报本身永不抛错。
 *
 * Next 配方:`app/[locale]/error.tsx` 在 effect 里上报,并渲染 AppErrorState:
 *
 *   const { report } = useErrorReporter();
 *   useEffect(() => { report(error, { source: "boundary", digest: error.digest }); }, [error, report]);
 *   return <AppErrorState kind="unexpected" size="page" title={…} requestId={error.digest} retry={{ label: …, onRetry: reset }} />;
 *
 * 页面内局部崩溃用 `ErrorBoundary`(./error-boundary),它会自动走这里的 report。
 */
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";

import { useAppClock } from "../clock";
import { isAbortError } from "./error-info";
import {
  COMPONENT_STACK_LIMIT,
  MESSAGE_LIMIT,
  STACK_LIMIT,
  createRateGate,
  detectWebView,
  isFrameworkControlError,
  normalizeError,
  reportFingerprint,
  truncateText,
  type ErrorReport,
  type ErrorSink,
  type ErrorSource,
} from "./report";
import { scrubErrorReport, type ScrubOptions } from "./scrub";

export interface ErrorReporterProps {
  appVersion: string;
  sink: ErrorSink;
  user?: { id?: string; name?: string };
  /** 当前页面标识;默认 location.pathname(SSR 安全) */
  page?: () => string;
  /** 默认 true:监听 window error 与 unhandledrejection(忽略 AbortError 与 Next 控制流错误) */
  captureGlobal?: boolean;
  /** 同名同消息同页面的去重窗口,默认 10_000ms */
  dedupeMs?: number;
  /** 限流,默认 60s 内最多 20 条 */
  rateLimit?: { max: number; windowMs: number };
  /** 清洗 URL 敏感参数的选项(追加参数名 `extraParams`、自定义 `replacement`)。清洗本身恒开,无法关闭。 */
  scrub?: ScrubOptions;
  /**
   * 在内置清洗之后丢弃或进一步脱敏:收到的已是 `scrubErrorReport` 处理过的报告;返回 null 即不上报(不占限流额度)。
   */
  beforeSend?: (report: ErrorReport) => ErrorReport | null;
  children: ReactNode;
}

export interface ErrorReportExtra {
  source?: ErrorSource;
  digest?: string;
  componentStack?: string;
  tags?: Record<string, string>;
}

export interface ErrorReporterApi {
  report(error: unknown, extra?: ErrorReportExtra): void;
}

const DEFAULT_DEDUPE_MS = 10_000;
const DEFAULT_RATE_LIMIT = { max: 20, windowMs: 60_000 };

/** 无 Provider 时的空实现;模块级常量,引用稳定,可安全放进依赖数组。 */
const NOOP_API: ErrorReporterApi = { report: () => undefined };

const ErrorReporterContext = createContext<ErrorReporterApi>(NOOP_API);

export function useErrorReporter(): ErrorReporterApi {
  return useContext(ErrorReporterContext);
}

/** 当前是否处在 `ErrorReporterProvider` 内(库内部用:没有 Provider 时 `report` 是空操作,不该占用「只报一次」的额度)。 */
export function useHasErrorReporter(): boolean {
  return useContext(ErrorReporterContext) !== NOOP_API;
}

function pageOf(page: (() => string) | undefined): string {
  try {
    if (page) return page();
    return typeof location === "undefined" ? "" : location.pathname;
  } catch {
    return "";
  }
}

function buildReport(props: ErrorReporterProps, error: unknown, extra: ErrorReportExtra, occurredAt: string): ErrorReport {
  const userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const { name, message, stack } = normalizeError(error);
  const report: ErrorReport = {
    name,
    // 截断:整条报告要塞进 64KB 的 beacon / keepalive 上限
    message: truncateText(message, MESSAGE_LIMIT),
    source: extra.source ?? "manual",
    page: pageOf(props.page),
    appVersion: props.appVersion,
    userAgent,
    webView: detectWebView(userAgent),
    occurredAt,
  };
  if (stack) report.stack = truncateText(stack, STACK_LIMIT);
  if (props.user) report.user = props.user;
  if (extra.digest) report.digest = extra.digest;
  if (extra.componentStack) report.componentStack = truncateText(extra.componentStack, COMPONENT_STACK_LIMIT);
  if (extra.tags) report.tags = extra.tags;
  return report;
}

function deliver(sink: ErrorSink, report: ErrorReport): void {
  try {
    const result = sink(report);
    if (result && typeof result.then === "function") result.then(undefined, () => undefined);
  } catch {
    // sink 失败不能反噬页面
  }
}

function applyBeforeSend(props: ErrorReporterProps, report: ErrorReport): ErrorReport | null {
  try {
    // 内置清洗恒先执行,宿主的 beforeSend 只会看到已清洗的报告
    const scrubbed = scrubErrorReport(report, props.scrub);
    return props.beforeSend ? props.beforeSend(scrubbed) : scrubbed;
  } catch {
    // 脱敏函数自己出错时宁可丢弃,也不能把未脱敏的数据送出去
    return null;
  }
}

interface ReporterRuntime {
  props: { current: ErrorReporterProps };
  gate: { current: ReturnType<typeof createRateGate> };
  now: { current: () => Date };
  busy: { current: boolean };
  disposed: { current: boolean };
}

function dispatch(runtime: ReporterRuntime, error: unknown, extra: ErrorReportExtra): void {
  if (runtime.disposed.current || runtime.busy.current) return;
  // 重入保护:sink / beforeSend 内部再出错不会反复上报
  runtime.busy.current = true;
  try {
    const props = runtime.props.current;
    const now = runtime.now.current();
    const built = buildReport(props, error, extra, now.toISOString());
    const report = applyBeforeSend(props, built);
    if (!report) return;
    if (!runtime.gate.current(reportFingerprint(report), now.getTime())) return;
    deliver(props.sink, report);
  } catch {
    // 上报永不抛错
  } finally {
    runtime.busy.current = false;
  }
}

/** 用户取消请求与框架控制流(redirect/notFound)都不是故障。 */
function isIgnorable(error: unknown): boolean {
  return isAbortError(error) || isFrameworkControlError(error);
}

function useGlobalCapture(enabled: boolean, api: ErrorReporterApi): void {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return undefined;
    const onError = (event: ErrorEvent) => {
      const error = event.error ?? event.message;
      if (!isIgnorable(error)) api.report(error, { source: "window" });
    };
    const onRejection = (event: Event) => {
      const reason = (event as Event & { reason?: unknown }).reason;
      if (!isIgnorable(reason)) api.report(reason, { source: "promise" });
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [enabled, api]);
}

export function ErrorReporterProvider(props: ErrorReporterProps) {
  const { dedupeMs = DEFAULT_DEDUPE_MS, rateLimit = DEFAULT_RATE_LIMIT, captureGlobal = true, children } = props;
  const clock = useAppClock();
  const gate = useMemo(
    () => createRateGate({ dedupeMs, max: rateLimit.max, windowMs: rateLimit.windowMs }),
    [dedupeMs, rateLimit.max, rateLimit.windowMs],
  );
  const propsRef = useRef(props);
  const gateRef = useRef(gate);
  const nowRef = useRef(() => clock.now());
  const busy = useRef(false);
  const disposed = useRef(false);

  // layout effect 先于子组件的 passive effect,子组件挂载时立即上报也能读到最新 props
  useLayoutEffect(() => {
    propsRef.current = props;
    gateRef.current = gate;
    nowRef.current = () => clock.now();
  });
  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
    };
  }, []);

  const api = useMemo<ErrorReporterApi>(() => {
    const runtime: ReporterRuntime = { props: propsRef, gate: gateRef, now: nowRef, busy, disposed };
    return { report: (error, extra = {}) => dispatch(runtime, error, extra) };
  }, []);

  useGlobalCapture(captureGlobal, api);
  return <ErrorReporterContext.Provider value={api}>{children}</ErrorReporterContext.Provider>;
}
