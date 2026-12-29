"use client";

import { useMemo } from "react";

import { Field } from "../primitives/field";
import { ControlSizeProvider } from "../control-size";
import { DensityTable } from "../table/density-table";
import type { AiAssistantLabels } from "./ai-labels";
import { cellPath, displayValue, isNumeric, issueAt, rowsOf, tableIssueLines } from "./ai-model";
import { FieldControl } from "./field-control";
import { IssueText } from "./issue-text";
import type { AiCellKind, AiField, AiFieldColumn, AiProposalActions, AiRow } from "./types";
import type { ProposalDraft } from "./use-proposal-draft";

const COLUMN_WIDTH: Record<AiCellKind, number> = { text: 140, textarea: 200, number: 88, money: 104, date: 136, select: 120, entity: 180, bool: 72 };
const SELECT_WIDTH = 40;
const MAX_ISSUES = 5;

interface TableRow {
  index: number;
  row: AiRow;
}

export interface ProposalTableProps {
  field: AiField;
  draft: ProposalDraft;
  onFocusPath: (path: string) => void;
  renderEntity?: AiProposalActions["renderEntity"];
  labels: AiAssistantLabels;
  testId?: string;
}

/** 表格字段:逐格可改,可取消勾选不需要的行;放不下时表格自己横向滚动。 */
export function ProposalTable(props: ProposalTableProps) {
  const { field, draft, labels, testId } = props;
  const columns = field.columns ?? [];
  const excluded = draft.excluded[field.key] ?? [];
  const rows = useMemo<TableRow[]>(() => rowsOf(draft.values[field.key]).map((row, index) => ({ row, index })), [draft.values, field.key]);
  const selected = rows.map((item) => item.index).filter((index) => !excluded.includes(index));
  return (
    <div className="flex min-w-0 flex-col gap-2" data-part="ai-table" data-ai-path={field.key} data-test-id={testId}>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-label font-medium text-ink-soft">{field.label}</span>
        <span className="text-caption text-ink-soft tabular-nums">{labels.rowsSelected(selected.length, rows.length)}</span>
      </div>
      <ControlSizeProvider size="sm">
        <DensityTable<TableRow>
          density="compact"
          pagination={false}
          rowKey="index"
          dataSource={rows}
          scroll={{ x: columns.reduce((sum, column) => sum + widthOf(column), SELECT_WIDTH) }}
          rowSelection={{ selectedRowKeys: selected, onChange: (keys) => draft.setSelectedRows(field.key, keys.map(Number)), columnWidth: SELECT_WIDTH }}
          rowClassName={(item) => (excluded.includes(item.index) ? "opacity-50" : "")}
          columns={columns.map((column) => ({
            key: column.key,
            title: column.unit ? (
              <>
                {column.label} <span className="text-caption font-normal text-ink-faint">{column.unit}</span>
              </>
            ) : (
              column.label
            ),
            align: isNumeric(column.kind) ? ("right" as const) : undefined,
            width: widthOf(column),
            render: (_: unknown, item: TableRow) => <TableCell {...props} column={column} item={item} />,
          }))}
          testId={testId ? `${testId}-grid` : undefined}
        />
      </ControlSizeProvider>
      <TableIssues field={field} draft={draft} labels={labels} testId={testId} />
    </div>
  );
}

/** 表格下方逐条写出问题:格子里只有红框,提醒更看不出来。 */
function TableIssues({ field, draft, labels, testId }: Pick<ProposalTableProps, "field" | "draft" | "labels" | "testId">) {
  const issues = tableIssueLines(draft.issues, field, labels);
  if (issues.length === 0) return null;
  return (
    <ul className="m-0 list-none p-0 text-caption" data-test-id={testId ? `${testId}-issues` : undefined}>
      {issues.slice(0, MAX_ISSUES).map(({ issue, text }) => (
        <li key={text} className={issue.level === "error" ? "text-signal-ink" : "text-status-pending-ink"}>
          <IssueText issue={issue} text={text} />
        </li>
      ))}
      {issues.length > MAX_ISSUES ? <li className="text-ink-soft">{labels.moreIssues(issues.length - MAX_ISSUES)}</li> : null}
    </ul>
  );
}

const widthOf = (column: AiFieldColumn): number => column.width ?? COLUMN_WIDTH[column.kind];

function TableCell({ field, draft, column, item, onFocusPath, renderEntity, labels, testId }: ProposalTableProps & { column: AiFieldColumn; item: TableRow }) {
  const path = cellPath(field.key, item.index, column.key);
  const changed = draft.changed.has(path);
  const messageAt = (at: string, level: "error" | "warning") => issueAt(draft.issues, at, level)?.message;
  // 整行的问题挂在首列。
  const rowError = column === field.columns?.[0] ? messageAt(`${field.key}.${item.index}`, "error") : undefined;
  return (
    <div
      className="relative min-w-0"
      data-ai-path={path}
      title={changed ? labels.original(displayValue(column, rowsOf(draft.originals[field.key])[item.index]?.[column.key], labels)) : undefined}
      onFocusCapture={() => onFocusPath(path)}
    >
      <Field
        label={column.label}
        labelPlacement="hidden"
        errorDisplay="tooltip"
        required={column.required && !column.readOnly}
        error={messageAt(path, "error") ?? rowError}
        warning={messageAt(path, "warning")}
      >
        <FieldControl
          field={column}
          value={item.row[column.key]}
          onChange={(value) => draft.setCell(field.key, item.index, column.key, value)}
          renderEntity={renderEntity}
          labels={labels}
          compact
          testId={testId ? `${testId}-${item.index}-${column.key}` : undefined}
        />
      </Field>
      {changed ? <span aria-hidden="true" data-part="ai-cell-changed" className="pointer-events-none absolute right-0.5 top-0.5 size-1.5 rounded-full bg-action" /> : null}
    </div>
  );
}
