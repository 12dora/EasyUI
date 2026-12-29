"use client";

/**
 * 手机卡片的合计:列表后面、分页器前面一张「合计」卡(分页时「本页合计」「全部合计」两张),逐列 `列名  合计值`
 * (与桌面合计行同一份数据、同一套格式、同一条分行规则 `totalsRows`)。
 * 宿主自己的 `summary` 只在桌面表格里生效,卡片不显示它。
 */

import { Fragment } from "react";
import type { ColumnsType } from "antd/es/table";

import { columnTitleNode } from "./table-cards-columns";
import { TotalFigures, columnTotalsOf, type TotalsRow } from "./table-totals";

/** 值一律左对齐,与卡片定义表的值同一口径。 */
const DD_CLASS = "m-0 min-w-0 text-left text-body leading-5 break-words text-ink tabular-nums";

interface CardsTotalsProps<T> {
  /** 卡片根的 test id(`<testId>-cards`);合计卡是 `<testId>-cards-totals`,本页合计卡是 `<testId>-cards-page-totals`。 */
  testId: string;
  columns: ColumnsType<T>;
  /** 合计各行(`totalsRows`):一行「合计」,或分页时「本页合计」「全部合计」两张卡,依次排列。 */
  rows: readonly TotalsRow[];
}

export function CardsTotals<T>({ testId, columns, rows }: CardsTotalsProps<T>) {
  return rows.map((row) => <TotalsCard key={row.kind} testId={testId} columns={columns} row={row} />);
}

function TotalsCard<T>({ testId, columns, row }: { testId: string; columns: ColumnsType<T>; row: TotalsRow }) {
  const entries = [...columnTotalsOf(columns, row.totals)].filter(([column]) => column.mobile !== "hidden");
  if (entries.length === 0) return null;
  const id = row.kind === "page" ? `${testId}-page-totals` : `${testId}-totals`;
  return (
    <div className="paper-card mt-2 p-3" data-part="cards-totals" data-total={row.kind} data-test-id={id}>
      <div className="text-body-plus font-medium text-ink">{row.label}</div>
      <dl className="mt-2 mb-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {entries.map(([column, total], index) => (
          <Fragment key={String(column.key ?? index)}>
            <dt className="text-caption leading-5 text-ink-faint">{columnTitleNode(column)}</dt>
            <dd className={DD_CLASS} data-part="value">
              <TotalFigures column={column} total={total} />
            </dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}
