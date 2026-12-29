/**
 * Shared harness for the RichMarkdownEditor behavior tests (test-only module).
 */
import { act } from "react";
import type { Editor } from "@tiptap/react";
import { vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { RichMarkdownEditor } from "./rich-markdown-editor";
import type { RichMarkdownEditorLabels, RichMarkdownEditorProps } from "./types";

export const LABELS: RichMarkdownEditorLabels = {
  toolbar: "Formatting",
  undo: "Undo",
  redo: "Redo",
  heading2: "Heading 2",
  heading3: "Heading 3",
  bold: "Bold",
  italic: "Italic",
  strike: "Strikethrough",
  code: "Inline code",
  bulletList: "Bulleted list",
  orderedList: "Numbered list",
  blockquote: "Quote",
  codeBlock: "Code block",
  link: "Link",
  image: "Image",
  horizontalRule: "Divider",
  table: "Table",
  tableTools: "Table tools",
  tableAddRow: "Add row",
  tableAddColumn: "Add column",
  tableDeleteRow: "Delete row",
  tableDeleteColumn: "Delete column",
  tableDelete: "Delete table",
  linkPrompt: "URL",
  linkApply: "Apply",
  linkRemove: "Remove link",
  linkCancel: "Cancel",
  linkInvalid: "Enter an http(s) or mailto link",
  uploading: "Uploading…",
  imageAlt: "Image",
};

/** Defaults: empty value, mock onChange, English labels, `attachment:` images allowed. */
export function renderEditor(overrides: Partial<RichMarkdownEditorProps> = {}) {
  const props: RichMarkdownEditorProps = {
    value: "",
    onChange: vi.fn(),
    labels: LABELS,
    allowedImageSchemes: ["attachment:"],
    ...overrides,
  };
  return <RichMarkdownEditor {...props} />;
}

export async function mountRte(overrides: Partial<RichMarkdownEditorProps> = {}): Promise<MountedView> {
  const view = await mount(renderEditor(overrides));
  await settle();
  return view;
}

export function contentOf(host: ParentNode): HTMLElement {
  const el = host.querySelector(".easy-rte-content");
  if (!(el instanceof HTMLElement)) throw new Error("Missing editor content element");
  return el;
}

/** Tiptap stores the instance on its root element; tests use it to place the selection. */
export function editorOf(host: ParentNode): Editor {
  const editor = (contentOf(host) as HTMLElement & { editor?: Editor }).editor;
  if (!editor) throw new Error("Missing editor instance");
  return editor;
}

export function button(host: ParentNode, key: string): HTMLButtonElement {
  const el = host.querySelector(`[data-test-id='rte-${key}']`);
  if (!(el instanceof HTMLButtonElement)) throw new Error(`Missing toolbar button ${key}`);
  return el;
}

export async function pickFile(host: ParentNode, file: File): Promise<void> {
  const input = host.querySelector("[data-test-id='rte-image-input']");
  if (!(input instanceof HTMLInputElement)) throw new Error("Missing image input");
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}
