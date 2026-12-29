"use client";

/**
 * `DataTable` / `ClientTable` 的 `actions` 属性:末尾补一列钉右的操作列。
 *
 * 列本身就是 `actionsColumn`(同一份宽度档位、`kind: "actions"`、`data-part="row-actions"` 容器),
 * 这里只把属性形态接上,并保证列数组身份稳定。
 */

import type { ColumnsType } from "antd/es/table";
import { useMemo, useRef, type ReactNode } from "react";

import { actionsColumn, type ActionsColumnOptions } from "./column-preset-actions";
import type { RowAction } from "./row-actions";

/**
 * 钉右的操作列(表头与单元格居中)。格子只由 `items` 画:返回本行的 `RowAction[]`,库画成 xs 文字链接(`danger` → `ghost-danger`),
 * 最多露出 `maxInline`(缺省 2)个、其余进「⋯」,与 `ListRow actions` 同一外观;没有宿主 `render` —— 行动作的强调由位置决定。
 * 本行没有动作时可用 `note` 显示一句弱化说明(只收字符串)。
 */
export interface DataTableActions<T> {
  /** Column title, usually "Actions". */
  title: ReactNode;
  /** 本行的结构化行动作;空数组 = 本行无操作。 */
  items: (row: T) => readonly RowAction[];
  /** 本行没有动作时操作格里的弱化说明(「已锁定」);只收字符串,test id 为 `${testId}-note`。 */
  note?: (row: T) => string | null | undefined;
  /** 像素值(作为下限),或 `COLUMN_WIDTH.actions` 的档位(`one` / `oneMenu` / `two` / `twoPlusMenu`);缺省不设档位(下限 = 表头宽,列宽由实测决定)。 */
  width?: ActionsColumnOptions["width"];
  /** 实测列宽的上限(px);省略时不封顶。 */
  maxWidth?: number;
  /** 每行最多露出的动作数(缺省 2),其余进「⋯」;三个动作都要直接看到时写 3。 */
  maxInline?: ActionsColumnOptions["maxInline"];
  /** Test id put on each action cell's wrapper;「⋯」为 `${testId}-more`。 */
  testId?: string;
  /** 余量权重(同 `actionsColumn` 的 `grow`):表格按 `fit` / `grow` 定宽时,容器多出的宽度给这一列。 */
  grow?: number;
}

/**
 * 交给卡片的版本标记:宿主的 `cellsVersion` 与 `actions.items` / `actions.note`(操作列经 ref 读它们,列身份不变)任一变了就换一个新值,
 * 否则保持同一个,卡片照常按 `memo` 跳过。
 */
export function useCardsVersion<T>(cellsVersion: unknown, actions: DataTableActions<T> | undefined): unknown {
  const items = actions?.items;
  const note = actions?.note;
  return useMemo(() => ({ cellsVersion, items, note }), [cellsVersion, items, note]);
}

const NO_ACTIONS: readonly RowAction[] = [];

/**
 * 宿主给了 `actions` 就在末尾补操作列(与卡片共用同一份列定义)。
 * 列数组只随 `columns` 身份与操作列的静态字段(有无 / title / width / maxInline / testId / grow / 有无 note)重建:
 * 宿主每次渲染给新的 `actions` 对象也不换列身份,antd 的表头筛选浮层等不会被重置;
 * `items` / `note` 经 ref 取最新一份,处理函数不会过期。
 */
export function useActionsColumns<T extends object>(columns: ColumnsType<T>, actions: DataTableActions<T> | undefined): ColumnsType<T> {
  const latest = useRef(actions);
  latest.current = actions;
  const present = Boolean(actions);
  const { title, width, maxWidth, maxInline, testId, grow } = actions ?? {};
  return useMemo(() => {
    if (!present) return columns;
    const items = (row: T) => latest.current?.items(row) ?? NO_ACTIONS;
    const note = (row: T) => latest.current?.note?.(row);
    return [...columns, actionsColumn<T>({ title }, { items, note, width, maxWidth, maxInline, testId, grow })];
  }, [columns, present, title, width, maxWidth, maxInline, testId, grow]);
}
