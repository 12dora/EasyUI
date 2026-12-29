"use client";

import { Fragment, type MouseEvent } from "react";
import { useEditorState, type ChainedCommands, type Editor } from "@tiptap/react";
import { TableTools } from "./table-tools";
import { ToolbarIcon, type ToolbarIconName } from "./toolbar-icons";
import type { RichMarkdownEditorLabels, RichTextControl } from "./types";

type CommandKey = Exclude<ToolbarIconName, "link" | "image" | "spinner">;
type ItemKey = RichTextControl;

const GROUPS: readonly (readonly ItemKey[])[] = [
  ["undo", "redo"],
  ["heading2", "heading3"],
  ["bold", "italic", "strike", "code"],
  ["bulletList", "orderedList", "blockquote", "codeBlock"],
  ["link", "image", "table", "horizontalRule"],
];

const COMMANDS: Record<CommandKey, (chain: ChainedCommands) => ChainedCommands> = {
  undo: (c) => c.undo(),
  redo: (c) => c.redo(),
  heading2: (c) => c.toggleHeading({ level: 2 }),
  heading3: (c) => c.toggleHeading({ level: 3 }),
  bold: (c) => c.toggleBold(),
  italic: (c) => c.toggleItalic(),
  strike: (c) => c.toggleStrike(),
  code: (c) => c.toggleCode(),
  bulletList: (c) => c.toggleBulletList(),
  orderedList: (c) => c.toggleOrderedList(),
  blockquote: (c) => c.toggleBlockquote(),
  codeBlock: (c) => c.toggleCodeBlock(),
  horizontalRule: (c) => c.setHorizontalRule(),
  table: (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
};

/** Toggle-style items: `[node/mark name, attrs]` checked with `editor.isActive`. */
const ACTIVE_CHECKS: Partial<Record<ItemKey, [string, Record<string, unknown>?]>> = {
  heading2: ["heading", { level: 2 }],
  heading3: ["heading", { level: 3 }],
  bold: ["bold"],
  italic: ["italic"],
  strike: ["strike"],
  code: ["code"],
  bulletList: ["bulletList"],
  orderedList: ["orderedList"],
  blockquote: ["blockquote"],
  codeBlock: ["codeBlock"],
  link: ["link"],
};

type ToolbarState = {
  active: Partial<Record<ItemKey, boolean>>;
  canUndo: boolean;
  canRedo: boolean;
  inTable: boolean;
};

function selectToolbarState({ editor }: { editor: Editor | null }): ToolbarState {
  if (!editor) return { active: {}, canUndo: false, canRedo: false, inTable: false };
  const active: Partial<Record<ItemKey, boolean>> = {};
  for (const [key, [name, attrs]] of Object.entries(ACTIVE_CHECKS) as [ItemKey, [string, Record<string, unknown>?]][]) {
    active[key] = editor.isActive(name, attrs);
  }
  return {
    active,
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
    inTable: editor.isActive("table"),
  };
}

const BUTTON_CLASS =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-transparent " +
  "text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink " +
  "aria-pressed:bg-action-soft aria-pressed:text-action-ink " +
  "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

/** Keep the editor selection: toolbar clicks must not blur the content area first. */
function keepSelection(event: MouseEvent) {
  event.preventDefault();
}

export interface RichTextToolbarProps {
  editor: Editor | null;
  labels: RichMarkdownEditorLabels;
  disabled: boolean;
  uploading: boolean;
  canUploadImage: boolean;
  linkOpen: boolean;
  onLinkClick(): void;
  onImageClick(): void;
  /** 不渲染的按钮;默认全部显示。 */
  hiddenControls?: readonly RichTextControl[];
  /** 追加到工具条根节点的类。 */
  className?: string;
  /** 编辑器的 testId:工具条 `${testId}-toolbar`,按钮 `${testId}-<按钮键>`,上传提示 `${testId}-uploading`。 */
  testId: string;
}

const NO_HIDDEN: readonly RichTextControl[] = [];

/** 去掉隐藏按钮后的分组;空组整组丢弃,分隔线随之消失。 */
function visibleGroupsOf(hidden: readonly RichTextControl[]): (readonly ItemKey[])[] {
  if (hidden.length === 0) return [...GROUPS];
  return GROUPS.map((group) => group.filter((key) => !hidden.includes(key))).filter((group) => group.length > 0);
}

interface ItemContext extends RichTextToolbarProps {
  state: ToolbarState;
}

function isItemDisabled(key: ItemKey, ctx: ItemContext): boolean {
  if (ctx.disabled || !ctx.editor) return true;
  if (key === "undo") return !ctx.state.canUndo;
  if (key === "redo") return !ctx.state.canRedo;
  if (key === "image") return !ctx.canUploadImage || ctx.uploading;
  if (key === "table") return ctx.state.inTable;
  return false;
}

function runItem(key: ItemKey, ctx: ItemContext) {
  if (key === "link") return ctx.onLinkClick();
  if (key === "image") return ctx.onImageClick();
  if (ctx.editor) COMMANDS[key](ctx.editor.chain().focus()).run();
}

function ToolbarButton({ itemKey, ctx }: { itemKey: ItemKey; ctx: ItemContext }) {
  const label = ctx.labels[itemKey];
  const toggles = itemKey in ACTIVE_CHECKS;
  const pressed = Boolean(ctx.state.active[itemKey]) || (itemKey === "link" && ctx.linkOpen);
  const busy = itemKey === "image" && ctx.uploading;
  return (
    <button
      type="button"
      className={BUTTON_CLASS}
      aria-label={label}
      title={label}
      aria-pressed={toggles ? pressed : undefined}
      aria-busy={busy || undefined}
      disabled={isItemDisabled(itemKey, ctx)}
      data-test-id={`${ctx.testId}-${itemKey}`}
      onMouseDown={keepSelection}
      onClick={() => runItem(itemKey, ctx)}
    >
      <ToolbarIcon name={busy ? "spinner" : itemKey} className={busy ? "animate-spin motion-reduce:animate-none" : undefined} />
    </button>
  );
}

export function RichTextToolbar(props: RichTextToolbarProps) {
  const state =
    useEditorState({ editor: props.editor, selector: selectToolbarState }) ??
    selectToolbarState({ editor: null });
  const ctx: ItemContext = { ...props, state };
  const hidden = props.hiddenControls ?? NO_HIDDEN;
  const groups = visibleGroupsOf(hidden);
  const showTableTools = state.inTable && !props.disabled && !hidden.includes("table");
  return (
    <div
      role="toolbar"
      aria-label={props.labels.toolbar}
      data-test-id={`${props.testId}-toolbar`}
      className={props.className ? `easy-rte-toolbar ${props.className}` : "easy-rte-toolbar"}
    >
      {groups.map((group, index) => (
        <Fragment key={group.join("-")}>
          {index > 0 ? <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-ink/15" /> : null}
          {group.map((key) => (
            <ToolbarButton key={key} itemKey={key} ctx={ctx} />
          ))}
        </Fragment>
      ))}
      {props.uploading ? (
        <span role="status" className="ml-auto truncate pl-2 text-caption text-ink-faint" data-test-id={`${props.testId}-uploading`}>
          {props.labels.uploading}
        </span>
      ) : null}
      {showTableTools && props.editor ? (
        <TableTools editor={props.editor} labels={props.labels} onMouseDown={keepSelection} testId={props.testId} />
      ) : null}
    </div>
  );
}
