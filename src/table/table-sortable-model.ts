/**
 * 表格行拖拽排序的文案:通用部分来自 `SORTABLE_LABEL_CATALOG`(`@easy-enterprise/ui/sortable`),
 * 表格多一条「按列排序时自动停用」的原因。拖拽模型本身在 `src/sortable/`,表格与 `SortableList` 共用。
 */

import { SORTABLE_LABEL_CATALOG, type SortableLabels } from "../sortable/sortable-labels";

export { reorderKeys, type SortPosition } from "../sortable/sortable-model";

/** 表格文案里的排序键;`{n}` = 在可排序的那一组里的第几位(从 1 起),`{total}` = 组内总数。 */
export interface TableSortLabels extends SortableLabels {
  /** 列排序生效、拖拽自动停用时拖柄上的原因(`title` / `aria-describedby`)。 */
  dragDisabledSorted: string;
}

export const TABLE_SORT_LABELS_ZH: TableSortLabels = {
  ...SORTABLE_LABEL_CATALOG["zh-CN"],
  dragDisabledSorted: "按列排序时不能拖动",
};

export const TABLE_SORT_LABELS_EN: TableSortLabels = {
  ...SORTABLE_LABEL_CATALOG.en,
  dragDisabledSorted: "Cannot reorder while sorted by a column",
};
