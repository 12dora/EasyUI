"use client";

/**
 * 确认框的结构化摘要(`ConfirmAction preview` 里用):写入外部系统(如「写入 ERP」)前,让用户看清要写什么。
 *
 * - `ConfirmFacts`:单据要素的名值网格(单据类型、公司、客户、关键表头字段),就是 `FactGrid`(名上值下、固定列数),
 *   缺省 3 列(手机 2 列),不另起一套样式;
 * - `ConfirmLines`:明细的紧凑表(列 + 行 + 可选合计行):数值列右对齐、等宽数字、不换行;文字列可折行但至少 4 个字宽;
 *   比确认框宽时自身横向滚动。不用 antd `Table`(本入口不依赖 antd),也不带排序 / 分页 —— 只是摘要。
 *
 * testId:`ConfirmFacts` 根 `testId`(项 `${testId}-item-<key>`);`ConfirmLines` 根 `testId`,行 `${testId}-row-<key>`,合计行 `${testId}-total`。
 */
import type { Key, ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { CONFIRM_ACTION_LABEL_CATALOG } from "./confirm-action-labels";
import { FactGrid, type FactGridColumns, type FactGridItem } from "./fact-grid";

export interface ConfirmFactsProps {
  items: readonly FactGridItem[];
  /** 列数,缺省 3;手机上 3 / 4 列退回 2 列。 */
  columns?: FactGridColumns;
  testId?: string;
}

/** 确认摘要的要素网格(`FactGrid` 的确认框缺省:3 列)。 */
export function ConfirmFacts({ items, columns = 3, testId }: ConfirmFactsProps) {
  return (
    <div data-part="confirm-facts">
      <FactGrid items={items} columns={columns} testId={testId} />
    </div>
  );
}

export interface ConfirmLinesColumn<T> {
  key: string;
  title: ReactNode;
  render: (row: T, index: number) => ReactNode;
  /** 数值列(数量、单价、金额):右对齐、等宽数字、不换行。 */
  numeric?: boolean;
}

export interface ConfirmLinesProps<T> {
  columns: readonly ConfirmLinesColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T, index: number) => Key;
  /** 合计行:按列 key 给值,没给的列留空;首列没有值时写「合计」(`labels.linesTotal`)。 */
  totals?: Readonly<Record<string, ReactNode>>;
  /** 表的可读名称(如「明细」)。 */
  "aria-label"?: string;
  labels?: { linesTotal?: string };
  locale?: UiLocale;
  testId?: string;
}

const CELL = "px-2 py-1.5 align-top first:pl-0 last:pr-0";
const NUMERIC = "whitespace-nowrap text-right tabular-nums";
const TEXT = "min-w-[4em] break-words text-left";

function cellClass(numeric: boolean | undefined): string {
  return `${CELL} ${numeric ? NUMERIC : TEXT}`;
}

/** 确认摘要的明细表(只读、紧凑)。 */
export function ConfirmLines<T>({ columns, rows, rowKey, totals, labels, locale, testId, ...aria }: ConfirmLinesProps<T>) {
  const resolved = useDefaultLabels(CONFIRM_ACTION_LABEL_CATALOG, labels, locale);
  const first = columns[0]?.key;
  return (
    <div data-part="confirm-lines" data-test-id={testId} className="min-w-0 overflow-x-auto">
      <table className="w-full border-collapse text-body text-ink" aria-label={aria["aria-label"]}>
        <thead>
          <tr className="border-b border-ink/12">
            {columns.map((column) => (
              <th key={column.key} scope="col" className={`${cellClass(column.numeric)} whitespace-nowrap font-normal text-caption text-ink-soft`}>
                {column.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const key = rowKey(row, index);
            return (
              <tr key={key} data-part="confirm-lines-row" data-test-id={testId ? `${testId}-row-${String(key)}` : undefined} className="border-b border-ink/10 last:border-b-0">
                {columns.map((column) => (
                  <td key={column.key} className={cellClass(column.numeric)}>
                    {column.render(row, index)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        {totals ? (
          <tfoot>
            <tr data-part="confirm-lines-total" data-test-id={testId ? `${testId}-total` : undefined} className="border-t border-ink/12 font-semibold">
              {columns.map((column) => {
                const value = totals[column.key] ?? (column.key === first ? resolved.linesTotal : null);
                return column.key === first ? (
                  <th key={column.key} scope="row" className={`${cellClass(column.numeric)} font-semibold`}>
                    {value}
                  </th>
                ) : (
                  <td key={column.key} className={cellClass(column.numeric)}>
                    {value}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
