/**
 * 单元格裁剪标记:落在 `<td>` 上的 `data-cell`,`table.css` 按属性认,不在每格里用 `:has()` 查找按钮 / 编辑器。
 *
 * - `"controls"`(`withControls`,公开):宿主自绘的按钮组 / 链接 + 按钮 / `Space` 里的多个控件。整格及其内容都不裁剪。
 * - `"actions"`(`actionsColumn`、`actions` 属性、`EditableTable` 行动作列):格本身不裁剪;动作条包装 `row-actions`
 *   与其中按钮本来就不裁剪,格里其余内容照常。
 * - `"editable"`(`EditableTable` 编辑列):格与直接内容不裁剪(编辑器自己管溢出),格里的单个文字按钮照常省略。
 */

import type { HTMLAttributes, TdHTMLAttributes } from "react";

import type { MobileColumn } from "./table-columns";

type CellProps = HTMLAttributes<HTMLElement> | TdHTMLAttributes<HTMLElement>;
type OnCell<T> = NonNullable<MobileColumn<T>["onCell"]>;

export type CellClipKind = "controls" | "actions" | "editable";

type MarkProps = CellProps & Record<"data-cell", CellClipKind>;

const MARKS: Record<CellClipKind, MarkProps> = {
  controls: { "data-cell": "controls" },
  actions: { "data-cell": "actions" },
  editable: { "data-cell": "editable" },
};
const ONLY: Record<CellClipKind, () => CellProps> = {
  controls: () => MARKS.controls,
  actions: () => MARKS.actions,
  editable: () => MARKS.editable,
};

/**
 * 给列补上裁剪标记(内部用;宿主用 `withControls`)。宿主的 `onCell` 照常生效,只在结果上补标记;
 * 没有宿主 `onCell` 时每种标记用同一个函数(列身份稳定时单元格属性也稳定)。
 */
export function withCellClip<T>(column: MobileColumn<T>, kind: CellClipKind): MobileColumn<T> {
  const host: OnCell<T> | undefined = column.onCell;
  const mark = MARKS[kind];
  const onCell: OnCell<T> = host ? (record, index) => ({ ...host(record, index), ...mark }) : ONLY[kind];
  return { ...column, onCell };
}

/**
 * 把列标成控件格:格里放按钮组、链接 + 按钮、antd `Space` 里的多个控件时用,整格及其内容不被表格裁剪
 * (单个文字按钮 / 长名称不用,它们照常截断省略)。操作列请直接用 `actionsColumn`(已带标记)。
 */
export function withControls<T>(column: MobileColumn<T>): MobileColumn<T> {
  return withCellClip(column, "controls");
}

/*
 * 按内容定宽(列 `fit`)的列标记,用 `Symbol.for`(展开复制列时随列走;各模块不必为它互相连接):
 * - `CLAMP_FIT_MARK`:`withEllipsis(col, { fit })` 的省略列 —— 容器放不下时可往下限收窄;
 * - `ACTIONS_FIT_MARK`:`actionsColumn` 的实测配置(下限 = 档位或宿主 `width`,上限 = 显式 `maxWidth`,缺省不封顶);
 * - `FIT_ON_CELL_HOST`:按内容定宽给 `fit` 列包的 `onCell` 上记着宿主原来的 `onCell`(没有时 `null`)。
 */
export const CLAMP_FIT_MARK: unique symbol = Symbol.for("easyui.table.clampFit");
export const ACTIONS_FIT_MARK: unique symbol = Symbol.for("easyui.table.actionsFit");
export const FIT_ON_CELL_HOST: unique symbol = Symbol.for("easyui.table.fitOnCellHost");

export interface ActionsFitMark {
  floor: number;
  max?: number;
}

export function actionsFitMarkOf(column: object): ActionsFitMark | undefined {
  return (column as { [ACTIONS_FIT_MARK]?: ActionsFitMark })[ACTIONS_FIT_MARK];
}

type MarkedOnCell<T> = OnCell<T> & { [FIT_ON_CELL_HOST]?: OnCell<T> | null };

/** 给 `fit` 列包一层 `onCell`,补上测量用的列标记属性;宿主的 `onCell` 照常生效并记在包装上。 */
export function withFitCellAttr<T>(column: MobileColumn<T>, attr: string, key: string): MobileColumn<T> {
  const host = hostOnCellOf(column);
  const onCell: MarkedOnCell<T> = (record: T, index?: number) => ({ ...host?.(record, index), [attr]: key }) as ReturnType<OnCell<T>>;
  onCell[FIT_ON_CELL_HOST] = host ?? null;
  return { ...column, onCell };
}

/** 列上宿主自己的 `onCell`:按内容定宽的包装不算(展开箭头落点据此判断格会不会被合并)。 */
export function hostOnCellOf<T>(column: MobileColumn<T>): OnCell<T> | undefined {
  const onCell = column.onCell as MarkedOnCell<T> | undefined;
  if (!onCell) return undefined;
  const host = onCell[FIT_ON_CELL_HOST];
  return host === undefined ? onCell : (host ?? undefined);
}
