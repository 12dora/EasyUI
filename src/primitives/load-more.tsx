"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type Key, type ReactNode, type RefObject } from "react";

import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { Button } from "./button";
import { AppendedList, type ExpandableListTag } from "./expandable-list";
import { LOAD_MORE_LABEL_CATALOG, type LoadMoreLabels } from "./load-more-labels";
import { nearestScrollContainer } from "./scroll-container";

export type { LoadMoreLabels } from "./load-more-labels";

interface LoadMoreBaseProps {
  /** 还有下一页(`useCursorList` 的 `hasMore`)。 */
  hasMore: boolean;
  /** 「加载更多」不可用(`useCursorList` 的 `loadingMore`,含第一页刷新中):按钮按 Button `busy` 呈现 —— 转圈、不可再点、保留焦点;自动加载停观察,落定后重新挂上。 */
  loading?: boolean;
  /** 上一次加载失败(`loadMoreFailed`):按钮换成「加载失败，重试」,点它再拉同一页。 */
  failed?: boolean;
  /**
   * 自上次刷新起已完成的「加载更多」轮数(`useCursorList` 的 `pagesLoaded`;成功即算,最后一页没有新条目也算)。
   * 末页文字「没有更多了」只在它大于 0 时出现:单页列表(没翻过页)到末页整块不渲染。缺省 0。
   */
  pagesLoaded?: number;
  /** 服务端总数;给了才显示「已显示 N / 共 M 条」。宿主乐观移除条目(删除、读掉)时同步减它,计数才不漂。 */
  total?: number;
  /** 拉下一页(`loadMore`)。 */
  onLoadMore: () => void | Promise<unknown>;
  /**
   * 滚到底自动加载:列表底部的哨兵进入滚动口(`nearestScrollContainer`,外壳 `<main>`;没有就是视口)时触发同一个动作。
   * 按钮照常渲染,键盘与读屏用户仍可手动加载;失败后不自动重试。默认 false。
   */
  auto?: boolean;
  labels?: Partial<LoadMoreLabels>;
  locale?: UiLocale;
  className?: string;
  /** 缺省 `load-more`;子部件 `${testId}-button|count|end|status|sentinel`。 */
  testId?: string;
}

export interface LoadMoreFooterProps extends LoadMoreBaseProps {
  /** 已显示条数(「已显示 N / 共 M 条」与空态判断用)。为 0 且没有更多时整块不渲染(空态归列表自己)。 */
  loaded: number;
  items?: never;
  renderItem?: never;
  getKey?: never;
  listAs?: never;
  listClassName?: never;
  motion?: never;
}

export interface LoadMoreListProps<T> extends LoadMoreBaseProps {
  /** 交由 LoadMore 扁平渲染的条目;初始页直接呈现,后续翻页追加的新行按 Reveal / Stagger 规则播一次入场动画。 */
  items: readonly T[];
  /** 与 `items` 搭配的条目渲染函数。 */
  renderItem: (item: T, index: number) => ReactNode;
  /** 已显示条数;省略时取 `items.length`。 */
  loaded?: number;
  getKey?: (item: T, index: number) => Key;
  /** 列表容器标签;缺省 `div`。 */
  listAs?: ExpandableListTag;
  listClassName?: string;
  /** 追加行入场动效覆盖;缺省跟随 `MotionPolicy`。 */
  motion?: MotionProp;
}

export type LoadMoreProps<T = unknown> = LoadMoreFooterProps | LoadMoreListProps<T>;

/** 预取距离:哨兵离滚动口底边还有这么远就开始拉。 */
const AUTO_ROOT_MARGIN = "0px 0px 200px 0px";

/** 一次加载落定后给读屏播报「已加载 N 条」/ 失败文案;`trigger` 记下发起时的条数。 */
function useLoadAnnouncement(loading: boolean, failed: boolean, loaded: number, labels: LoadMoreLabels) {
  const from = useRef<number | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const start = from.current;
    if (loading || start === null) return;
    from.current = null;
    // 被取消(刷新 / 作废收起了加载态)而没有新条目时不播报,不说「已加载 0 条」。
    if (failed) setMessage(labels.failed);
    else if (loaded > start) setMessage(labels.loaded(loaded - start));
  }, [loading, failed, loaded, labels]);
  return {
    message,
    begin: () => {
      from.current = loaded;
      setMessage("");
    },
  };
}

interface AutoTriggerArgs {
  enabled: boolean;
  sentinel: RefObject<HTMLSpanElement | null>;
  trigger: () => void;
  /** 每次加载落定后重新观察:哨兵仍在滚动口里(一页没填满)就接着拉。 */
  round: number;
}

/** IntersectionObserver 哨兵;不支持的环境(单测、老浏览器)只剩按钮。 */
function useAutoTrigger({ enabled, sentinel, trigger, round }: AutoTriggerArgs): void {
  const latest = useRef(trigger);
  useEffect(() => { latest.current = trigger; });
  useEffect(() => {
    const node = sentinel.current;
    if (!enabled || !node || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      latest.current();
    }, { root: nearestScrollContainer(node), rootMargin: AUTO_ROOT_MARGIN });
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled, sentinel, round]);
}

/**
 * 按钮有焦点时到了末页(按钮消失):焦点移到结尾文字,不掉到 `<body>`。
 * 焦点移到别的元素时清掉标记;没有去处的失焦等一个微任务:按钮仍在文档里(用户点了空白处)就清掉,
 * 是按钮被移除引起的(部分浏览器移除节点时发 blur)就保留 —— 布局 effect 在同一次提交里先读到它。
 */
