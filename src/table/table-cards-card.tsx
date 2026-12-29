"use client";

/**
 * `TableCards` 的单张卡片:一行 = 一张卡(标题行 + 定义表 + 底部动作行)。
 *
 * 卡片根 `<li>` 接收与表格行同一份行属性(宿主 `onRow` + `rowHref` / `onRowActivate`),
 * 所以整行点击 / 回车 / 新标签页打开在卡片上与桌面表格一致。
 */

import { Checkbox } from "antd";
import { Fragment, memo, type ReactNode } from "react";

import { cardCellsOf, cellOf, cellText, columnKeyOf, columnTitleNode, type CardColumns, type CardRowKey } from "./table-cards-columns";
import type { CardsSelection } from "./table-cards-selection";
import type { RowElementProps } from "./row-activation";

// 竖排容器(`flex-col items-end`,价格 + 日期这类多行值)的 `items-end` 一并压回;
// 横排 flex 的 `items-center` 是垂直居中,不动。
const DD_CLASS =
  "m-0 min-w-0 text-left text-body leading-5 break-words text-ink tabular-nums " +
  "[&_*]:text-left! [&>*]:justify-start! [&>*]:ml-0! [&_.flex-col]:items-start!";

export interface TableCardProps<T extends object> {
  record: T;
  index: number;
  rowKeyValue: CardRowKey;
  columns: CardColumns<T>;
  testId: string;
  selection: CardsSelection<T> | null;
  selectLabel: string;
  /** 标题行最前面的展开开关(可展开行才有)。 */
  toggle?: ReactNode;
  hideEmpty: boolean;
  /** 层级,0 = 顶层;落到 `data-depth`,大于 0 时另带 `data-child="true"`。 */
  depth: number;
  /** 宿主的附加类名(`rowClassName` + `cardClassName`)。 */
  className: string;
  /** 行属性(宿主 `onRow` + 行激活);类名拼在卡片类名之后。 */
  rowProps?: RowElementProps;
  /** 单元格读行外状态的版本标记(`TableCards` 的 `cellsVersion`):不参与渲染,只让 `memo` 在它变了时重画。 */
  version?: unknown;
}

/** 选中卡片:与表格选中行同一口径,铺选中行浅底 `--row-selected`(action 家族,比 action-soft 更淡,卡内弱文字仍过 AA)。 */
const CARD_SELECTED_CLASS = "bg-row-selected";

function cardRootClass(className: string, rowClass: string | undefined, selected: boolean): string {
  return ["paper-card p-3", selected ? CARD_SELECTED_CLASS : "", className, rowClass].filter(Boolean).join(" ");
}

function isCardSelected<T extends object>(selection: CardsSelection<T> | null, key: CardRowKey): boolean {
  return selection ? selection.keys.includes(key) : false;
}

/** 一行 = 一张卡:标题行(可带选择框)、定义表、底部动作行。 */
function TableCardView<T extends object>({
  record,
  index,
  rowKeyValue,
  columns,
  testId,
  selection,
  selectLabel,
  toggle,
  hideEmpty,
  depth,
  className,
  rowProps,
}: TableCardProps<T>) {
  const fields = cardCellsOf(columns.fields, { record, index }, hideEmpty);
  const actions = cardCellsOf(columns.actions, { record, index }, hideEmpty);
  const titleCell = columns.title ? cellOf(columns.title, record, index) : null;
  const selected = isCardSelected(selection, rowKeyValue);
  return (
    <li
      {...rowProps}
      className={cardRootClass(className, rowProps?.className, selected)}
      data-row-key={String(rowKeyValue)}
      data-selected={selected ? "true" : undefined}
      data-test-id={`${testId}-card`}
      data-depth={depth}
      data-child={depth > 0 ? "true" : undefined}
    >
      <div className="flex items-start gap-2">
        {toggle}
        {selection && (
          <Checkbox
            checked={selected}
            disabled={selection.disabled(record)}
            // 一屏几十个同样的方框,读屏必须能说出勾的是哪一行。
            aria-label={`${selectLabel} ${cellText(titleCell) ?? String(rowKeyValue)}`}
            data-test-id={`${testId}-select-${String(rowKeyValue)}`}
            onChange={(event) => selection.toggle(record, event.target.checked)}
          />
        )}
        <div className="min-w-0 flex-1 text-body-plus font-medium break-words text-ink">{titleCell}</div>
      </div>
      {fields.length > 0 && (
        <dl className="mt-2 mb-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          {fields.map(({ column, cell }) => (
            <Fragment key={columnKeyOf(column)}>
              <dt className="text-caption leading-5 text-ink-faint">{columnTitleNode(column)}</dt>
              {/* 值一律左对齐:宿主给表格右对齐的金额列(`align: "right"` + `block text-right`)
                  在卡片里会和别的行错开。后代的右对齐(含竖排 flex 的 `items-end`)一并压回左边,等宽数字保留。 */}
              <dd className={DD_CLASS} data-part="value">
                {cell}
              </dd>
            </Fragment>
          ))}
        </dl>
      )}
      {actions.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center justify-end gap-2 [&_[data-part=row-actions]]:flex-wrap [&_[data-actions-grid]]:gap-2 [&_[data-actions-grid]>:not([data-icon-only])]:px-2">
          {actions.map((entry) => (
            <Fragment key={columnKeyOf(entry.column)}>{entry.cell}</Fragment>
          ))}
        </div>
      )}
    </li>
  );
}

/**
 * `memo`:卡片的输入(行、列、选择、行属性、`version`)没变就不重画。`TableCards` 按行缓存行属性、`renderCard` 只随
 * 共用输入换身份,所以检索框打字 / 宿主普通重渲染时,没变的卡片都跳过。
 */
export const TableCard = memo(TableCardView) as typeof TableCardView;
