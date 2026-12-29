"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AttachmentItem, AttachmentUploadContext, AttachmentUploadProgress } from "./attachment-field";
import type { PendingAttachment } from "./attachment-field-parts";

interface UploadOptions {
  items: readonly AttachmentItem[];
  onChange(next: AttachmentItem[]): void;
  onUpload(file: File, context: AttachmentUploadContext): Promise<AttachmentItem>;
  /** 归属对象标识;变化时取消旧对象的在途上传,并清空待定行。 */
  ownerKey?: string;
  onBusyChange?(busy: boolean): void;
  /** 上传失败的原因文案;null = 用通用的「上传失败」。 */
  describeError(error: unknown): string | null;
}

let tempSeq = 0;
function nextTempId(): string {
  tempSeq += 1;
  return `pending-${tempSeq}`;
}

/** 进行中的上传数在 0 与 >0 之间切换时通知宿主;卸载时若仍在上传,补发 false。 */
function useBusySignal(busy: boolean, onBusyChange: ((busy: boolean) => void) | undefined) {
  const callback = useRef(onBusyChange);
  const reported = useRef(false);
  useLayoutEffect(() => {
    callback.current = onBusyChange;
  }, [onBusyChange]);
  useEffect(() => {
    if (reported.current === busy) return;
    reported.current = busy;
    callback.current?.(busy);
  }, [busy]);
  useEffect(
    () => () => {
      if (reported.current) callback.current?.(false);
    },
    [],
  );
}

/** 0–1 之间取整到百分点;非有限数视为未知(不确定进度)。 */
function percentOf(progress: AttachmentUploadProgress): number | null {
  if (!Number.isFinite(progress.ratio)) return null;
  return Math.round(Math.min(1, Math.max(0, progress.ratio)) * 100);
}

/** 进度到 100% 但请求还没返回 = 服务端处理中(转码、转存网盘等)。百分点不变时返回原行,不触发重绘。 */
function withProgress(row: PendingAttachment, progress: AttachmentUploadProgress): PendingAttachment {
  const percent = percentOf(progress);
  if (row.status === "failed" || percent === null) return row;
  const status = percent >= 100 ? "processing" : "uploading";
  if (row.percent === percent && row.status === status) return row;
  return { ...row, status, percent };
}

/**
 * 每个上传一个 AbortController:取消、移除、归属切换、卸载都走 abort,
 * 已中止的上传结果一律丢弃(宿主不理会 signal 时迟到的结果也不会挂上来)。
 */
function useUploadControllers(ownerKey: string | undefined, onOwnerChange: () => void) {
  const controllers = useRef(new Map<string, AbortController>());
  const abortAll = useCallback(() => {
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
  }, []);
  const lastKey = useRef(ownerKey);
  useLayoutEffect(() => {
    if (lastKey.current === ownerKey) return;
    lastKey.current = ownerKey;
    abortAll();
    onOwnerChange();
  }, [ownerKey, abortAll, onOwnerChange]);
  useEffect(() => abortAll, [abortAll]);
  const start = (tempId: string) => {
    const controller = new AbortController();
    controllers.current.set(tempId, controller);
    return controller.signal;
  };
  const abort = (tempId: string) => {
    controllers.current.get(tempId)?.abort();
    controllers.current.delete(tempId);
  };
  const finish = (tempId: string) => controllers.current.delete(tempId);
  return { start, abort, finish };
}

/**
 * 并行上传 + 本地待定行(上传中 / 处理中 / 失败)。多个上传先后完成时,基于 ref 里的最新列表累加,
 * 避免各自闭包里的旧 `items` 互相覆盖。props.items 变化时同步回 ref。失败行保留文件,可重试。
 */
export function useAttachmentUploads({ items, onChange, onUpload, ownerKey, onBusyChange, describeError }: UploadOptions) {
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const latest = useRef<AttachmentItem[]>([...items]);
  useLayoutEffect(() => {
    latest.current = [...items];
  }, [items]);
  const resetPending = useCallback(() => setPending([]), []);
  const controllers = useUploadControllers(ownerKey, resetPending);

  const commit = (next: AttachmentItem[]) => {
    latest.current = next;
    onChange(next);
  };
  const patch = (tempId: string, update: (row: PendingAttachment) => PendingAttachment) =>
    setPending((rows) => rows.map((row) => (row.tempId === tempId ? update(row) : row)));
  const drop = (tempId: string) => setPending((rows) => rows.filter((row) => row.tempId !== tempId));

  const run = async (tempId: string, file: File) => {
    const signal = controllers.start(tempId);
    const onProgress = (progress: AttachmentUploadProgress) => {
      if (!signal.aborted) patch(tempId, (row) => withProgress(row, progress));
    };
    try {
      const item = await onUpload(file, { signal, onProgress });
      if (signal.aborted) return;
      drop(tempId);
      commit([...latest.current, item]);
    } catch (error) {
      if (!signal.aborted) patch(tempId, (row) => ({ ...row, status: "failed", percent: null, reason: describeError(error) }));
    } finally {
      controllers.finish(tempId);
    }
  };

  const upload = (files: readonly File[]) => {
    const rows = files.map((file): PendingAttachment => ({ tempId: nextTempId(), file, status: "uploading", percent: null, reason: null }));
    setPending((current) => [...current, ...rows]);
    for (const row of rows) void run(row.tempId, row.file);
  };

  const retry = (tempId: string) => {
    const row = pending.find((candidate) => candidate.tempId === tempId);
    if (!row || row.status !== "failed") return;
    patch(tempId, (current) => ({ ...current, status: "uploading", percent: null, reason: null }));
    void run(tempId, row.file);
  };

  /** 取消在途上传或移除失败行:同一个动作。 */
  const dismissPending = (tempId: string) => {
    controllers.abort(tempId);
    drop(tempId);
  };

  const removeItem = (id: string) => commit(latest.current.filter((item) => item.id !== id));

  const activeCount = pending.filter((row) => row.status !== "failed").length;
  useBusySignal(activeCount > 0, onBusyChange);
  return { pending, upload, retry, removeItem, dismissPending };
}
