import type { Editor, JSONContent } from "@tiptap/react";
import { LINK_PROTOCOLS, isInlineTextblock, sanitizeDoc, type ContentPolicy } from "./markdown-safety";

/**
 * Pure Markdown ⇄ editor helpers. Kept free of React so they can be unit-tested
 * without mounting ProseMirror.
 */

const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:/i;
const BARE_HOST_PATTERN = /^[^\s/?#]+\.[^\s/?#]+/;

/** True when `href` is an absolute http(s) or mailto URL. */
export function isSafeLinkHref(href: string): boolean {
  try {
    return LINK_PROTOCOLS.includes(new URL(href).protocol);
  } catch {
    return false;
  }
}

/**
 * Normalizes user input for a link: trims, prefixes `https://` onto a bare
 * host (`example.com/a`), and returns `null` for anything that is not an
 * http(s)/mailto URL (javascript:, data:, relative paths, …).
 */
export function normalizeLinkHref(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const candidate =
    !SCHEME_PATTERN.test(trimmed) && BARE_HOST_PATTERN.test(trimmed) ? `https://${trimmed}` : trimmed;
  return isSafeLinkHref(candidate) ? candidate : null;
}

/** Image files carried by a paste/drop `DataTransfer`, in order. */
export function imageFilesFrom(data: DataTransfer | null | undefined): File[] {
  if (!data) return [];
  return Array.from(data.files ?? []).filter((file) => file.type.startsWith("image/"));
}

function isImage(node: JSONContent): boolean {
  return node.type === "image";
}

/** Splits one textblock around its image children: text runs stay in copies of the block, images become blocks. */
function splitTextblock(node: JSONContent): JSONContent[] {
  const out: JSONContent[] = [];
  let run: JSONContent[] = [];
  const flush = () => {
    const text = run.filter((child) => child.type !== "text" || (child.text ?? "").trim() !== "");
    if (text.length > 0) out.push({ ...node, content: run });
    run = [];
  };
  for (const child of node.content ?? []) {
    if (isImage(child)) {
      flush();
      out.push(child);
    } else {
      run.push(child);
    }
  }
  flush();
  return out;
}

function normalizeNode(node: JSONContent): JSONContent[] {
  if (isInlineTextblock(node) && node.content?.some(isImage)) {
    return splitTextblock(node);
  }
  if (!node.content) return [node];
  const content = node.content.flatMap(normalizeNode);
  // `listItem` must start with a paragraph; keep it valid when its first paragraph was only an image.
  if (node.type === "listItem" && content[0]?.type !== "paragraph") content.unshift({ type: "paragraph" });
  return [{ ...node, content }];
}

/**
 * The image node is a block, but Markdown allows `text ![](src) text` inside a
 * paragraph and the parser keeps such images inline — an invalid document for
 * ProseMirror. Move those images onto their own block, between the text runs.
 */
export function normalizeImageBlocks(doc: JSONContent): JSONContent {
  if (!doc.content) return doc;
  const content = doc.content.flatMap(normalizeNode);
  return { ...doc, content: content.length > 0 ? content : [{ type: "paragraph" }] };
}

/**
 * Parses Markdown with the editor's own Markdown manager, drops links / images
 * outside the URL policy, and repairs inline images.
 */
export function markdownToDoc(editor: Editor, markdown: string, policy: ContentPolicy): JSONContent {
  const manager = editor.markdown;
  if (!manager) throw new Error("RichMarkdownEditor: Markdown extension is not registered");
  return normalizeImageBlocks(sanitizeDoc(manager.parse(markdown), policy));
}

/**
 * Replaces the document from Markdown without emitting `update` and without an
 * undo step (initial load / external value sync are not user edits).
 */
export function loadMarkdown(editor: Editor, markdown: string, policy: ContentPolicy): void {
  const doc = markdownToDoc(editor, markdown, policy);
  editor.chain().setMeta("addToHistory", false).setContent(doc, { emitUpdate: false }).run();
}

/**
 * Markdown of the current document; an empty editor yields "". Trailing blank
 * lines are dropped: the trailing-node plugin keeps an empty paragraph after a
 * final heading/image/list, which serializes as meaningless "\n\n"; leading
 * blank lines (a table at the top serializes with one) are dropped too.
 */
export function readMarkdown(editor: Editor): string {
  return editor.getMarkdown().replace(/^\n+/, "").replace(/\s+$/, "");
}
