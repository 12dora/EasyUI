/**
 * `@easy-enterprise/ui/table/value-columns` —— 值列预设:`dateColumn` / `moneyColumn` / `quantityColumn` / `numericColumn`
 * 与默认列宽 `COLUMN_WIDTH`。
 *
 * 只依赖格式化与 `<Money>`,不加载 antd 与表格组件:宿主的「数量 / 金额列怎么显示」这类共享列定义从这里引入,
 * 测试不必为一个列预设把整个 `@easy-enterprise/ui/table` 拉进来;`@easy-enterprise/ui/table` 同名再导出。
 */

export { COLUMN_WIDTH, type EmptyPolicy } from "./column-preset-base";
export {
  dateColumn,
  moneyColumn,
  numericColumn,
  quantityColumn,
  type DateColumnOptions,
  type MoneyColumnOptions,
  type NumericColumnFormat,
  type NumericColumnOptions,
  type QuantityColumnOptions,
} from "./column-presets-value";
export type { ColumnKind, MobileColumn } from "./table-columns";
