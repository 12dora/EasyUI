"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import { AppErrorState, type AppErrorKind } from "./app-error-state";
import { AsyncStateTransition, type AsyncSurfaceState } from "./async-state-transition";
import { PageLoadingSkeleton, type PageLoadingVariant } from "./page-loading";
import { useSkeletonDelay } from "./skeleton-delay";
import { useDelayedFlag } from "./use-delayed-flag";

/** 延迟内的骨架:占位但不可见(visibility 保留版式,不可聚焦 / 不被读到)。 */
const HIDDEN = { visibility: "hidden" } as const;

interface PageStateProps {
  /** 加载骨架;已有 `error` / `kind` 时错误态优先(重新请求期间不把错误藏起来)。 */
  loading?: boolean;
  /** 出错时的标题(渲染为 `unexpected` 兜底态)。 */
  error?: ReactNode;
  /**
   * 兜底态类别:给了就渲染对应的 `AppErrorState`(`notFound` / `forbidden` / `auth` / `resourceUnavailable` …)而不是 children,
   * 标题 / 说明取 `title` / `description`;无权限用 `forbidden`,不要借 `notFound`(会显示 404)。不给则渲染 children。
   */
  kind?: AppErrorKind;
  /** `kind` 兜底态的标题。 */
  title?: ReactNode;
  /** `kind` 兜底态的说明。 */
  description?: ReactNode;
  fallbackActions?: ReactNode;
  /** 加载骨架的形态,缺省 `list`;与页面真实版式一致时过渡不跳(详情 / 表单 / 左右分栏)。 */
  loadingVariant?: PageLoadingVariant;
  children: ReactNode;
  /**
   * 状态切换外壳(`.easy-async-state`)的类。children 有多个、且父级用 `ui-stack*` 间距时,把同一个类写在这里
   * (如 `className="ui-stack-lg"`),子元素之间才保持父级的纵向间距 —— 外壳不是父级的直接子元素链,父级的 `> * + *` 规则管不到它们。
   */
  className?: string;
  /** 兜底态的测试标识:加载 `${testId}-loading`、出错 / `kind` 兜底态 `${testId}-error`。 */
  testId?: string;
}

interface SurfaceMemo {
  state: AsyncSurfaceState;
  skeletonVisible: boolean;
}

interface PageSurface {
  state: AsyncSurfaceState;
  skeletonVisible: boolean;
  /** 上一帧骨架还没出现就结束加载:直接换内容,不为看不见的占位播淡出。 */
  instant: boolean;
}

/**
 * 表面状态:出错 / `kind` 兜底态优先;加载只延迟「骨架」,状态本身立即进入 loading(兜底操作 / 占位版式立刻在)。
 * 已经显示过内容(ready)时重新加载:延迟期间继续显示原内容(不塌陷、不闪),超过延迟才切到骨架。
 */
function usePageSurface(failed: boolean, loading: boolean): PageSurface {
  const delayed = useDelayedFlag(loading && !failed, useSkeletonDelay());
  const last = useRef<SurfaceMemo>({ state: "loading", skeletonVisible: false });
  const prev = last.current;
  let state: AsyncSurfaceState = "ready";
  if (failed) state = "error";
  else if (loading) state = delayed || prev.state !== "ready" ? "loading" : "ready";
  const skeletonVisible = state === "loading" && delayed;
  useLayoutEffect(() => {
    last.current = { state, skeletonVisible };
  });
  const instant = state === "ready" && prev.state === "loading" && !prev.skeletonVisible;
  return { state, skeletonVisible, instant };
}

/**
 * 加载骨架 ↔ 内容 ↔ 兜底态用 `AsyncStateTransition` 淡入淡出(只动 opacity,跟随 MotionPolicy,减少动态 / none 时直接切换;
 * 淡出期间旧内容 inert)。骨架沿用库的缺省延迟(`useSkeletonDelay`,200ms):延迟内骨架已挂载但不可见(占住版式),
 * 加载快于延迟时直接换成内容。
 */
export function PageState({ loading, error, kind, title, description, fallbackActions, loadingVariant, children, className, testId }: PageStateProps) {
  const part = (name: string) => (testId ? `${testId}-${name}` : undefined);
  const renderFallback = (content: ReactNode) => (
    <>
      {fallbackActions && <div className="mb-4">{fallbackActions}</div>}
      {content}
    </>
  );
  const failed = Boolean(error) || Boolean(kind);
  const surface = usePageSurface(failed, Boolean(loading));
  const errorView = error ? (
    <AppErrorState kind="unexpected" size="page" title={error} testId={part("error")} />
  ) : (
    kind && <AppErrorState kind={kind} size="page" title={title} description={description} testId={part("error")} />
  );
  const skeleton = (
    <div className={surface.skeletonVisible ? "easy-motion-fade" : undefined} style={surface.skeletonVisible ? undefined : HIDDEN} aria-hidden={surface.skeletonVisible ? undefined : true} data-part="page-skeleton">
      <PageLoadingSkeleton variant={loadingVariant} testId={part("loading")} />
    </div>
  );
  return (
    <AsyncStateTransition
      state={surface.state}
      loading={renderFallback(skeleton)}
      ready={children}
      error={renderFallback(errorView)}
      className={className}
      motion={surface.instant ? "none" : undefined}
    />
  );
}
