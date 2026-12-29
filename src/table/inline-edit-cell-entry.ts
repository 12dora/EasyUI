/**
 * `@easy-enterprise/ui/table/inline-edit-cell` —— 只读表格里一格的就地编辑:`InlineEditCell` + 默认文案目录。
 * 单独成入口,不进 `./table`:不用它的宿主不为它付体积。同一界面只编辑一格的范围 `InlineEditScope` 在 `./primitives/inline-edit-scope`(这里同名再导出)。
 */

export { InlineEditCell, type InlineEditCellControl, type InlineEditCellProps } from "./inline-edit-cell";
export { INLINE_EDIT_CELL_LABEL_CATALOG, type InlineEditCellLabels } from "./inline-edit-cell-labels";
export { InlineEditScope, useInlineEdit, type InlineEdit } from "../primitives/inline-edit-scope";
