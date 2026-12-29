/**
 * 表格汇总行(`summary` 渲染函数里用)的 antd `Table.Summary` 原样再导出,宿主不必为它单独 `import { Table } from "antd"`:
 *
 *   summary={() => (
 *     <TableSummary>
 *       <TableSummaryRow>
 *         <TableSummaryCell index={0}>合计</TableSummaryCell>
 *       </TableSummaryRow>
 *     </TableSummary>
 *   )}
 */
import { Table } from "antd";

export const TableSummary = Table.Summary;
export const TableSummaryRow = Table.Summary.Row;
export const TableSummaryCell = Table.Summary.Cell;
