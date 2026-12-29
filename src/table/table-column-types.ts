/**
 * EasyUI 的列定义类型(0.87):`MobileColumn`(叶子列)与 `MobileColumnGroup`(列组)的并集。
 *
 * antd 的 `ColumnsType` / `ColumnGroupType` 不认识 EasyUI 加的列选项(`divider`、`mobile`、`kind` ……),
 * 内联写 `{ title, children, divider: "end" }` 会报多余属性。四张表格(`DensityTable` / `DataTable` /
 * `ClientTable` / `DataTableShell`)的 `columns` 用这里的 `TableColumns<T>`;antd 的 `ColumnsType<T>`
 * 照样能传进来(它是 `TableColumns<T>` 的子集),表格内部再按 antd 的类型交给 antd。
 *
 * 纯类型文件:`@easy-enterprise/ui/table/columns` 轻入口引用它不增加运行时扇出。
 */
import type { MobileColumn } from "./table-columns";

/** 列组:与 antd `ColumnGroupType` 同形(没有 `dataIndex`,必须有 `children`),子列同样可写 EasyUI 列选项。 */
export interface MobileColumnGroup<T> extends Omit<MobileColumn<T>, "dataIndex"> {
  children: TableColumns<T>;
}

/** 一列:叶子列或列组。 */
export type TableColumn<T> = MobileColumn<T> | MobileColumnGroup<T>;

/** 表格的 `columns`:antd `ColumnsType<T>` 可直接赋给它。 */
export type TableColumns<T> = TableColumn<T>[];