function useEndFocus(hasMore: boolean) {
  const buttonFocused = useRef(false);
  const end = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (hasMore || !buttonFocused.current) return;
    buttonFocused.current = false;
    const active = document.activeElement;
    if (active === null || active === document.body) end.current?.focus({ preventScroll: true });
  }, [hasMore]);
  return {
    end,
    onFocus: () => { buttonFocused.current = true; },
    onBlur: (event: FocusEvent<HTMLButtonElement>) => {
      const node = event.currentTarget;
      if (event.relatedTarget !== null) buttonFocused.current = false;
      else queueMicrotask(() => { if (node.isConnected) buttonFocused.current = false; });
    },
  };
}

function canAutoLoad(auto: boolean, hasMore: boolean, loading: boolean, failed: boolean): boolean {
  return auto && hasMore && !loading && !failed;
}

function isEmptyEnd(hasMore: boolean, loaded: number): boolean {
  return !hasMore && loaded === 0;
}

function LoadMoreSentinel({ auto, hasMore, sentinel, testId }: { auto: boolean; hasMore: boolean; sentinel: RefObject<HTMLSpanElement | null>; testId: string }) {
  if (!auto || !hasMore) return null;
  return <span ref={sentinel} aria-hidden="true" className="block h-px w-full" data-test-id={`${testId}-sentinel`} />;
}

function LoadMoreAction({
  hasMore,
  loading,
  failed,
  labels,
  testId,
  trigger,
  focus,
}: {
  hasMore: boolean;
  loading: boolean;
  failed: boolean;
  labels: LoadMoreLabels;
  testId: string;
  trigger: () => void;
  focus: ReturnType<typeof useEndFocus>;
}) {
  if (hasMore) {
    return (
      <Button
        variant="ghost"
        size="sm"
        busy={loading}
        onClick={trigger}
        onFocus={focus.onFocus}
        onBlur={focus.onBlur}
        className={failed ? "text-[rgb(var(--signal-ink))]" : undefined}
        data-state={failed ? "failed" : undefined}
        testId={`${testId}-button`}
      >
        {failed ? labels.failed : labels.loadMore}
      </Button>
    );
  }
  return (
    <p ref={focus.end} tabIndex={-1} className="text-caption text-ink-faint outline-none" data-test-id={`${testId}-end`}>
      {labels.end}
    </p>
  );
}

function LoadMoreCount({
  hasMore,
  loaded,
  total,
  labels,
  testId,
}: {
  hasMore: boolean;
  loaded: number;
  total: number | undefined;
  labels: LoadMoreLabels;
  testId: string;
}) {
  if (!hasMore || total === undefined) return null;
  return (
    <p className="text-caption text-ink-faint" data-test-id={`${testId}-count`}>
      {labels.count(loaded, total)}
    </p>
  );
}

function shouldShowFooter(hasMore: boolean, loaded: number, pagesLoaded: number): boolean {
  return !isEmptyEnd(hasMore, loaded) && (hasMore || pagesLoaded > 0);
}

function resolveLoadMoreProps<T>(props: LoadMoreProps<T>) {
  return {
    loading: props.loading ?? false,
    failed: props.failed ?? false,
    loaded: props.loaded ?? props.items?.length ?? 0,
    pagesLoaded: props.pagesLoaded ?? 0,
    auto: props.auto ?? false,
    className: props.className ?? "",
    testId: props.testId ?? "load-more",
  };
}

/**
 * 列表底部的「加载更多」:真按钮、加载中转圈(焦点留在按钮上,追加的条目出现在它上方)、失败就地重试、翻过页(`pagesLoaded` > 0)的列表到末页显示「没有更多了」(单页列表不显示)。
 * 已知总数时附「已显示 N / 共 M 条」;每次追加经礼貌播报区告诉读屏「已加载 N 条」。数据配 `useCursorList`。
 */
export function LoadMore<T = unknown>(props: LoadMoreProps<T>) {
  const { hasMore, total, onLoadMore, items, renderItem, getKey, listAs, listClassName, motion, labels: labelsProp, locale } = props;
  const { loading, failed, loaded, pagesLoaded, auto, className, testId } = resolveLoadMoreProps(props);
  const labels = useDefaultLabels(LOAD_MORE_LABEL_CATALOG, labelsProp, locale);
  const announcement = useLoadAnnouncement(loading, failed, loaded, labels);
  const focus = useEndFocus(hasMore);
  const sentinel = useRef<HTMLSpanElement>(null);
  const trigger = () => {
    if (loading || !hasMore) return;
    announcement.begin();
    void onLoadMore();
  };
  useAutoTrigger({ enabled: canAutoLoad(auto, hasMore, loading, failed), sentinel, trigger, round: loaded });
  const footer = shouldShowFooter(hasMore, loaded, pagesLoaded) ? (
    <div className={`flex flex-col items-center gap-1 py-3 ${className}`.trim()} data-part="load-more" data-test-id={testId}>
      <LoadMoreSentinel auto={auto} hasMore={hasMore} sentinel={sentinel} testId={testId} />
      <LoadMoreAction hasMore={hasMore} loading={loading} failed={failed} labels={labels} testId={testId} trigger={trigger} focus={focus} />
      <LoadMoreCount hasMore={hasMore} loaded={loaded} total={total} labels={labels} testId={testId} />
      <span role="status" aria-live="polite" className="sr-only" data-test-id={`${testId}-status`}>{announcement.message}</span>
    </div>
  ) : null;
  if (!items || !renderItem) return footer;
  return (
    <>
      <AppendedList items={items} renderItem={renderItem} getKey={getKey} as={listAs} listClassName={listClassName} motion={motion} testId={testId} />
      {footer}
    </>
  );
}
