"use client";

import { useId, useState, type KeyboardEvent } from "react";
import type { Editor } from "@tiptap/react";
import { Button } from "../primitives/button";
import { useEscapeCapture } from "../primitives/escape-capture";
import { Input } from "../primitives/field";
import { FieldControlProvider } from "../primitives/field-context";
import { normalizeLinkHref } from "./markdown-io";
import type { RichMarkdownEditorLabels } from "./types";

export interface LinkBarProps {
  editor: Editor;
  labels: RichMarkdownEditorLabels;
  onClose(): void;
  /** 编辑器的 testId:本栏为 `${testId}-link-bar`,子部件 `${testId}-link-input` / `-link-apply` / `-link-remove` / `-link-cancel` / `-link-error`。 */
  testId: string;
}

/** Current link href at the selection, if any. */
export function currentLinkHref(editor: Editor): string {
  const href: unknown = editor.getAttributes("link").href;
  return typeof href === "string" ? href : "";
}

/** Applies `href` to the selection, or inserts it as linked text when nothing is selected. */
export function applyLink(editor: Editor, href: string): void {
  const chain = editor.chain().focus();
  if (editor.state.selection.empty && !editor.isActive("link")) {
    chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    return;
  }
  chain.extendMarkRange("link").setLink({ href }).run();
}

/**
 * Inline URL row under the toolbar (no floating popover: it stays inside the
 * field chrome, works on touch, and never overlaps the content).
 */
export function LinkBar({ editor, labels, onClose, testId }: LinkBarProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [initialHref] = useState(() => currentLinkHref(editor));
  const [draft, setDraft] = useState(initialHref);
  const [invalid, setInvalid] = useState(false);

  function submit() {
    const href = normalizeLinkHref(draft);
    if (!href) {
      setInvalid(true);
      return;
    }
    applyLink(editor, href);
    onClose();
  }

  function remove() {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    onClose();
  }

  function cancel() {
    editor.commands.focus();
    onClose();
  }

  // 链接栏挂载即打开:在全库 Esc 层栈里,Esc 只收链接栏,不连带关所在的对话框。
  useEscapeCapture(true, cancel);

  // Not a <form>: the editor usually sits inside the host's form, and forms cannot nest.
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    event.stopPropagation();
    submit();
  }

  return (
    <div role="group" aria-label={labels.link} className="easy-rte-linkbar" data-test-id={`${testId}-link-bar`}>
      <label htmlFor={inputId} className="sr-only">
        {labels.linkPrompt}
      </label>
      {/* 链接框自带 sr-only 标签:不抢外层 Field 的 label(Field 指向编辑区)。 */}
      <FieldControlProvider value={null}>
        <Input
          id={inputId}
          type="text"
          inputMode="url"
          autoFocus
          size="sm"
          className="min-w-0 flex-1"
          placeholder={labels.linkPrompt}
          value={draft}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          data-test-id={`${testId}-link-input`}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            setDraft(event.target.value);
            setInvalid(false);
          }}
        />
      </FieldControlProvider>
      <Button type="button" size="sm" variant="primary" onClick={submit} testId={`${testId}-link-apply`}>
        {labels.linkApply}
      </Button>
      {initialHref ? (
        <Button type="button" size="sm" variant="ghost-danger" onClick={remove} testId={`${testId}-link-remove`}>
          {labels.linkRemove}
        </Button>
      ) : null}
      <Button type="button" size="sm" variant="ghost" onClick={cancel} testId={`${testId}-link-cancel`}>
        {labels.linkCancel}
      </Button>
      {invalid ? (
        <span id={errorId} role="alert" className="basis-full text-caption text-[rgb(var(--signal-ink))]" data-test-id={`${testId}-link-error`}>
          {labels.linkInvalid}
        </span>
      ) : null}
    </div>
  );
}
