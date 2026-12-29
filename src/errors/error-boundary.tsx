"use client";

/**
 * 页面内的渲染错误边界。库不带任何文案:`fallback` 必填,由宿主决定长什么样
 * (通常是 AppErrorState kind="unexpected" + 重试)。捕获后自动经 useErrorReporter
 * 以 source "boundary" 上报;没有 ErrorReporterProvider 时上报是空操作,边界照常工作。
 *
 * Next 的路由级错误请继续用 `app/[locale]/error.tsx`,配方见 ./error-reporter。
 */
import { Component, useCallback, type ErrorInfo, type ReactNode } from "react";

import { useErrorReporter } from "./error-reporter";
import { isFrameworkControlError, normalizeError } from "./report";

export interface ErrorBoundaryFallbackProps {
  error: Error;
  reset: () => void;
}

export interface ErrorBoundaryProps {
  /** 必填:库不带文案。可以是节点,也可以是 render 函数(拿到 error 与 reset) */
  fallback: ReactNode | ((props: ErrorBoundaryFallbackProps) => ReactNode);
  onError?: (error: Error, info: { componentStack?: string }) => void;
  /**
   * 返回 false 表示这个错误不归本边界管:在 render 中原样重抛给上层,不调 onError、不上报。
   * 默认放过 Next 的控制流错误(redirect / notFound 等,digest 以 "NEXT_" 开头),见 isFrameworkControlError。
   */
  shouldCatch?: (error: unknown) => boolean;
  /** 任一元素变化时自动复位,典型用法是传 pathname */
  resetKeys?: readonly unknown[];
  children: ReactNode;
}

interface BoundaryState {
  error: Error | null;
  /** 原始抛出值:shouldCatch 判定与重抛都要用它 */
  thrown: unknown;
}

const CLEAN_STATE: BoundaryState = { error: null, thrown: null };

interface InnerProps extends ErrorBoundaryProps {
  shouldCatch: (error: unknown) => boolean;
  onCaught: (error: unknown, componentStack: string | undefined) => void;
}

function toError(thrown: unknown): Error {
  if (thrown instanceof Error) return thrown;
  const { name, message } = normalizeError(thrown);
  const error = new Error(message);
  error.name = name;
  return error;
}

/** 服务端组件错误在客户端只剩 `digest`(消息被框架隐去):随上报带上,才能与服务端日志对账。 */
function digestOf(thrown: unknown): string | undefined {
  try {
    const digest = typeof thrown === "object" && thrown !== null ? (thrown as { digest?: unknown }).digest : undefined;
    return typeof digest === "string" && digest ? digest : undefined;
  } catch {
    // 抛出值的属性访问本身会抛(getter / Proxy):没有摘要,上报与兜底照常
    return undefined;
  }
}

/** 默认谓词:框架控制流错误交还给框架。 */
const defaultShouldCatch = (error: unknown): boolean => !isFrameworkControlError(error);

function canCatch(shouldCatch: (error: unknown) => boolean, thrown: unknown): boolean {
  try {
    return shouldCatch(thrown);
  } catch {
    // 谓词自己出错时按「接住」处理,不让错误无人兜底
    return true;
  }
}

function keysChanged(prev: readonly unknown[] = [], next: readonly unknown[] = []): boolean {
  return prev.length !== next.length || prev.some((key, index) => !Object.is(key, next[index]));
}

class InnerBoundary extends Component<InnerProps, BoundaryState> {
  state: BoundaryState = CLEAN_STATE;

  static getDerivedStateFromError(thrown: unknown): BoundaryState {
    return { error: toError(thrown), thrown };
  }

  componentDidCatch(thrown: unknown, info: ErrorInfo): void {
    if (!canCatch(this.props.shouldCatch, thrown)) return;
    this.props.onCaught(thrown, info.componentStack ?? undefined);
  }

  componentDidUpdate(prevProps: InnerProps, prevState: BoundaryState): void {
    // 仅当上一轮就已处于错误态时才按 key 复位,避免「出错的同一次提交」把自己立刻清掉
    if (prevState.error && this.state.error && keysChanged(prevProps.resetKeys, this.props.resetKeys)) this.reset();
  }

  reset = (): void => {
    this.setState(CLEAN_STATE);
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { fallback, shouldCatch } = this.props;
    // 不归本边界管的错误在 render 中重抛,由上层边界或框架处理
    if (!canCatch(shouldCatch, this.state.thrown)) throw this.state.thrown;
    return typeof fallback === "function" ? fallback({ error, reset: this.reset }) : fallback;
  }
}

export function ErrorBoundary({ fallback, onError, shouldCatch = defaultShouldCatch, resetKeys, children }: ErrorBoundaryProps) {
  const { report } = useErrorReporter();
  const onCaught = useCallback(
    (thrown: unknown, componentStack: string | undefined) => {
      report(thrown, { source: "boundary", componentStack, digest: digestOf(thrown) });
      try {
        onError?.(toError(thrown), { componentStack });
      } catch {
        // 宿主回调出错不能让边界自己再崩
      }
    },
    [report, onError],
  );
  return (
    <InnerBoundary fallback={fallback} shouldCatch={shouldCatch} resetKeys={resetKeys} onCaught={onCaught}>
      {children}
    </InnerBoundary>
  );
}
