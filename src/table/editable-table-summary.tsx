"use client";

/**
 * `EditableTable` 的分组合计行(`summary`)与表格式编辑的共享上下文(`variant` / `summary` / 分组键)。
 *
 * - 合计行混在交给 `ClientTable` 的行里(key 为 `summary:*` 字符串;表单行的 key 是数字),每段连续同组的行之后一条,
 *   多于一组时(或没给 `groupBy`)末尾一条总计行;手机卡片不显示。
 * - 分组按表单当前值算:`Form.useWatch` 只在分组键序列变化时让表格重渲染,键本身在渲染期从表单 store 读(首帧即正确)。
 * - 合计格自己订阅表单值,输入时只重算合计行,不重渲染整张表。
 */
import { Form, type FormInstance } from "antd";
import { createContext, useContext, useMemo, type HTMLAttributes, type ReactNode } from "react";

import { valueAt, type FieldPath } from "./editable-table-model";
import type { EditableRow, EditableSummary, EditableTableVariant } from "./editable-table-types";

const SUMMARY_PREFIX = "summary:";
const TOTAL_KEY = `${SUMMARY_PREFIX}total`;

export interface SummaryRow {
  key: string;
  /** 这一组的分组键;总计行为 `null`。 */
  group: string | null;
  total: boolean;
  members: readonly EditableRow[];
}

/** 交给 `ClientTable` 的行:表单行或合计行。 */
export type TableRow = EditableRow | SummaryRow;

export function isSummaryRow(row: TableRow): row is SummaryRow {
  return typeof row.key === "string";
}

/** 拖拽排序回调里的 key 是不是合计行(合计行不能拖、不能当落点)。 */
export function isSummaryKey(key: string): boolean {
  return key.startsWith(SUMMARY_PREFIX);
}

/** 拖拽排序的 `constrain`:合计行不能拖、不能当落点。 */
export function outsideSummaries(fromKey: string, toKey: string): boolean {
  return !isSummaryKey(fromKey) && !isSummaryKey(toKey);
}

/** 合计行的 `<tr>` 属性:样式与拖柄隐藏按 `data-row-kind` 认。 */
const SUMMARY_ROW_PROPS = { "data-row-kind": "summary" } as HTMLAttributes<HTMLElement>;
const NO_PROPS: HTMLAttributes<HTMLElement> = {};

export function summaryRowProps(row: TableRow): HTMLAttributes<HTMLElement> {
  return isSummaryRow(row) ? SUMMARY_ROW_PROPS : NO_PROPS;
}

const ROW_HEADER: HTMLAttributes<HTMLElement> = { role: "rowheader" };

/**
 * 第一列的格属性:合计行的标题格是行标题(`role="rowheader"`),读屏读到「分类A 合计」再读各列合计。
 * (表格是 `role="table"`,`aria-readonly` 只在 grid 里有意义,不用它。)
 */
export function summaryLabelCell(row: TableRow): HTMLAttributes<HTMLElement> {
  return isSummaryRow(row) ? ROW_HEADER : NO_PROPS;
}

/** 在每段连续同组的行之后插入合计行;`groups = null`(没给 `groupBy`)时整表一组,只有总计行。 */
export function withSummaryRows(rows: readonly EditableRow[], groups: readonly string[] | null): TableRow[] {
  if (rows.length === 0) return [];
  if (!groups) return [...rows, { key: TOTAL_KEY, group: null, total: true, members: rows }];
  const out: TableRow[] = [];
  let run: EditableRow[] = [];
  let runs = 0;
  rows.forEach((row, index) => {
    run.push(row);
    out.push(row);
    if (groups[index + 1] === groups[index] && index + 1 < rows.length) return;
    out.push({ key: `${SUMMARY_PREFIX}${run[0]?.key ?? index}`, group: groups[index] ?? "", total: false, members: run });
    run = [];
    runs += 1;
  });
  if (runs > 1) out.push({ key: TOTAL_KEY, group: null, total: true, members: rows });
  return out;
}

function rowValue(store: unknown, listPath: FieldPath, row: EditableRow): object {
  const value = valueAt(store, [...listPath, row.name]);
  return value !== null && typeof value === "object" ? value : {};
}

function groupKeysOf<T extends object>(store: unknown, listPath: FieldPath, rows: readonly EditableRow[], groupBy: (row: T) => string): string[] {
  return rows.map((row) => String(groupBy(rowValue(store, listPath, row) as T)));
}

/** 交给 `ClientTable` 的行(含合计行);没有 `summary` 或手机卡片形态时就是表单行。 */
export function useSummaryRows<T extends object>(form: FormInstance, listPath: FieldPath, rows: readonly EditableRow[], summary: EditableSummary<T> | undefined, cards: boolean): readonly TableRow[] {
  const groupBy = summary?.groupBy;
  const active = summary !== undefined && !cards;
  // 只为在分组键变化时重渲染;键在下面从 store 读,首帧就对。
  Form.useWatch((values: unknown) => (active && groupBy ? JSON.stringify(groupKeysOf(values, listPath, rows, groupBy)) : ""), { form, preserve: true });
  const signature = active && groupBy ? JSON.stringify(groupKeysOf(form.getFieldsValue(true), listPath, rows, groupBy)) : "";
  // groupBy 只经 signature 起作用:宿主内联的函数每次渲染都是新的,不必因此重建行。
  const grouped = groupBy !== undefined;
  return useMemo(() => (active ? withSummaryRows(rows, grouped ? (JSON.parse(signature) as string[]) : null) : rows), [active, rows, signature, grouped]);
}

/** 表格式编辑的上下文:外观、合计配置(合计格、按组省略重复值读它)。 */
export interface SheetContextValue {
  variant: EditableTableVariant;
  summary: EditableSummary<object> | undefined;
  listPath: FieldPath;
}

const SheetContext = createContext<SheetContextValue>({ variant: "default", summary: undefined, listPath: [] });

export const SheetContextProvider = SheetContext.Provider;

export function useSheetContext(): SheetContextValue {
  return useContext(SheetContext);
}

interface SummaryCellProps {
  row: SummaryRow;
  columnKey: string;
  /** 第一列:写合计 / 总计标题。 */
  first: boolean;
}

function summaryContent(summary: EditableSummary<object>, props: SummaryCellProps & { listPath: FieldPath }, form: FormInstance): ReactNode {
  const { row, columnKey, first, listPath } = props;
  if (first) return row.total ? (summary.total ?? summary.label(null)) : summary.label(row.group);
  const cell = summary.cells[columnKey];
  if (!cell) return null;
  const store = form.getFieldsValue(true) as unknown;
  return cell(row.members.map((member) => rowValue(store, listPath, member)));
}

/** 合计格:订阅表单值(任一值变化都重算这一格),与只读值同在 32px 行。 */
export function SummaryCell(props: SummaryCellProps) {
  const { summary, listPath } = useSheetContext();
  if (!summary) return null;
  return (
    <Form.Item noStyle shouldUpdate>
      {(form) => (
        <div className="flex min-h-8 min-w-0 items-center overflow-hidden whitespace-nowrap" data-part="editable-summary-cell">
          {summaryContent(summary, { ...props, listPath }, form as FormInstance)}
        </div>
      )}
    </Form.Item>
  );
}
