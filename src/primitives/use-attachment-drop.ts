"use client";

import { useState, type DragEvent } from "react";

/** 拖拽添加 + 高亮:只在可编辑时生效,离开或放下即清除高亮。 */
export function useAttachmentDrop(enabled: boolean, onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!enabled) return;
    event.preventDefault();
    setOver(true);
  };
  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setOver(false);
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!enabled) return;
    event.preventDefault();
    setOver(false);
    onFiles(Array.from(event.dataTransfer?.files ?? []));
  };
  return { over, handlers: { onDragOver, onDragLeave, onDrop } };
}
