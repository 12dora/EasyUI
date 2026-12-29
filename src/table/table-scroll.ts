/**
 * 表格的横向滚动与列布局,`DataTable` / `ClientTable` / `DataTableShell` 共用这一处(纯计算)。
 *
 * - 缺省:宿主给的 `scroll` → `TABLE_SCROLL`(`x: "max-content"`,列保持宽度、窄处横向滚动),
 *   `tableLayout` 交给 antd(或宿主 `antdProps.tableLayout`);
 * - 有用户列宽(拖过表头,或正在拖)时:`tableLayout="fixed"`,`scroll.x` = 实际渲染列宽之和
 *   (含勾选列、展开箭头列、拖柄列)。`max-content` 会按内容重新撑宽,和手调的宽度互相打架。
 *   宿主 `scroll.x` 被替换,`scroll.y` 等其余字段保留。
 *   rc-table 给滚动表格写死了 `min-width: 100%`:列宽之和不足容器时浏览器把余量按比例摊给每一列,
 *   画出来的宽度就不等于存下的宽度(拖动跟不上指针、←反而变宽)。所以定宽时根节点加 `SIZED_TABLE_CLASS`
 *   取消这条下限,表格按列宽之和画,不足处右侧留白。
 *
 * - 列定义声明了宽度(`fixedLayout`,`EditableTable` 按值类型 `kind` 给列宽):同样 `tableLayout="fixed"` + `scroll.x` = 列宽之和。
 *   全部列都是数字 `width` 时与用户列宽一样加 `SIZED_TABLE_CLASS`(按列宽之和画);有弹性列(没有数字 `width`、用 `minWidth` 声明下限)时
 *   不加,表格至少撑满容器,余量由弹性列平分(定宽布局下无 `width` 的列均分剩余宽度);只有下限之和超过容器才横向滚动。
 *
 * - 虚拟滚动(`virtual`,见 `table-virtual.tsx`):antd 要求 `scroll.x` / `scroll.y` 都是数字。`scroll.x` = 列宽之和
 *   (`virtualWidthSum`:数字 `width`(含列宽预设、用户列宽)照计,没有数字宽度的列按下限 `minWidthOf` 计,
 *   rc-table 再把多出的宽度摊给它们;`responsive` 列与列宽预算同口径不计,
 *   宿主自定义箭头时 antd 补的展开列也不计 —— 合计只是下限,rc-table 把余量摊给各列),`scroll.y` = 表体高度;宿主 `scroll.x` / `scroll.y` 被替换,其余字段保留。
 *   有用户列宽时同样 `tableLayout="fixed"`。
 *
 * - 列宽合计超出容器(`overflow`,有钉住的列)而不定宽时:`scroll.x` = 列宽下限之和(数字),`tableLayout` 显式 `auto`
 *   (rc-table 对「钉住的列 + 数字 `scroll.x`」缺省切 `fixed`,没有数字宽度的列会被平分、压得比表头还窄,0.96.1)。
 */
import type { TableProps } from "antd";
import type { ColumnsType } from "antd/es/table";

import { edgeLeavesOf, minWidthOf } from "./column-state";
import { TABLE_SCROLL } from "./table-scroll-default";
import type { MobileColumn } from "./table-columns";
import { columnWidths, type WidthColumn } from "./width-budget";

/**
 * 定宽(有用户列宽)时表格根节点的类:去掉 rc-table 内联的 `min-width: 100%`。规则在 `table.css`
 * (`.eui-table-sized`):内容表、分离的表头(`scroll.y` / `sticky`)、表体三处都要去掉,否则表头按 100% 摊开、
 * 与表体列错位;展开行里嵌套的表格恢复 100%(不受外层定宽影响)。
 * 1. antd ≥ 6.5(@rc-component/table 1.x);2. 没有 token 或属性能关掉这条内联样式;3. rc-table 不再写死时删掉。
 */
export const SIZED_TABLE_CLASS = "eui-table-sized";

/**
 * 列宽合计超出表格容器(`useWidthBudget` 实测 `sum > container`)时表格根节点的类:
 * `table.css` 据此显式画出横向滚动条与右固定列左缘阴影,且 `tableScrollOf` 把 `scroll.x` 提升为含右固定列在内的总像素宽,
 * 保证滚到最右时最后一列数据完全让开右固定操作列。
 */
export const OVERFLOW_TABLE_CLASS = "eui-table-overflow-x";

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量(同 table-measure)。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

type Scroll = NonNullable<TableProps<object>["scroll"]>;

export interface TableScrollInput {
  /** 宿主的 `scroll` 属性。 */
  scroll: Scroll | undefined;
  /** 交给 antd 的最终列(含注入列)。 */
  columns: readonly WidthColumn[] | undefined;
  /** 勾选列宽(`selectionWidthOf`),0 = 没有。 */
  selection: number;
  /** 有用户列宽(`hasUserWidths` 或正在拖),或列宽全部由列定义给出(`fixedLayout` 且没有弹性列)。 */
  sized: boolean;
  /** 列定义声明了宽度(`TableColumnLayoutProps.fixedLayout`):`tableLayout="fixed"`,`scroll.x` = 列宽之和(弹性列计 `minWidth`)。 */
  fixedLayout?: boolean;
  /** 虚拟滚动的表体高度(`useTableVirtual().height`);`undefined` = 不是虚拟模式。 */
  virtualHeight?: number;
  /** 列宽合计已超出容器宽度(`useWidthBudget`):`scroll.x` 至少取含右固定列在内的列宽总和,防止 `max-content` 下右固定列盖住末列。 */
  overflow?: boolean;
}

