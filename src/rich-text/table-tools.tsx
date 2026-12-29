"use client";

import type { MouseEvent } from "react";
import type { ChainedCommands, Editor } from "@tiptap/react";
import type { RichMarkdownEditorLabels } from "./types";

type TableToolKey = "tableAddRow" | "tableAddColumn" | "tableDeleteRow" | "tableDeleteColumn" | "tableDelete";

const TABLE_TOOLS: readonly { key: TableToolKey; run(chain: ChainedCommands): ChainedCommands; danger?: boolean }[] = [
  { key: "tableAddRow", run: (c) => c.addRowAfter() },
  { key: "tableAddColumn", run: (c) => c.addColumnAfter() },
  { key: "tableDeleteRow", run: (c) => c.deleteRow() },
  { key: "tableDeleteColumn", run: (c) => c.deleteColumn() },
  { key: "tableDelete", run: (c) => c.deleteTable(), danger: true },
];

const TOOL_CLASS =
  "inline-flex h-6 shrink-0 items-center rounded-[var(--radius-control)] px-2 text-caption transition-colors " +
  "hover:bg-ink/[0.06] disabled:cursor-not-allowed disabled:opacity-40";

export interface TableToolsProps {
  editor: Editor;
  labels: RichMarkdownEditorLabels;
  onMouseDown(event: MouseEvent): void;
  /** 编辑器的 testId:本组为 `${testId}-table-tools`,各操作为 `${testId}-<操作键>`。 */
  testId: string;
}

/** Compact row/column actions, shown only while the selection is inside a table. */
export function TableTools({ editor, labels, onMouseDown, testId }: TableToolsProps) {
  return (
    <div role="group" aria-label={labels.tableTools} className="easy-rte-tablebar" data-test-id={`${testId}-table-tools`}>
      {TABLE_TOOLS.map((tool) => (
        <button
          key={tool.key}
          type="button"
          className={`${TOOL_CLASS} ${tool.danger ? "text-[rgb(var(--signal-ink))]" : "text-ink-soft hover:text-ink"}`}
          data-test-id={`${testId}-${tool.key}`}
          onMouseDown={onMouseDown}
          onClick={() => tool.run(editor.chain().focus()).run()}
        >
          {labels[tool.key]}
        </button>
      ))}
    </div>
  );
}
