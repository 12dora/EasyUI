"use client";

/**
 * Drop zone wiring: only drags that carry files show the overlay (dragging text or an item inside the page does
 * not). Nested dragenter / dragleave pairs are counted so the overlay does not flicker over child elements.
 * The count can drift when the element under the pointer unmounts mid-drag (windowed rows while scrolling: it never
 * sends its dragleave), so a leave towards an element outside the zone, or no dragover for `DRAG_IDLE_MS`, also ends it.
 */
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";

import { expandDataTransfer, isUploadRejection } from "./file-drop";
import type { DroppedFile, UploadLimits, FileBrowserUploadRejection } from "./types";

export interface FileDropOptions {
  onUpload?: (files: DroppedFile[]) => void;
  onUploadRejected?: (reason: FileBrowserUploadRejection) => void;
  limits?: UploadLimits;
  /** Locked panel: no overlay, and folder expansions still in flight are abandoned (their upload would target a stale folder). */
  disabled?: boolean;
}

export interface FileDrop {
  over: boolean;
  handlers: {
    onDragEnter: (event: DragEvent<HTMLElement>) => void;
    onDragOver: (event: DragEvent<HTMLElement>) => void;
    onDragLeave: (event: DragEvent<HTMLElement>) => void;
    onDrop: (event: DragEvent<HTMLElement>) => void;
  };
}

function carriesFiles(event: DragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

/** Locked panel (wired on the panel root): refuse file drags instead of letting the browser open the dragged file. */
export function refuseFileDrop(event: DragEvent<HTMLElement>): void {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  if (event.dataTransfer && event.type === "dragover") event.dataTransfer.dropEffect = "none";
}

function abortAll(active: Set<AbortController>): void {
  for (const controller of active) controller.abort();
  active.clear();
}

/** Browsers repeat dragover at least every ~550 ms while the pointer rests; silence longer than this means it left. */
export const DRAG_IDLE_MS = 1000;

/** A dragleave whose destination is known and outside the zone (null destination: rely on the count). */
function leavesZone(event: DragEvent<HTMLElement>): boolean {
  const next = event.relatedTarget;
  return next instanceof Node && !event.currentTarget.contains(next);
}

function useDragOverState() {
  const depth = useRef(0);
  const idle = useRef<number | null>(null);
  const [over, setOver] = useState(false);
  const reset = useCallback(() => {
    depth.current = 0;
    if (idle.current !== null) window.clearTimeout(idle.current);
    idle.current = null;
    setOver(false);
  }, []);
  const keep = useCallback(() => {
    if (idle.current !== null) window.clearTimeout(idle.current);
    idle.current = window.setTimeout(reset, DRAG_IDLE_MS);
  }, [reset]);
  const enter = useCallback(() => {
    depth.current += 1;
    setOver(true);
    keep();
  }, [keep]);
  const leave = useCallback(
    (event: DragEvent<HTMLElement>) => {
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0 || leavesZone(event)) reset();
    },
    [reset],
  );
  useEffect(() => () => {
    if (idle.current !== null) window.clearTimeout(idle.current);
  }, []);
  return { over, enter, keep, leave, reset };
}

export function useFileDrop({ onUpload, onUploadRejected, limits, disabled = false }: FileDropOptions): FileDrop {
  const { over, enter, keep, leave, reset } = useDragOverState();
  const enabled = Boolean(onUpload) && !disabled;
  // 文件夹展开是异步的:卸载或面板锁定时放弃在途的几次(迟到的结果不再回调);连续放下的几批各自照常上传。
  const walking = useRef(new Set<AbortController>());
  useEffect(() => {
    const active = walking.current;
    return () => abortAll(active);
  }, []);
  // Locked mid-drag or mid-expansion: drop the overlay, the enter / leave count and pending expansions.
  useEffect(() => {
    if (!disabled) return;
    reset();
    abortAll(walking.current);
  }, [disabled, reset]);

  const onDragEnter = useCallback(
    (event: DragEvent<HTMLElement>) => {
      if (!enabled || !carriesFiles(event)) return;
      event.preventDefault();
      enter();
    },
    [enabled, enter],
  );
  const onDragOver = useCallback(
    (event: DragEvent<HTMLElement>) => {
      if (!enabled || !carriesFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      keep();
    },
    [enabled, keep],
  );
  const onDragLeave = useCallback(
    (event: DragEvent<HTMLElement>) => {
      if (enabled && carriesFiles(event)) leave(event);
    },
    [enabled, leave],
  );
  const onDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      // Drops that carry no files (text, in-page items) are not ours: leave their default behaviour alone.
      if (!enabled || !event.dataTransfer || !carriesFiles(event)) return;
      event.preventDefault();
      reset();
      const controller = new AbortController();
      walking.current.add(controller);
      void expandDataTransfer(event.dataTransfer, limits, controller.signal).then((result) => {
        walking.current.delete(controller);
        if (controller.signal.aborted) return;
        if (isUploadRejection(result)) onUploadRejected?.(result.rejected);
        else if (result.length) onUpload?.(result);
      }, () => {
        walking.current.delete(controller);
        // An unreadable entry (revoked permission, vanished file) aborts this drop; nothing partial is uploaded.
        if (!controller.signal.aborted) onUploadRejected?.("read_failed");
      });
    },
    [enabled, limits, onUpload, onUploadRejected, reset],
  );

  return { over, handlers: { onDragEnter, onDragOver, onDragLeave, onDrop } };
}
