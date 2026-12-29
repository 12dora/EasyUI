/**
 * 框选(类 Excel)单元格的外轮廓:矩形选区画成一个大框,Ctrl 并集按各自轮廓画,内部不画线。
 *
 * 只算「哪几边是选区外沿」,不碰 DOM:宿主在 `onCell` 里把 `rangeSelectionCellProps(...)` 展开到 `<td>` 上,
 * 淡底 + 2px 描边由 table.css 的 `.easy-range-cell` 画(内阴影,不占布局、不盖住固定列等原有底色)。
 * 颜色取令牌 `--easy-range-selection`(RGB 三元组,缺省 = 链接 / 焦点色 `--amber`,随明暗主题走)。
 */

/** 选区外轮廓的四条边:该方向上的邻格不在选区里就是外沿。 */
export interface RangeSelectionEdges {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

/** 单元格的 class(画淡底 + 描边)。 */
export const RANGE_SELECTION_CELL_CLASS = "easy-range-cell";
/** 外沿属性:空格分隔的边名(`top right bottom left` 的子集),table.css 按它画对应的边。 */
export const RANGE_SELECTION_EDGES_ATTR = "data-range-edges";

const SIDES = ["top", "right", "bottom", "left"] as const;

/**
 * 第 `row` 行、第 `col` 列的格子在选区里时,哪几边是选区外沿(邻格 = 同一行相邻列 / 同一列相邻行,按显示顺序的下标);
 * 格子本身不在选区里返回 null。`isSelected` 对越界下标应返回 false(越界邻格视为不在选区里)。
 */
export function rangeSelectionEdges(
  isSelected: (row: number, col: number) => boolean,
  row: number,
  col: number,
): RangeSelectionEdges | null {
  if (!isSelected(row, col)) return null;
  return {
    top: !isSelected(row - 1, col),
    right: !isSelected(row, col + 1),
    bottom: !isSelected(row + 1, col),
    left: !isSelected(row, col - 1),
  };
}

/** 展开到 `<td>`(antd `onCell`)上的属性。 */
export interface RangeSelectionCellProps {
  className?: string;
  "data-range-edges"?: string;
}

/** `rangeSelectionEdges` 的结果转成单元格属性:null(不在选区里)什么都不返回;否则 class + 外沿边名(内部格为空串)。 */
export function rangeSelectionCellProps(edges: RangeSelectionEdges | null): RangeSelectionCellProps {
  if (edges === null) return {};
  return {
    className: RANGE_SELECTION_CELL_CLASS,
    [RANGE_SELECTION_EDGES_ATTR]: SIDES.filter((side) => edges[side]).join(" "),
  };
}
