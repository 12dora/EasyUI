"use client";

/**
 * 按需加载的内部部件(内部模块,不导出到入口):Suspense + 错误边界的唯一实现。
 *
 * - 加载期间与加载失败都渲染同一个 `fallback(props)`;fallback 须与成品同尺寸,揭示时版面不跳。
 *   给了 `failure(props, retry)` 时失败改渲染它(显式失败态,不再停在加载占位);`retry()` 新建一次 import,
 *   不计入按挂载的自动重试次数,成功即揭示部件,再失败回到失败态。
 * - 分包加载失败(部署后旧 chunk 404、WebView 断网)只让该部件停在 fallback,不把整页带崩;
 *   失败经 useErrorReporter 上报(有 ErrorReporterProvider 时),每个部件在页面生命周期内只报一次(404 旧分包不刷屏;没有 Provider 时不占额度)。
 * - 失败后下一次挂载重试一次 import;再失败就直接渲染 fallback(或 `failure`),不再自动请求。
 * - `onFailure(error, props)`:每次挂载遇到加载失败调一次(边界 onError,或「已不再重试」那次挂载的 effect;从不在 render 中调),
 *   可做副作用(如提示),返回节点则本次挂载用它代替 fallback。不占版面的浮层部件靠它把失败告诉用户。
 * - 只接住加载失败:部件自身的渲染错误照常抛给上层边界,不被静默吞掉。
 */
import { lazy, useCallback, useEffect, useRef, useState, Suspense, type ComponentType, type LazyExoticComponent, type ReactNode } from "react";

import { useErrorReporter, useHasErrorReporter } from "../errors/error-reporter";
import { LazyPartBoundary } from "./lazy-part-boundary";

/** 分包加载失败的标记错误:边界只接住它。 */
class PartLoadError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = "PartLoadError";
  }
}

const isLoadFailure = (error: unknown): boolean => error instanceof PartLoadError;

export interface LazyPartOptions<P> {
  /** 加载中 / 加载失败时渲染的占位,参数为部件的 props。 */
  fallback: (props: P) => ReactNode;
  /**
   * 分包加载失败时调用(不在 render 中,每次挂载至多一次):返回节点 = 本次挂载用它代替 `fallback`
   * (节点按失败那一刻的 props 生成,之后 props 变化不重算);不返回(`undefined`)= 仍渲染 `fallback`。
   * `error` 为 import 拒绝的原因。
   */
  onFailure?: (error: unknown, props: P) => ReactNode | void;
  /**
   * 显式失败态(带重试):给了就在加载失败时渲染它,代替 `fallback` 与 `onFailure` 返回的节点。
   * `retry` 新建一次 import(用户主动重试;部署后旧分包 404 时宜另给「刷新页面」)。
   */
  failure?: (props: P, retry: () => void) => ReactNode;
}

/** 本次挂载的失败界面;`null` = 没有替换,渲染 fallback。 */
type FailureView = { node: ReactNode } | null;

/** 失败后允许的重试次数(按挂载计)。 */
const RETRIES = 1;

export function lazyPart<P extends object>(loader: () => Promise<ComponentType<P>>, { fallback, onFailure, failure }: LazyPartOptions<P>): ComponentType<P> {
  let lastError: unknown = null;
  const make = (): LazyExoticComponent<ComponentType<P>> =>
    lazy(() =>
      loader().then(
        (component) => ({ default: component }),
        (error: unknown) => {
          lastError = error;
          throw new PartLoadError(error);
        },
      ),
    );
  let current = make();
  let failed = false;
  let retries = 0;
  let reported = false;
  /** 本次挂载用的部件;null = 已失败且不再重试。 */
  const pick = (): LazyExoticComponent<ComponentType<P>> | null => {
    if (!failed) return current;
    if (retries >= RETRIES) return null;
    retries += 1;
    failed = false;
    current = make();
    return current;
  };
  const markFailed = () => {
    failed = true;
  };
  /** 用户主动重试:新建一次 import。 */
  const renew = (): LazyExoticComponent<ComponentType<P>> => {
    failed = false;
    current = make();
    return current;
  };

  /** 交给 onFailure;返回节点时记下,替换本次挂载的 fallback。 */
  function useFailure(props: P): [FailureView, () => void] {
    const [view, setView] = useState<FailureView>(null);
    const notifiedRef = useRef(false);
    const fail = () => {
      // 每次挂载只通知一次(StrictMode 下 effect 会重跑)
      if (notifiedRef.current) return;
      notifiedRef.current = true;
      const node = onFailure?.(lastError, props);
      if (node !== undefined) setView({ node });
    };
    return [view, fail];
  }

  function LazyPart(props: P) {
    const { report } = useErrorReporter();
    const hasReporter = useHasErrorReporter();
    const [Part, setPart] = useState(pick);
    const [failureView, fail] = useFailure(props);
    // 已不再重试的挂载:直接是失败态,在 effect 里通知一次
    useEffect(() => {
      if (!Part) fail();
      // 只在挂载时通知
    }, []);
    const retry = useCallback(() => setPart(renew()), []);
    const placeholder = failureView ? failureView.node : fallback(props);
    const failedNode = failure ? failure(props, retry) : placeholder;
    if (!Part) return failedNode;
    const onCaught = (error: unknown, componentStack: string | undefined) => {
      markFailed();
      // 没有 Provider 时 report 是空操作:不占额度,之后在 Provider 下重试失败仍会上报
      if (hasReporter && !reported) {
        reported = true;
        report(error, { source: "boundary", componentStack });
      }
      fail();
    };
    // 重试换了部件:边界按 resetKey 复位,重新挂 Suspense
    return (
      <LazyPartBoundary fallback={failedNode} shouldCatch={isLoadFailure} onCaught={onCaught} resetKey={Part}>
        <Suspense fallback={placeholder}>
          <Part {...props} />
        </Suspense>
      </LazyPartBoundary>
    );
  }
  return LazyPart;
}
