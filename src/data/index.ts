/**
 * `@easy-enterprise/ui/data` — 数据加载与交互模式钩子(不含界面):
 * 切换时保留旧内容的 useAsyncData、乐观更新 useOptimisticList、长任务 useLongTask、游标分页 useCursorList。
 */
export { useAsyncData, clearAsyncDataCache, invalidateAsyncData, prefetchAsyncData, readAsyncData, replaceAsyncData } from "./use-async-data";
export type { AsyncData, AsyncDataOptions, PrefetchAsyncDataOptions } from "./use-async-data";
export { useOptimisticList, type OptimisticList, type OptimisticCommitOptions } from "./use-optimistic-list";
export {
  useLongTask,
  type LongTask,
  type LongTaskContext,
  type LongTaskOptions,
  type LongTaskPhase,
} from "./use-long-task";
export { withSignal, withSignalArgs } from "./with-signal";
export { useCursorList, type CursorList, type CursorListOptions, type CursorListState, type CursorPage } from "./use-cursor-list";
