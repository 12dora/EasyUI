"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Editor } from "@tiptap/react";
import type { Transaction } from "@tiptap/pm/state";
import { isAllowedImageSrc } from "./markdown-safety";
import type { RichMarkdownImageUpload } from "./types";

export interface ImageUploadOptions {
  editor: Editor | null;
  onUploadImage?: (file: File) => Promise<RichMarkdownImageUpload>;
  onUploadError?: (error: unknown) => void;
  /** Bumped whenever the document is replaced from `value` or the editor is disabled; older uploads are discarded. */
  generationRef: RefObject<number>;
  /** Host-approved image schemes; upload results outside the policy are refused. */
  schemesRef: RefObject<readonly string[]>;
}

export interface ImageUploadApi {
  /** True while at least one upload is in flight. */
  uploading: boolean;
  /** Uploads `files` in order and inserts each image at `pos` (drop point) or the selection at upload start. */
  uploadFiles(files: readonly File[], pos?: number): Promise<void>;
}

/** Raised (via `onUploadError`) when the host's upload returns a source outside the image policy. */
export class UnsupportedImageSourceError extends Error {
  constructor(readonly src: string) {
    super(`Unsupported image source: ${src}`);
    this.name = "UnsupportedImageSourceError";
  }
}

/** Position that follows every transaction, so edits made while uploading don't misplace the image. */
function trackPosition(editor: Editor, start: number) {
  const bookmark = { pos: start };
  const onTransaction = ({ transaction }: { transaction: Transaction }) => {
    bookmark.pos = transaction.mapping.map(bookmark.pos);
  };
  editor.on("transaction", onTransaction);
  return { bookmark, stop: () => editor.off("transaction", onTransaction) };
}

function insertImageAt(editor: Editor, image: RichMarkdownImageUpload, pos: number): void {
  const at = Math.min(Math.max(pos, 0), editor.state.doc.content.size);
  const node = { type: "image", attrs: { src: image.src, alt: image.alt ?? "" } };
  // No focus() and no selection change: an upload finishing must not pull the caret or focus
  // away from wherever the user went meanwhile (the selection is only mapped through the insert).
  editor.chain().insertContentAt(at, node, { updateSelection: false }).run();
}

interface UploadRun {
  editor: Editor;
  upload: (file: File) => Promise<RichMarkdownImageUpload>;
  generation: number;
  generationRef: RefObject<number>;
  schemes: () => readonly string[];
}

/** True while the document the upload started in is still the one on screen and editable. */
function stillValid(run: UploadRun): boolean {
  return !run.editor.isDestroyed && run.editor.isEditable && run.generationRef.current === run.generation;
}

async function uploadSequentially(run: UploadRun, files: readonly File[], start: number): Promise<void> {
  const { bookmark, stop } = trackPosition(run.editor, start);
  try {
    for (const file of files) {
      const image = await run.upload(file);
      if (!stillValid(run)) return;
      if (!isAllowedImageSrc(image.src, run.schemes())) throw new UnsupportedImageSourceError(String(image.src));
      // The bookmark maps with assoc=1, so the next image lands after this one.
      insertImageAt(run.editor, image, bookmark.pos);
    }
  } finally {
    stop();
  }
}

/**
 * Upload pipeline shared by the toolbar button, paste and drop. Callbacks are
 * read through refs so the editor's paste/drop handlers (fixed at creation)
 * always see the host's latest props.
 */
export function useImageUpload(options: ImageUploadOptions): ImageUploadApi {
  const { editor, onUploadImage, onUploadError, generationRef, schemesRef } = options;
  const [pending, setPending] = useState(0);
  const callbacks = useRef({ onUploadImage, onUploadError });
  useEffect(() => {
    callbacks.current = { onUploadImage, onUploadError };
  }, [onUploadImage, onUploadError]);

  const uploadFiles = useCallback(
    async (files: readonly File[], pos?: number) => {
      const upload = callbacks.current.onUploadImage;
      if (!editor || !upload || files.length === 0 || !editor.isEditable) return;
      const run: UploadRun = {
        editor,
        upload,
        generation: generationRef.current,
        generationRef,
        schemes: () => schemesRef.current,
      };
      setPending((count) => count + 1);
      try {
        await uploadSequentially(run, files, pos ?? editor.state.selection.to);
      } catch (error) {
        callbacks.current.onUploadError?.(error);
      } finally {
        setPending((count) => count - 1);
      }
    },
    [editor, generationRef, schemesRef],
  );

  return { uploading: pending > 0, uploadFiles };
}
