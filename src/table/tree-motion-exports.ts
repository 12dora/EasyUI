/** 表格子入口的分组桶:树形 / 可展开零件、列宽预算、行动效(由 index.ts 整体再导出)。 */

// 树形 / 可展开表的零件:宿主自己拼 antd Table 时用(DataTable / ClientTable / DataTableShell 已内置)。
// `withExpandCellContent` / `withExpandColumn` 只接管 EasyUI 箭头:`withDefaultExpandIcon` 补的,
// 或宿主用 `markEasyExpandIcon` 标过的 `TableExpandIcon` 包装。
export {
  TableExpandIcon,
  hasNestedRows,
  markEasyExpandIcon,
  withDefaultExpandIcon,
  withExpandToggleTestId,
  type ExpandLabels,
  type ExpandToggleLabel,
  type ExpandToggleTestId,
  type TableExpandIconProps,
  type TableExpandIconVariant,
} from "./data-table-expand";
export {
  ExpandCellContent,
  withExpandCellContent,
  type ExpandCellOptions,
  type ExpandScreens,
} from "./data-table-expand-cell";
export {
  DEFAULT_CHILD_INDENT,
  EXPAND_COLUMN_KEY,
  EXPAND_COLUMN_WIDTH,
  ExpandColumnContent,
  rowLevels,
  withExpandColumn,
  type ExpandColumnOptions,
  type ExpandPlacement,
} from "./data-table-expand-column";
export type { ExpandTree } from "./data-table-expand-tree";
export type { CardClassName } from "./table-cards-tree";

export type { PersonQuerySubject } from "../search/chinese-query";
export { DATE_RANGE_LABEL_CATALOG, TABLE_CARDS_LABEL_CATALOG, TABLE_CARDS_LABELS_EN, TABLE_LABEL_CATALOG, tableCardsLabelsOf, tableLabelsOf } from "./table-labels";
export {
  SELECTION_COLUMN_WIDTH,
  type WidthBudget,
  type WidthBudgetMode,
  type WidthBudgetOverflow,
} from "./width-budget";
export { TableWidthBudgetProvider, useTableWidthBudget, type TableWidthBudgetProviderProps } from "./width-budget-provider";
export {
  useRowMotion,
  rowKeyGetter,
  mergeRowMotionProps,
  ROW_ENTER_CLASS,
  ROW_EXIT_CLASS,
  ROW_FLASH_CLASS,
  type RowExit,
  type RowExitControl,
  type RowMotion,
  type RowMotionOptions,
  type RowMotionProps,
  type UseRowMotionOptions,
} from "./row-motion";
export { rowMotionOptions, useTableRowMotion, type RowMotionProp, type TableRowMotionArgs } from "./row-motion-prop";
// 行定位(`highlightRowKey` 的命令式版本;宿主自己拼 antd Table 时用)。
export { findTableRow, locateTableRow, useRowLocate, ROW_LOCATE_ATTR, ROW_LOCATE_MS, type LocateRowOptions } from "./row-locate";
