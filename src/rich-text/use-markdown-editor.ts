"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor, type Editor } from "@tiptap/react";
import type { EditorView } from "@tiptap/pm/view";
import { createMarkdownExtensions } from "./extensions";
import { imageFilesFrom, loadMarkdown, readMarkdown } from "./markdown-io";
import type { ImageUploadApi } from "./use-image-upload";

export interface MarkdownEditorOptions {
  value: string;
  onChange(markdown: string): void;
  placeholder?: string;
  disabled: boolean;
  /** Extra image source schemes accepted besides http(s), e.g. `["attachment:"]`. */
  allowedImageSchemes?: readonly string[];
  /** Attributes for the contenteditable element (id, aria-*). */
  attributes: Record<string, string>;
}

type UploadFiles = ImageUploadApi["uploadFiles"];

/** Paste/drop handlers fixed at editor creation; they reach the latest uploader through a ref. */
function createFileHandlers(uploader: { current: UploadFiles | null }) {
  return {
    handlePaste(_view: EditorView, event: ClipboardEvent): boolean {
      const files = imageFilesFrom(event.clipboardData);
      if (files.length === 0 || !uploader.current) return false;
      event.preventDefault();
      void uploader.current(files);
      return true;
    },
    handleDrop(view: EditorView, event: DragEvent, _slice: unknown, moved: boolean): boolean {
      const files = moved ? [] : imageFilesFrom(event.dataTransfer);
      if (files.length === 0 || !uploader.current) return false;
      event.preventDefault();
      const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
      void uploader.current(files, pos);
      return true;
    },
  };
}

/**
 * Runs an editor command after React's commit: commands that create or update
 * React node views call flushSync, which must not run inside an effect flush.
 */
function afterCommit(editor: Editor | null, run: (editor: Editor) => void): void {
  if (!editor) return;
  queueMicrotask(() => {
    if (!editor.isDestroyed) run(editor);
  });
}

/**
 * Owns the Tiptap instance and the Markdown value contract:
 * - user edits emit Markdown through `onChange`;
 * - initial load and external `value` changes replace the document silently
 *   (no `onChange`, no undo step), and are skipped when `value` is just the
 *   echo of the last emitted Markdown — so typing never resets the cursor;
 * - every such replacement, and every switch to disabled, bumps `generationRef`,
 *   so in-flight uploads know the document they were started in is gone.
 */
export function useMarkdownEditor(options: MarkdownEditorOptions) {
  const { value, onChange, placeholder, disabled, attributes, allowedImageSchemes } = options;
  const onChangeRef = useRef(onChange);
  const placeholderRef = useRef(placeholder ?? "");
  const schemesRef = useRef<readonly string[]>(allowedImageSchemes ?? []);
  const generationRef = useRef(0);
  const uploaderRef = useRef<UploadFiles | null>(null);
  const syncedRef = useRef<{ editor: Editor; value: string } | null>(null);

  const [extensions] = useState(() =>
    createMarkdownExtensions({
      getPlaceholder: () => placeholderRef.current,
      getAllowedImageSchemes: () => schemesRef.current,
    }),
  );
  const [fileHandlers] = useState(() => createFileHandlers(uploaderRef));
  const attributesKey = JSON.stringify(attributes);
  // Keyed by content so a fresh `attributes` object per render does not push new view props.
  const editorProps = useMemo(
    () => ({ attributes: JSON.parse(attributesKey) as Record<string, string>, ...fileHandlers }),
    [attributesKey, fileHandlers],
  );

  const editor = useEditor({
    extensions,
    editorProps,
    editable: !disabled,
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    onUpdate: ({ editor: current }) => {
      const markdown = readMarkdown(current);
      syncedRef.current = { editor: current, value: markdown };
      onChangeRef.current(markdown);
    },
  });

  useEffect(() => {
    onChangeRef.current = onChange;
    placeholderRef.current = placeholder ?? "";
    schemesRef.current = allowedImageSchemes ?? [];
  }, [onChange, placeholder, allowedImageSchemes]);

  useEffect(() => {
    // Disabling invalidates in-flight uploads for good: re-enabling must not revive them.
    if (disabled) generationRef.current += 1;
    // Deferred: node views re-render with flushSync, which React forbids inside its commit phase.
    afterCommit(editor, (current) => current.setEditable(!disabled, false));
  }, [editor, disabled]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const synced = syncedRef.current;
    if (synced?.editor === editor && synced.value === value) return;
    if (synced?.editor !== editor || readMarkdown(editor) !== value) {
      generationRef.current += 1;
      afterCommit(editor, (current) => loadMarkdown(current, value, { allowedImageSchemes: schemesRef.current }));
    }
    syncedRef.current = { editor, value };
  }, [editor, value]);

  return { editor, uploaderRef, generationRef, schemesRef };
}
