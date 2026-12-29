"use client";

import { useCallback, useMemo, useRef, useState } from "react";

export interface OptimisticCommitOptions {
  /** commit 被拒绝、变更已回滚之后调用(宿主在这里弹错误提示)。 */
  onError?(error: unknown): void;
}

export interface OptimisticList<T> {
  /** 源数据叠加了所有生效中的乐观变更后的列表;没有变更时就是传入的原数组(同一引用)。 */
  items: readonly T[];
  /** 立即隐藏该行并调用 commit;commit 被拒绝则恢复。返回的 Promise 在该次操作落定后 resolve(永不 reject)。 */
  hide(id: string, commit: () => Promise<void>, options?: OptimisticCommitOptions): Promise<void>;
  /** 立即把该行替换成 fn(item) 并调用 commit;commit 被拒绝则恢复。 */
  patch(id: string, fn: (item: T) => T, commit: () => Promise<void>, options?: OptimisticCommitOptions): Promise<void>;
  /** 仍在等 commit 结果的行 id。 */
  pending: ReadonlySet<string>;
}

interface Op<T> {
  key: number;
  id: string;
  /** 缺省表示 hide。 */
  fn?: (item: T) => T;
  status: "pending" | "committed";
  /** 创建时的源数据引用:已 commit 的变更只在这份源数据上有效。 */
  source: readonly T[];
}

function isLive<T>(op: Op<T>, source: readonly T[]): boolean {
  return op.status === "pending" || op.source === source;
}

function groupById<T>(ops: readonly Op<T>[]): Map<string, Op<T>[]> {
  const grouped = new Map<string, Op<T>[]>();
  for (const op of ops) grouped.set(op.id, [...(grouped.get(op.id) ?? []), op]);
  return grouped;
}

function applyOps<T>(items: readonly T[], ops: readonly Op<T>[], getId: (item: T) => string): readonly T[] {
  const live = ops.filter((op) => isLive(op, items));
  if (live.length === 0) return items;
  const grouped = groupById(live);
  const out: T[] = [];
  for (const item of items) {
    const list = grouped.get(getId(item));
    if (!list) out.push(item);
    else if (!list.some((op) => !op.fn)) out.push(list.reduce((acc, op) => (op.fn ? op.fn(acc) : acc), item));
  }
  return out;
}

/**
 * 乐观列表:变更先落到界面,再等服务端确认;失败时精确回到变更前的状态。
 *
 * - 回滚靠「源数据 + 变更栈」派生,不拷贝快照,所以失败只需把那一条变更移出栈,别的 id 的变更不受影响。
 * - 同一 id 上的第二次操作:界面立即叠加,但它的 commit 排在前一次 commit 落定之后再发(串行),
 *   前一次失败只回滚它自己,后一次照常提交。不同 id 之间互相独立、并行提交。
 * - 同一行上 hide 优先于 patch:只要有一条 hide 在生效,该行就保持隐藏,hide 回滚后才显示叠加过 patch 的结果。
 * - 源数据 `items` 换了引用:变更确认(commit resolve)那一刻的源之后才到的新源会让它作废(新源应已包含结果);
 *   commit 期间刷新到的源不算,仍在等待中的变更继续叠加到新源上。
 *   因此宿主应传稳定引用(例如 query 结果),别在渲染里内联 `.filter()` 产生新数组。
 */
export function useOptimisticList<T>(items: readonly T[], getId: (item: T) => string): OptimisticList<T> {
  const [ops, setOps] = useState<readonly Op<T>[]>([]);
  const itemsRef = useRef(items);
  const counterRef = useRef(0);
  const chainsRef = useRef(new Map<string, Promise<void>>());
  // getId 走 ref:宿主传内联函数也不会让派生出的 items 每次渲染换引用。
  const getIdRef = useRef(getId);
  getIdRef.current = getId;

  // 渲染期就更新:commit 若恰好落在「渲染已提交、passive effect 未执行」的空档,确认时盖的必须是新源。
  itemsRef.current = items;

  const run = useCallback(
    (id: string, fn: ((item: T) => T) | undefined, commit: () => Promise<void>, options?: OptimisticCommitOptions) => {
      const key = (counterRef.current += 1);
      const source = itemsRef.current;
      // 顺手清掉随旧源作废的已确认变更,免得栈无限增长。
      setOps((prev) => [...prev.filter((op) => isLive(op, source)), { key, id, fn, status: "pending", source }]);
      // 确认时把 source 重新盖成「此刻的源」:commit 期间刷新到的新源(可能仍含该行)不能让变更失效,
      // 只有确认之后才到的源才会。
      const settle = (ok: boolean) => {
        const current = itemsRef.current; // 在 updater 外取值:updater 可能延后到渲染期才执行
        const confirm = (op: Op<T>): Op<T> => (op.key === key ? { ...op, status: "committed", source: current } : op);
        setOps((prev) => (ok ? prev.map(confirm) : prev.filter((op) => op.key !== key)));
      };
      const reportError = (error: unknown) => {
        try {
          options?.onError?.(error);
        } catch {
          // 宿主的 onError 抛错不能让返回的 Promise reject,也不能断掉同 id 的串行链。
        }
      };
      const prior = chainsRef.current.get(id) ?? Promise.resolve();
      const task = prior
        .then(commit)
        .then(
          () => settle(true),
          (error: unknown) => {
            settle(false);
            reportError(error);
          },
        );
      const link = task.catch(() => undefined);
      chainsRef.current.set(id, link);
      void link.then(() => {
        if (chainsRef.current.get(id) === link) chainsRef.current.delete(id);
      });
      return task;
    },
    [],
  );

  const hide = useCallback(
    (id: string, commit: () => Promise<void>, options?: OptimisticCommitOptions) => run(id, undefined, commit, options),
    [run],
  );
  const patch = useCallback(
    (id: string, fn: (item: T) => T, commit: () => Promise<void>, options?: OptimisticCommitOptions) =>
      run(id, fn, commit, options),
    [run],
  );

  const derived = useMemo(() => applyOps(items, ops, getIdRef.current), [items, ops]);
  const pending = useMemo(() => new Set(ops.filter((op) => op.status === "pending").map((op) => op.id)), [ops]);

  return { items: derived, hide, patch, pending };
}