export interface TableScroll {
  scroll: Scroll;
  /** 只在需要时给值;`undefined` = 不覆盖宿主 / antd 缺省。 */
  tableLayout: TableProps<object>["tableLayout"] | undefined;
}

/** 列宽之和(px):`hidden` / `responsive` 列不计,列组下钻到叶子列(与列宽预算同一个遍历 `columnWidths`)。 */
export function columnWidthSum(columns: readonly WidthColumn[] | undefined, selection = 0): number {
  return columnWidths(columns ?? []).reduce((total, entry) => total + entry.width, selection);
}

/** 有没有弹性列:叶子列没有数字 `width`(`hidden` / `responsive` 列不计)。定宽表有弹性列时不加 `SIZED_TABLE_CLASS`,余量由弹性列吸收。 */
export function hasFlexibleColumn(columns: readonly WidthColumn[] | undefined): boolean {
  return (columns ?? []).some((column) => {
    if (column.hidden === true || column.responsive) return false;
    if (Array.isArray(column.children) && column.children.length > 0) return hasFlexibleColumn(column.children as readonly WidthColumn[]);
    return !(typeof column.width === "number" && column.width > 0);
  });
}

/** 虚拟表的列宽之和(px):同 `columnWidthSum`,只是没有数字 `width` 的列按 `minWidthOf` 下限计(首 / 末列按表格边距,同 `applyColumnState`)。 */
export function virtualWidthSum(columns: readonly WidthColumn[] | undefined, selection = 0): number {
  const list = columns ?? [];
  const edges = edgeLeavesOf(list as unknown as ColumnsType<unknown>);
  const minimumOf = (column: WidthColumn): number => minWidthOf(column as unknown as MobileColumn<unknown>, edges.has(column));
  return columnWidths(list, minimumOf).reduce((total, entry) => total + entry.width, selection);
}

/** 虚拟表要有 `columns`(JSX 子元素写列时量不到列宽,`scroll.x` 只剩勾选列宽,单元格会塌掉)。 */
function hasResizable(columns: readonly WidthColumn[]): boolean {
  return columns.some((column) => {
    const { children, resizable } = column as WidthColumn & { resizable?: unknown };
    if (Array.isArray(children) && children.length > 0) return hasResizable(children as readonly WidthColumn[]);
    return resizable === true;
  });
}

/**
 * 虚拟表的组合限制(开发期抛错):
 *   - 要有 `columns`(JSX 子元素写列时量不到列宽,`scroll.x` 只剩勾选列宽,单元格会塌掉);
 *   - 不能有 `resizable` 列(rc-table 虚拟表在列宽之和不足时用 JS 按比例拉宽各列,画出来的宽度 ≠ 存下的宽度;
 *     虚拟表体是 div 单元格,拖动中也跟不上表头)。
 */
function assertVirtualColumns(columns: readonly WidthColumn[] | undefined): void {
  if (process.env.NODE_ENV === "production") return;
  if (!columns) throw new Error("EasyUI 表格:`virtual` 需要 `columns` 属性(不支持用 <Table.Column> 子元素写列)。");
  if (hasResizable(columns)) throw new Error("EasyUI 表格:`virtual` 与 `resizable` 列不能同时使用(虚拟表会按比例拉宽列,拖动改宽对不上)。请去掉其中一个。");
}

function overflowScrollX(scroll: Scroll | undefined, columns: readonly WidthColumn[] | undefined, selection: number): number {
  const needed = virtualWidthSum(columns, selection);
  const given = typeof scroll?.x === "number" ? scroll.x : 0;
  return Math.max(needed, given);
}

export function tableScrollOf({ scroll, columns, selection, sized, fixedLayout = false, virtualHeight, overflow = false }: TableScrollInput): TableScroll {
  const fixed = sized || fixedLayout;
  if (virtualHeight !== undefined) {
    assertVirtualColumns(columns);
    return { scroll: { ...scroll, x: virtualWidthSum(columns, selection), y: virtualHeight }, tableLayout: fixed ? "fixed" : undefined };
  }
  if (!fixed) {
    if (!overflow) return { scroll: scroll ?? TABLE_SCROLL, tableLayout: undefined };
    // 显式 `auto`:rc-table 遇到钉住的列 + 数字 `scroll.x` 会自动切 `fixed`,而这时列没有数字宽度(只有 `minWidth`,
    // `<col>` 上的 min-width 在定宽布局里不生效),浏览器把 `scroll.x` 平分给各列 —— 表头长的列被压到比标题还窄、格子溢出。
    // 自动布局下列宽仍按内容 / 表头撑开,`scroll.x` 只当表格的最小宽度(右固定列照样让开末列)。
    return { scroll: { ...scroll, x: overflowScrollX(scroll, columns, selection) }, tableLayout: "auto" };
  }
  return { scroll: { ...scroll, x: columnWidthSum(columns, selection) }, tableLayout: "fixed" };
}
