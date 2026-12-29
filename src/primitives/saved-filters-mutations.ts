"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useOptimisticList } from "../data/use-optimistic-list";
import { toast } from "../toast";
import type { SavedFilterBarLabels } from "./saved-filters-labels";
import type { SavedFilter } from "./saved-filters-store";

/** 变更回调可同步(本地存储)也可返回 Promise(服务端);Promise 被拒绝 = 失败,界面回滚并提示。 */
type MaybePromise<T> = T | Promise<T>;

export interface SavedFilterMutationHandlers<Q> {
  /**
   * 保存当前查询为新条目。返回新条目且它还不在 `items` 里时,临时胶囊留到 `items` 下一次换引用(服务端刷新无空档);
   * 那一次刷新无论是否含该 id 都撤掉临时胶囊,不会因视图过滤等原因永久停在「保存中」。返回 void 时落定即撤。
   */
  onSave?: (label: string) => MaybePromise<SavedFilter<Q> | void>;
  onRename?: (item: SavedFilter<Q>, label: string) => MaybePromise<void>;
  onRemove?: (item: SavedFilter<Q>) => MaybePromise<void>;
  /** 撤销删除:把条目放回原位置;不给则删除后不出撤销提示。 */
  onRestore?: (item: SavedFilter<Q>, index: number) => MaybePromise<void>;
  /** 按 `onSave` 拒绝的原因给失败提示(如已达上限);返回 undefined 用目录文案 `labels.saveFailed`。 */
  saveErrorMessage?: (error: unknown) => string | undefined;
}

/** 保存中的临时胶囊;`savedId` = 回调已落定并返回的新条目 id。 */
export interface PendingSave {
  key: string;
  label: string;
  savedId?: string;
}

/** 内部记录:`awaiting` = 落定那一刻的 `items` 引用,`items` 换引用即撤掉该胶囊。 */
interface PendingEntry extends PendingSave {
  awaiting?: readonly unknown[];
}

/** 仍需显示的临时胶囊:未落定,或落定后 `items` 还没换过引用。 */
function stillPending(entry: PendingEntry, items: readonly unknown[]): boolean {
  return !entry.savedId || entry.awaiting === items;
}

function settled<T>(run: () => MaybePromise<T>): Promise<T> {
  try {
    return Promise.resolve(run());
  } catch (error) {
    return Promise.reject(error);
  }
}

/** 回调返回的新条目 id;返回 void 时为空。 */
function createdId(value: unknown): string | undefined {
  if (!value || typeof value !== "object" || !("id" in value)) return undefined;
  return typeof value.id === "string" ? value.id : undefined;
}

/**
 * 保存:先出临时胶囊,失败移除并提示;成功且新条目已在 `items` 里 → 立即撤;
 * 否则等 `items` 下一次换引用再撤(确定性规则,不用计时器)。
 */
function usePendingSaves<Q>(items: readonly SavedFilter<Q>[], onSave: SavedFilterMutationHandlers<Q>["onSave"], failed: (error: unknown) => string) {
  const [pending, setPending] = useState<readonly PendingEntry[]>([]);
  const counter = useRef(0);
  const latest = useRef(items);
  useEffect(() => {
    latest.current = items;
    setPending((prev) => {
      const next = prev.filter((entry) => stillPending(entry, items));
      return next.length === prev.length ? prev : next;
    });
  }, [items]);
  const save = useCallback(
    (label: string) => {
      if (!onSave) return;
      const key = `pending-${(counter.current += 1)}`;
      setPending((prev) => [...prev, { key, label }]);
      const drop = () => setPending((prev) => prev.filter((entry) => entry.key !== key));
      settled(() => onSave(label)).then(
        (created) => {
          const savedId = createdId(created);
          const awaiting = latest.current;
          if (!savedId || awaiting.some((item) => item.id === savedId)) drop();
          else setPending((prev) => prev.map((entry) => (entry.key === key ? { ...entry, savedId, awaiting } : entry)));
        },
        (error: unknown) => {
          drop();
          toast.error(failed(error));
        },
      );
    },
    [onSave, failed],
  );
  const visible: PendingSave[] = pending.filter((entry) => stillPending(entry, items)).map(({ key, label, savedId }) => ({ key, label, savedId }));
  return { pending: visible, save };
}

/**
 * 撤销提示的生命周期:记下仍可能在屏上的提示 id,范围(`scope`)变化或条卸载时一并撤掉,
 * 不让上一个账号 / 视图的「撤销」留在新范围里。
 */
function useUndoToasts(scope: string | undefined) {
  const ids = useRef(new Set<string>());
  useEffect(() => {
    const open = ids.current;
    return () => {
      open.forEach((id) => toast.dismiss(id));
      open.clear();
    };
  }, [scope]);
  return ids;
}

/**
 * 已保存筛选的乐观变更:删除 / 重命名经 `useOptimisticList` 先落到界面、失败精确回滚并 toast 提示;
 * 删除成功时出撤销提示(宿主给了 `onRestore`),删除失败、范围变化或卸载时撤掉撤销提示。
 */
export function useSavedFilterMutations<Q>(items: readonly SavedFilter<Q>[], handlers: SavedFilterMutationHandlers<Q>, labels: SavedFilterBarLabels, scope?: string) {
  const { items: shown, hide, patch, pending: busyIds } = useOptimisticList(items, (item) => item.id);
  const { saveErrorMessage } = handlers;
  const saveFailed = useCallback((error: unknown) => saveErrorMessage?.(error) ?? labels.saveFailed, [saveErrorMessage, labels.saveFailed]);
  const { pending, save } = usePendingSaves(items, handlers.onSave, saveFailed);
  const undoIds = useUndoToasts(scope);
  const { onRemove, onRename, onRestore } = handlers;

  const remove = useCallback(
    (item: SavedFilter<Q>) => {
      if (!onRemove) return;
      const index = items.findIndex((entry) => entry.id === item.id);
      let removed: Promise<boolean> = Promise.resolve(false);
      let undoId: string | null = null;
      // 撤销链在删除落定之后:删除请求未完成时点撤销,恢复请求也排在它后面,服务端不会「先恢复后删除」。
      const restore = () => {
        if (undoId) undoIds.current.delete(undoId);
        if (!onRestore) return;
        void removed.then((ok) => (ok ? settled(() => onRestore(item, index)) : undefined)).catch(() => toast.error(labels.restoreFailed));
      };
      undoId = onRestore ? toast.undo(labels.removed(item.label), restore, { label: labels.undo }) : null;
      if (undoId) undoIds.current.add(undoId);
      let failed = false;
      removed = hide(item.id, () => settled(() => onRemove(item)), {
        onError: () => {
          failed = true;
          if (undoId) {
            undoIds.current.delete(undoId);
            toast.dismiss(undoId);
          }
          toast.error(labels.removeFailed);
        },
      }).then(() => !failed);
    },
    [items, hide, onRemove, onRestore, labels, undoIds],
  );

  const rename = useCallback(
    (item: SavedFilter<Q>, label: string) => {
      if (!onRename) return;
      void patch(item.id, (entry) => ({ ...entry, label }), () => settled(() => onRename(item, label)), { onError: () => toast.error(labels.renameFailed) });
    },
    [patch, onRename, labels],
  );

  return { items: shown, busyIds, pending, save, remove, rename };
}
