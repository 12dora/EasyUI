"use client";

/**
 * `EditableTable` 的列宽接线:任一列写了 `fit` / `grow` 时量容器宽与 `fit` 列内容宽,按权重算各列宽(`editable-table-fit`);
 * 都没写时返回 `null`,表格照旧按值类型定宽、弹性列均分余量。
 */
import { useMemo, useState, type RefObject } from "react";

import { textWidthUnits } from "../primitives/content-width";
import { useElementSize } from "../primitives/use-element-size";
import { fitsContent, isWeighted, weightedSizesOf, type ColumnSizes } from "./editable-table-fit";
import { FitReports, useFitWidths } from "./editable-table-fit-measure";
import type { EditableColumn, EditableRow, EditableTableMode } from "./editable-table-types";
import { headerMinWidthOf } from "./node-text";
import { SORT_COLUMN_WIDTH } from "./table-sortable";

/** 动作列宽:行模式两个按钮(编辑 删除 / 保存 取消),逐格模式只有删除。 */
const ACTIONS_WIDTH: Record<EditableTableMode, number> = { cell: 72, row: 120 };

/** 行上「在下方插入」按钮占的宽:文字(14px 汉字 / 7px 每单位)+ 按钮内边距与间隔。 */
function insertWidthOf(label: string | null): number {
  return label ? textWidthUnits(label) * 7 + 20 : 0;
}

/** 动作列宽,不小于表头标题所需;有「在下方插入」时加上它的宽。 */
export function actionsWidthOf(mode: EditableTableMode, title: string, insertLabel: string | null = null): number {
  return Math.max(ACTIONS_WIDTH[mode] + insertWidthOf(insertLabel), headerMinWidthOf({ title }));
}

/** 拖柄列按紧凑版式的上移 / 下移按钮宽预留(拖柄版式窄一半,多出的由最后一个可伸展列吸收)。 */
const SORT_RESERVE = SORT_COLUMN_WIDTH * 2;

export interface EditableSizingInput<T extends object> {
  rootRef: RefObject<HTMLElement | null>;
  columns: ReadonlyArray<EditableColumn<T>>;
  rows: readonly EditableRow[];
  cards: boolean;
  /** 动作列:有没有、哪种编辑方式、表头标题(定宽用)。 */
  actions: { shown: boolean; mode: EditableTableMode; title: string; insertLabel: string | null };
  sortable: boolean;
}

export interface EditableSizing {
  /** 各数据列的宽(与列同序);`null` = 照旧按值类型定宽。 */
  sizes: ColumnSizes[] | null;
  /** `fit` 列格内控件的回报口;没有 `fit` 列时为 `null`。 */
  reports: FitReports | null;
  /** `fit` 列的 key。 */
  fitKeys: ReadonlySet<string>;
}

export function useEditableSizing<T extends object>({ rootRef, columns, rows, cards, actions, sortable }: EditableSizingInput<T>): EditableSizing {
  const weighted = useMemo(() => isWeighted(columns), [columns]);
  const keys = useMemo(() => columns.filter(fitsContent).map((column) => column.key), [columns]);
  const fitKeys = useMemo(() => new Set(keys), [keys]);
  const [reports] = useState(() => new FitReports());
  const fits = useFitWidths({ rootRef, keys, rows, columns, reports, active: !cards && keys.length > 0 });
  const available = useElementSize(rootRef, { axis: "width", hysteresis: 1, enabled: weighted && !cards }).width;
  const reserved = (actions.shown ? actionsWidthOf(actions.mode, actions.title, actions.insertLabel) : 0) + (sortable ? SORT_RESERVE : 0);
  const sizes = useMemo(() => (weighted ? weightedSizesOf(columns, fits, { available, reserved }) : null), [weighted, columns, fits, available, reserved]);
  return { sizes, reports: keys.length > 0 ? reports : null, fitKeys };
}
