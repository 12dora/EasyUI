"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../primitives/button";
import { Skeleton } from "../primitives/skeleton";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { createDisplayUrlCache, isPassthroughSrc, type DisplayUrlCache } from "./display-url-cache";
import { PROTECTED_IMAGE_LABEL_CATALOG, type ProtectedImageLabels } from "./protected-image-labels";
import { protectedSrcKey } from "./protected-src";

/**
 * 只能带 `Authorization` 头取的图片: 宿主 `load` 取 Blob, 库经 `DisplayUrlCache` 换成 blob URL 显示。
 * 库从不读 token / API 地址; 401、登出(`cache.clear()`)都由宿主处理。
 */
export interface ProtectedImageProps {
  /** `attachment:<id>`、接口路径, 或 http(s) / data / blob(直接显示, 不调 `load`)。 */
  src: string;
  /** 读屏名; 传 `""` 表示装饰图, 失败时不显示 `[alt]`。 */
  alt: string;
  /**
   * 非直连 src 时必传。`attachment:<id>` 传入 id, 其余传去首尾空白的 src。
   * `signal` 在卸载 / 换图 / 重试、且没有别的组件在等同一张图时中止: 请传给 `fetch`。
   * 注意 `fetch` 遇 401 / 500 也会 resolve: 宿主应检查 `response.ok` 并 reject; 未检查时图片解码失败也会进入失败态。
   */
  load?: (idOrSrc: string, signal: AbortSignal) => Promise<Blob>;
  /**
   * 缺省用模块级共享缓存(`getDefaultDisplayUrlCache()`)。
   * 必须是稳定实例(模块常量 / `useMemo`): 写成内联 `cache={createDisplayUrlCache()}` 每次渲染都会重新加载。
   */
  cache?: DisplayUrlCache;
  /** 同时决定图片与加载占位的尺寸(如 `h-8 w-8`); 缺省占位为 `h-32 w-full`。 */
  className?: string;
  testId?: string;
  /** 加载失败时的内容, 缺省为弱化的 `[alt]`(alt 为空时不显示文字)。 */
  fallback?: ReactNode;
  /** 失败时显示「重试」按钮, 默认 true。图片放在按钮 / 链接里(如 ProtectedImageGallery 的缩略图)时传 false, 避免按钮套按钮。 */
  retry?: boolean;
  labels?: ProtectedImageLabels;
  locale?: UiLocale;
}

let defaultCache: DisplayUrlCache | null = null;

/** 模块级共享缓存(首次调用时创建, SSR 不触发)。登出时宿主调用 `getDefaultDisplayUrlCache().clear()`。 */
export function getDefaultDisplayUrlCache(): DisplayUrlCache {
  defaultCache ??= createDisplayUrlCache();
  return defaultCache;
}

type LoadState = { key: string; status: "pending" | "failed" } | { key: string; status: "ready"; url: string };

/** 卸载 / 换 src / 重试时: 已取到的引用立即 release; 仍在加载的结果到达后直接 release, 不再更新状态。 */
function useProtectedUrl(key: string, enabled: boolean, load: ProtectedImageProps["load"], cache: DisplayUrlCache, attempt: number): LoadState {
  const [state, setState] = useState<LoadState>({ key, status: "pending" });
  /** 宿主常传内联箭头函数; 只随 key / cache / 重试重新加载, 不随 load 身份变化。 */
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  useEffect(() => {
    const load = loadRef.current;
    if (!enabled) return;
    if (!load || key === "") {
      setState({ key, status: "failed" });
      return;
    }
    let active = true;
    let release: (() => void) | null = null;
    const controller = new AbortController();
    setState({ key, status: "pending" });
    cache.acquire(key, (signal) => load(key, signal), { signal: controller.signal }).then(
      (handle) => {
        if (!active) return handle.release();
        release = handle.release;
        setState(handle.url ? { key, status: "ready", url: handle.url } : { key, status: "failed" });
      },
      () => {
        if (active) setState({ key, status: "failed" });
      },
    );
    return () => {
      active = false;
      controller.abort();
      release?.();
    };
  }, [key, enabled, cache, attempt]);
  return state.key === key ? state : { key, status: "pending" };
}

function part(testId: string | undefined, name: string): string | undefined {
  return testId ? `${testId}-${name}` : undefined;
}

interface FailedProps {
  alt: string;
  fallback: ReactNode;
  retryLabel: string;
  /** false = 不显示重试按钮。 */
  retryable: boolean;
  onRetry(): void;
  className: string;
  testId?: string;
}

function ProtectedImageFailed({ alt, fallback, retryLabel, retryable, onRetry, className, testId }: FailedProps) {
  const text = alt === "" ? null : `[${alt}]`;
  return (
    <span className={`inline-flex items-center gap-1 text-caption text-ink-faint ${className}`.trim()} data-test-id={part(testId, "fallback")}>
      {fallback ?? text}
      {retryable && (
        <Button variant="ghost" size="xs" onClick={onRetry} testId={part(testId, "retry")}>
          {retryLabel}
        </Button>
      )}
    </span>
  );
}

function ProtectedImagePending({ label, className, testId }: { label: string; className: string; testId?: string }) {
  return (
    <span role="img" aria-label={label} aria-busy="true" className={`inline-block ${className || "h-32 w-full"}`} data-test-id={part(testId, "pending")}>
      <Skeleton shape="rect" width="100%" height="100%" />
    </span>
  );
}

function displayUrl(direct: boolean, text: string, state: LoadState): string {
  if (direct) return text;
  return state.status === "ready" ? state.url : "";
}

export function ProtectedImage({ src, alt, load, cache, className = "", testId, fallback, retry: retryable, labels, locale }: ProtectedImageProps) {
  const l = useDefaultLabels(PROTECTED_IMAGE_LABEL_CATALOG, labels, locale);
  const text = src.trim();
  const direct = isPassthroughSrc(text);
  const key = protectedSrcKey(text);
  const store = cache ?? getDefaultDisplayUrlCache();
  const [attempt, setAttempt] = useState(0);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const state = useProtectedUrl(key, !direct, load, store, attempt);
  const url = displayUrl(direct, text, state);
  const retry = () => {
    if (!direct && brokenUrl !== null) store.drop(key);
    setBrokenUrl(null);
    setAttempt((n) => n + 1);
  };
  if (url && url !== brokenUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- blob / 宿主任意域名, 不走 next/image 域名白名单
    return <img key={attempt} src={url} alt={alt} className={className || undefined} data-test-id={testId} onError={() => setBrokenUrl(url)} />;
  }
  if (!url && state.status === "pending") return <ProtectedImagePending label={alt || l.loading} className={className} testId={testId} />;
  return <ProtectedImageFailed alt={alt} fallback={fallback} retryLabel={l.retry} retryable={retryable !== false} onRetry={retry} className={className} testId={testId} />;
}
