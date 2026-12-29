import { useMemo, useSyncExternalStore, type ReactNode } from "react";

import type { GalleryRoute } from "./types";

/* ---------- hash 路由:`#/card?break=footer` ---------- */

/** 解析 hash;空 hash 返回空 id(由 App 落到默认页 showcase)。 */
export function parseGalleryHash(hash: string): GalleryRoute {
  const raw = hash.replace(/^#\/?/, "");
  const queryAt = raw.indexOf("?");
  const id = (queryAt === -1 ? raw : raw.slice(0, queryAt)).trim();
  const params = new URLSearchParams(queryAt === -1 ? "" : raw.slice(queryAt + 1));
  return { id, params };
}

function subscribeHash(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function readHash(): string {
  return window.location.hash;
}

export function useGalleryRoute(): GalleryRoute {
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  return useMemo(() => parseGalleryHash(hash), [hash]);
}

/** 页面读取自己的查询参数(如卡片页的 `break=footer` 反例开关)。 */
export function useGalleryParam(name: string): string | null {
  return useGalleryRoute().params.get(name);
}

/* ---------- 维护者视图开关:`?dev=1`,本次访问内记在 sessionStorage ---------- */

export const GALLERY_DEV_STORAGE_KEY = "gallery.dev-mode";

function safeGetStorage(storage: Storage | null | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSetStorage(storage: Storage | null | undefined, key: string, value: string | null): void {
  try {
    if (value === null) storage?.removeItem(key);
    else storage?.setItem(key, value);
  } catch {
    // 隐私模式或无存储环境静默回退
  }
}

/** 解析维护者视图开关:地址栏或 hash 含 `?dev=1` 时开启并记入 sessionStorage;`?dev=0` 时关闭。 */
export function resolveDevMode(search: string, hashParams: URLSearchParams, storage?: Storage | null): boolean {
  const searchParams = new URLSearchParams(search);
  const raw = hashParams.get("dev") ?? searchParams.get("dev");
  if (raw === "1") {
    safeSetStorage(storage, GALLERY_DEV_STORAGE_KEY, "1");
    return true;
  }
  if (raw === "0") {
    safeSetStorage(storage, GALLERY_DEV_STORAGE_KEY, null);
    return false;
  }
  return safeGetStorage(storage, GALLERY_DEV_STORAGE_KEY) === "1";
}

export function useGalleryDevMode(hashParams: URLSearchParams): boolean {
  const search = typeof window === "undefined" ? "" : window.location.search;
  const storage = typeof window === "undefined" ? null : window.sessionStorage;
  return useMemo(() => resolveDevMode(search, hashParams, storage), [search, hashParams, storage]);
}

/* ---------- 页面排版件 ---------- */

export interface DemoProps {
  title: string;
  /** 一句话说明这一组演示什么;可省略。 */
  description?: string;
  testId?: string;
  children: ReactNode;
}

/** 一个演示区块:区块标题 + 内容。页面由若干 Demo 自上而下排列。 */
export function Demo({ title, description, testId, children }: DemoProps) {
  return (
    // data-align-scope="page":每个演示区块在页面级巡检(page-save-buttons)里自成一页 —— 陈列页是多个独立示例的拼盘。
    <section className="flex min-w-0 flex-col gap-2" data-part="gallery-demo" data-align-scope="page" data-test-id={testId}>
      <header className="flex min-w-0 flex-col gap-0.5">
        <h2 className="text-section-title font-semibold text-ink">{title}</h2>
        {description ? <p className="max-w-[40em] text-body text-ink-soft">{description}</p> : null}
      </header>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export interface VariantProps {
  /** 变体名,如「默认」「加载中」「长文本」「小号」。 */
  label: string;
  className?: string;
  children: ReactNode;
}

/** 单个变体:上方小标签 + 内容。 */
export function Variant({ label, className = "", children }: VariantProps) {
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${className}`.trim()} data-part="gallery-variant" data-align-scope="page">
      <div className="text-caption text-ink-faint">{label}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export interface StateGridProps {
  /** 最宽时的列数;窄工作区自动降到一列 / 两列。 */
  columns?: 2 | 3 | 4;
  children: ReactNode;
}

// 类名必须是字面量,Tailwind 才扫描得到。
const STATE_GRID_COLUMNS: Record<NonNullable<StateGridProps["columns"]>, string> = {
  2: "ws-md:grid-cols-2",
  3: "ws-md:grid-cols-2 ws-xl:grid-cols-3",
  4: "ws-md:grid-cols-2 ws-xl:grid-cols-4",
};

/** 状态矩阵:把空 / 加载 / 错误 / 长文本 / 尺寸等变体并排摆放。 */
export function StateGrid({ columns = 3, children }: StateGridProps) {
  return (
    <div className={`grid grid-cols-1 gap-4 ${STATE_GRID_COLUMNS[columns]}`} data-part="gallery-state-grid">
      {children}
    </div>
  );
}
