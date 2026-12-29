"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { EditorContent, type Editor } from "@tiptap/react";
import { LinkBar } from "./link-bar";
import { ImageDisplayContext } from "./resolved-image";
import { RichTextToolbar } from "./toolbar";
import { useImageUpload } from "./use-image-upload";
import { useMarkdownEditor } from "./use-markdown-editor";
import type { RichMarkdownEditorLabels, RichMarkdownEditorProps, RichTextControl } from "./types";
import { useFieldControl } from "../primitives/field-context";
import { useNativeFilePicker } from "../primitives/use-native-file-picker";
import { useDefaultLabels } from "../use-default-labels";
import { RICH_TEXT_LABEL_CATALOG } from "./rich-text-labels";
import "./rich-text.css";

/** 基础类 + 宿主追加类(没有就不留尾随空格)。 */
function withClass(base: string, extra: string | undefined): string {
  return extra ? `${base} ${extra}` : base;
}

const PASSTHROUGH = ["id", "aria-label", "aria-labelledby", "aria-describedby"] as const;

function contentAttributes(props: RichMarkdownEditorProps): Record<string, string> {
  const attributes: Record<string, string> = {
    class: "easy-rte-content",
    role: "textbox",
    "aria-multiline": "true",
  };
  for (const key of PASSTHROUGH) {
    const value = props[key];
    if (value) attributes[key] = value;
  }
  if (props["aria-invalid"]) attributes["aria-invalid"] = "true";
  if (props["aria-required"]) attributes["aria-required"] = "true";
  if (props.disabled) attributes["aria-disabled"] = "true";
  if (props.readOnly) attributes["aria-readonly"] = "true";
  if (props.placeholder) attributes["aria-placeholder"] = props.placeholder;
  return attributes;
}

interface ChromeInput {
  disabled: boolean;
  readOnly: boolean;
  invalid?: boolean;
  minHeight?: string;
  maxHeight?: string;
  fill: boolean;
}

/** Root attributes and scroll sizing derived from the disabled / read-only / invalid state. */
function editorChrome(input: ChromeInput) {
  const { disabled, readOnly } = input;
  const flag = (on: boolean | undefined) => (on ? "true" : undefined);
  const scrollStyle: CSSProperties = {
    // 只读跟随内容;fill 由父级决定高度,只用显式 minHeight。
    minHeight: readOnly ? undefined : (input.minHeight ?? (input.fill ? undefined : "16rem")),
    maxHeight: input.maxHeight,
  };
  return {
    locked: disabled || readOnly,
    rootAttrs: {
      "data-disabled": flag(disabled && !readOnly),
      "data-readonly": flag(readOnly),
      "data-invalid": flag(input.invalid),
      "data-height": input.fill ? "fill" : undefined,
    },
    scrollStyle,
  };
}

interface EditorControlsProps {
  editor: Editor | null;
  labels: RichMarkdownEditorLabels;
  disabled: boolean;
  locked: boolean;
  uploading: boolean;
  canUploadImage: boolean;
  onImageClick(): void;
  hiddenControls?: readonly RichTextControl[];
  toolbarClassName?: string;
  testId: string;
}

/** Toolbar plus the link bar it opens; hosts render it only when not read-only. */
function EditorControls(props: EditorControlsProps) {
  const { editor, labels, disabled } = props;
  const [linkOpen, setLinkOpen] = useState(false);
  const showLinkBar = linkOpen && !props.locked && editor;
  return (
    <>
      <RichTextToolbar
        editor={editor}
        labels={labels}
        disabled={disabled}
        uploading={props.uploading}
        canUploadImage={props.canUploadImage}
        linkOpen={linkOpen && !disabled}
        onLinkClick={() => setLinkOpen((open) => !open)}
        onImageClick={props.onImageClick}
        hiddenControls={props.hiddenControls}
        className={props.toolbarClassName}
        testId={props.testId}
      />
      {showLinkBar ? <LinkBar editor={editor} labels={labels} onClose={() => setLinkOpen(false)} testId={props.testId} /> : null}
    </>
  );
}

