"use client";

import type { UiLocale } from "../label-locale";
import type { ReactNode } from "react";
import { DEFAULT_TABLE_DEFAULTS, useTableDefaults } from "../table-defaults";
import { useDefaultLabels } from "../use-default-labels";
import { DIFF_ROWS_LABEL_CATALOG, type DiffRowsLabels } from "./diff-rows-labels";

export type { DiffRowsLabels } from "./diff-rows-labels";

/**
 * 变更对照(审批、规则改动、成绩复核):字段 / 原值(删除线、弱化)/ 新值。
 * 语义用 `<dl>`:每行是「字段 → 值」的名值对,手机上原值、新值叠在字段名下也不破坏语义(表格改成块级会丢掉
 * 行列关系);原值 / 新值用 `<del>` / `<ins>`,并带读屏前缀「原值」「新值」,不依赖删除线这种纯视觉线索。
 */
export interface DiffRow {
  key: string;
  label: ReactNode;
  before: ReactNode;
  after: ReactNode;
  /** 是否有变更;缺省按 `Object.is(before, after)` 判断(节点值请显式给)。 */
  changed?: boolean;
}

export interface DiffRowsProps {
  rows: readonly DiffRow[];
  /** 隐藏未变更行。默认 false(未变更行只显示一次值)。 */
  hideUnchanged?: boolean;
  /** 缺省取 `DIFF_ROWS_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<DiffRowsLabels>;
  locale?: UiLocale;
  className?: string;
  testId?: string;
}

function isEmpty(value: ReactNode): boolean {
  return value === null || value === undefined || value === "" || value === false;
}

function isChanged(row: DiffRow): boolean {
  return row.changed ?? !Object.is(row.before, row.after);
}

function Value({ value, empty }: { value: ReactNode; empty: ReactNode }) {
  return isEmpty(value) ? <span className="text-ink-faint">{empty}</span> : <>{value}</>;
}

// 按所在工作区宽度(ws-sm,而非视口)切三列:侧栏 / 抽屉里的窄容器照样叠排。
const ROW = "grid grid-cols-1 gap-1 py-2.5 ws-sm:grid-cols-[minmax(6rem,1fr)_2fr_2fr] ws-sm:gap-4";

interface RowItemProps {
  row: DiffRow;
  text: DiffRowsLabels;
  empty: ReactNode;
  testId?: string;
}

function DiffRowItem({ row, text, empty, testId }: RowItemProps) {
  const changed = isChanged(row);
  return (
    <div className={ROW} data-changed={changed} data-test-id={testId}>
      <dt className="text-caption text-ink-soft">{row.label}</dt>
      {changed ? (
        <>
          <dd className="min-w-0 break-words text-ink-faint">
            <span className="sr-only">{text.before} </span>
            <del className="line-through decoration-ink-faint">
              <Value value={row.before} empty={empty} />
            </del>
          </dd>
          <dd className="min-w-0 break-words font-medium text-ink">
            <span className="sr-only">{text.after} </span>
            <ins className="no-underline">
              <Value value={row.after} empty={empty} />
            </ins>
          </dd>
        </>
      ) : (
        <dd className="min-w-0 break-words text-ink ws-sm:col-span-2">
          <Value value={row.after} empty={empty} />
          <span className="sr-only"> ({text.unchanged})</span>
        </dd>
      )}
    </div>
  );
}

export function DiffRows({ rows, hideUnchanged = false, labels, locale, className = "", testId }: DiffRowsProps) {
  const text = useDefaultLabels(DIFF_ROWS_LABEL_CATALOG, labels, locale);
  const empty = useTableDefaults().emptyPlaceholder ?? DEFAULT_TABLE_DEFAULTS.emptyPlaceholder;
  const visible = hideUnchanged ? rows.filter(isChanged) : rows;
  if (visible.length === 0) {
    // 没有可显示的行(hideUnchanged 且全未变更 / rows 为空):一行说明,不留空 <dl>。
    return (
      <p className={`py-2.5 text-body text-ink-faint ${className}`.trim()} data-part="empty" data-test-id={testId}>
        {text.noChanges}
      </p>
    );
  }
  return (
    <dl className={`divide-y divide-hairline-soft text-body ${className}`} data-test-id={testId}>
      {visible.map((row) => (
        <DiffRowItem key={row.key} row={row} text={text} empty={empty} testId={testId ? `${testId}-row-${row.key}` : undefined} />
      ))}
    </dl>
  );
}
