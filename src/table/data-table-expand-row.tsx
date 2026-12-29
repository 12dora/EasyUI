"use client";

/**
 * 明细行表(`expandedRowRender`)的展开箭头 —— 与树形行同一种版式:箭头画进首个数据格。
 *
 * antd 给明细行表单独插一条展开列,箭头在那一格里随行垂直居中;邻格文字折成多行时箭头对不上首行。
 * 这里关掉 antd 的展开列(`showExpandColumn: false`),把同一个 EasyUI 箭头(`TableExpandIcon`,
 * 浮在起始侧、与首行文字垂直居中)放进箭头所在的数据格,内容包进 `ExpandCellContent`(flow-root),
 * 折行后各行仍与第一行左对齐 —— 与树形行的悬挂缩进完全一样。
 *
 * 机制:
 *   - antd 不再画箭头,展开状态得由这里给:宿主受控(`expandedRowKeys`)就照用;否则这里自己持有
 *     (初值取 `defaultExpandedRowKeys` / `defaultExpandAllRows`,同 antd 只在挂载时取一次),
 *     以受控方式交给 antd;`onExpand` / `onExpandedRowsChange` 照常回调宿主;
 *   - 箭头落在哪一格与树形行同一口径(`replaceExpandLeaf`,换算照抄 antd 树形模式:
 *     没有勾选列时 `expandIconColumnIndex: n` = 第 n 个数据列(从 0 数);有勾选列时 n = 第 n − 2 个数据列
 *     (从 0 数,即 2 = 第一个数据列,0 / 1 落不到数据列 → 退回 antd 展开列);拖柄列由 `shiftExpandIcon` 顺延);antd 的 `columnTitle` / `columnWidth` / `fixed`(展开列专用)不再起作用;
 *   - 键盘 / 读屏:箭头是 `<button aria-expanded>`,与树形行同一个组件;整行点击(`expandRowByClick`)
 *     仍走 antd 自己的触发路径;行动画、明细行动效(`expandedRowClassName`)不受影响。
 *
 * 只接管 EasyUI 箭头(默认补上的,或 `markEasyExpandIcon` 标过的);宿主自定义 `expandIcon`、列里自己放了
 * `Table.EXPAND_COLUMN`、落点列有 `onCell`(合并单元格时被合并的行没有那一格)、`columns` 不给
 * (JSX 子元素写列)时原样交给 antd(仍是独立展开列)。`showExpandColumn: false` = 宿主不要箭头,不画。
 */

import { Table } from "antd";
import type { ColumnsType, TableProps } from "antd/es/table";
import type { ExpandableConfig } from "antd/es/table/interface";
import { useState, type Key, type MouseEvent, type ReactNode } from "react";

import { hostOnCellOf } from "./cell-controls";
import { isEasyExpandIcon } from "./data-table-expand";
import { ExpandCellContent, replaceExpandLeaf, wrapColumnRender, type ExpandScreens } from "./data-table-expand-cell";
import type { ExpandTree } from "./data-table-expand-tree";
import { resolveRowKey } from "./table-expand-motion";

type RowKeyProp<T> = TableProps<T>["rowKey"];

export interface DetailExpandOptions<T> {
  /** 宿主列(已经过列设置 / 拖柄列);`undefined` = JSX 子元素写列,不接管。 */
  columns: ColumnsType<T> | undefined;
  /** 已经过 `withDefaultExpandIcon` 的配置。 */
  expandable: ExpandableConfig<T> | undefined;
  /** 当前行(只在 `defaultExpandAllRows` 取初值时用)。 */
  rows: readonly T[] | undefined;
  rowKey: RowKeyProp<T>;
  selection: boolean;
  screens: ExpandScreens | undefined;
}

/** 要不要把明细行表的箭头画进数据格:只认 EasyUI 箭头,宿主没在列里自己放展开列。 */
export function wantsDetailArrow<T>(expandable: ExpandableConfig<T> | undefined, columns: ColumnsType<T> | undefined): boolean {
  if (!expandable?.expandedRowRender || !columns || !isEasyExpandIcon(expandable.expandIcon)) return false;
  // 宿主明确不要箭头(整行点击 / 外部按钮展开):不画。
  if (expandable.showExpandColumn === false) return false;
  return !columns.some((column) => (column as object) === Table.EXPAND_COLUMN);
}