/** 放在 Field 里时,编辑区(contenteditable)接管 Field 的 id / 描述 / 错误态 / 必填,label 指向它。 */
function useFieldWiredProps(props: RichMarkdownEditorProps): RichMarkdownEditorProps {
  const field = useFieldControl({
    id: props.id,
    "aria-describedby": props["aria-describedby"],
    "aria-invalid": props["aria-invalid"],
    "aria-required": props["aria-required"],
  });
  return {
    ...props,
    id: field.id,
    // contenteditable 不是可被 <label for> 关联的元素:没有自带名称时用 aria-labelledby 指向 Field 标签。
    "aria-labelledby": props["aria-labelledby"] ?? (props["aria-label"] ? undefined : field.labelId),
    "aria-describedby": field.describedBy,
    "aria-invalid": field.invalid || undefined,
    "aria-required": field.required || undefined,
  };
}

/**
 * WYSIWYG editor whose value is Markdown (Tiptap 3 + @tiptap/markdown).
 * Images are stored by source (`attachment:<id>`, https URL) and displayed
 * through `resolveImageSrc`; uploads go through the host's `onUploadImage`.
 * Requires the optional `@tiptap/*` peer dependencies.
 */
export function RichMarkdownEditor(ownProps: RichMarkdownEditorProps) {
  const props = useFieldWiredProps(ownProps);
  const { disabled = false, readOnly = false, onUploadImage, resolveImageSrc, className, testId = "rte" } = props;
  const labels = useDefaultLabels(RICH_TEXT_LABEL_CATALOG, props.labels, props.locale);
  const { locked, rootAttrs, scrollStyle } = editorChrome({
    disabled,
    readOnly,
    invalid: props["aria-invalid"],
    minHeight: props.minHeight,
    maxHeight: props.maxHeight,
    fill: props.height === "fill",
  });
  const { editor, uploaderRef, generationRef, schemesRef } = useMarkdownEditor({
    value: props.value,
    onChange: props.onChange,
    placeholder: props.placeholder,
    disabled: locked,
    allowedImageSchemes: props.allowedImageSchemes,
    attributes: contentAttributes(props),
  });
  const { uploading, uploadFiles } = useImageUpload({
    editor,
    onUploadImage,
    onUploadError: props.onUploadError,
    generationRef,
    schemesRef,
  });
  const imagePicker = useNativeFilePicker({ accept: "image/*", multiple: true, onPicked: (files) => void uploadFiles(files) });

  useEffect(() => {
    uploaderRef.current = onUploadImage ? uploadFiles : null;
  }, [uploaderRef, onUploadImage, uploadFiles]);

  const imageContext = useMemo(
    () => ({ resolveImageSrc, imageAlt: labels.imageAlt }),
    [resolveImageSrc, labels.imageAlt],
  );

  return (
    <div
      className={withClass("easy-rte", className)}
      {...rootAttrs}
      data-test-id={testId}
    >
      {readOnly ? null : (
        <EditorControls
          editor={editor}
          labels={labels}
          disabled={disabled}
          locked={locked}
          uploading={uploading}
          canUploadImage={Boolean(onUploadImage)}
          onImageClick={imagePicker.open}
          hiddenControls={props.hiddenControls}
          toolbarClassName={props.toolbarClassName}
          testId={testId}
        />
      )}
      <div className={withClass("easy-rte-scroll", props.contentClassName)} style={scrollStyle}>
        <ImageDisplayContext.Provider value={imageContext}>
          <EditorContent editor={editor} className="easy-rte-surface" />
        </ImageDisplayContext.Provider>
      </div>
      <input {...imagePicker.inputProps} data-test-id={`${testId}-image-input`} />
    </div>
  );
}
