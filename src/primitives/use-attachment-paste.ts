"use client";

import type { ClipboardEvent } from "react";

/** 剪贴板里的文件:`files` 优先,部分浏览器只在 `items` 里给(截图粘贴)。 */
function clipboardFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files ?? []);
  if (files.length) return files;
  const fromItems: File[] = [];
  for (const item of Array.from(data.items ?? [])) {
    const file = item.kind === "file" ? item.getAsFile() : null;
    if (file) fromItems.push(file);
  }
  return fromItems;
}

/**
 * 粘贴添加(Ctrl / ⌘+V):事件从字段内获得焦点的控件冒泡到根节点;只在剪贴板带文件时接管
 * (纯文本粘贴照常),文件走与拖拽相同的校验与上传。
 */
export function useAttachmentPaste(enabled: boolean, onFiles: (files: File[]) => void) {
  const onPaste = (event: ClipboardEvent<HTMLElement>) => {
    if (!enabled) return;
    const files = clipboardFiles(event.clipboardData);
    if (!files.length) return;
    event.preventDefault();
    onFiles(files);
  };
  return { onPaste };
}