function keyOf<T>(rowKey: RowKeyProp<T>, record: T, rows: readonly T[] | undefined): Key {
  const index = rows ? rows.indexOf(record) : 0;
  return resolveRowKey(rowKey, record, index >= 0 ? index : 0);
}

/** 挂载时的展开集合:`defaultExpandedRowKeys` → `defaultExpandAllRows`(可展开的顶层行)→ 空。 */
function initialKeys<T>(expandable: ExpandableConfig<T> | undefined, rows: readonly T[] | undefined, rowKey: RowKeyProp<T>): readonly Key[] {
  if (expandable?.defaultExpandedRowKeys) return expandable.defaultExpandedRowKeys;
  if (!expandable?.defaultExpandAllRows || !rows) return [];
  const { rowExpandable } = expandable;
  return rows.flatMap((row, idx) => (!rowExpandable || rowExpandable(row) ? [resolveRowKey(rowKey, row, idx)] : []));
}

function toggled(keys: readonly Key[], key: Key, open: boolean): Key[] {
  const rest = keys.filter((entry) => entry !== key);
  return open ? [...rest, key] : rest;
}

/**
 * 明细行表:关掉 antd 展开列,箭头画进箭头所在的数据格(见文件头)。不满足条件时原样返回。
 * hooks 不能条件调用:状态总是建,只在接管时用。
 */
export function useDetailExpand<T>(options: DetailExpandOptions<T>): ExpandTree<T> {
  const { columns, expandable, rows, rowKey, selection, screens } = options;
  const [own, setOwn] = useState<readonly Key[]>(() => initialKeys(expandable, rows, rowKey));
  if (!expandable || !columns || !wantsDetailArrow(expandable, columns)) return { expandable, columns };
  const controlled = expandable.expandedRowKeys !== undefined;
  const keys: readonly Key[] = expandable.expandedRowKeys ?? own;
  const onExpand = (open: boolean, record: T) => {
    const key = keyOf(rowKey, record, rows);
    if (!controlled) setOwn((previous) => toggled(previous, key, open));
    expandable.onExpand?.(open, record);
  };
  // 箭头的触发路径:使用当前渲染序号解析行键,排序 / 筛选后仍与 rc-table 的行键一致。
  const toggleByKey = (record: T, key: Key) => {
    const open = !keys.includes(key);
    if (!controlled) setOwn((previous) => toggled(previous, key, open));
    expandable.onExpand?.(open, record);
    expandable.onExpandedRowsChange?.(toggled(keys, key, open));
  };
  const icon = expandable.expandIcon!;
  const { rowExpandable } = expandable;
  const cell = (node: ReactNode, record: T, index: number): ReactNode => {
    const key = resolveRowKey(rowKey, record, index);
    const trigger = (rec: T, _event: MouseEvent<HTMLElement>) => toggleByKey(rec, key);
    return (
      <>
        {icon({ prefixCls: "ant-table", expanded: keys.includes(key), expandable: !rowExpandable || rowExpandable(record), record, onExpand: trigger })}
        <ExpandCellContent>{node}</ExpandCellContent>
      </>
    );
  };
  const hit = { placed: false };
  const next = replaceExpandLeaf(columns, { expandable, selection, screens }, (leaf) => {
    // 落点列有宿主 `onCell`(可能 rowSpan / colSpan = 0 合并单元格,被合并的行没有这一格):保留 antd 展开列,每行各有箭头。
    // 按内容定宽(列 `fit`)只补测量标记的包装不算。
    if (hostOnCellOf(leaf)) return [leaf];
    hit.placed = true;
    return [wrapColumnRender(leaf, cell)];
  });
  // 找不到落点(下标越界、只剩勾选列):不关 antd 的展开列,否则就没有地方能展开了。
  if (!hit.placed) return { expandable, columns };
  const config: ExpandableConfig<T> = {
    ...expandable,
    expandedRowKeys: [...keys],
    onExpand,
    showExpandColumn: false,
    expandIconColumnIndex: undefined,
    defaultExpandedRowKeys: undefined,
    defaultExpandAllRows: undefined,
  };
  return { expandable: config, columns: next };
}
