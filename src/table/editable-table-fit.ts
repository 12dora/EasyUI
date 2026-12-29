/**
 * `EditableTable` 的按内容定宽(列 `fit`)与按权重分余量(列 `grow`)—— 纯计算,不碰 DOM(实测见 `editable-table-fit-measure`)。
 * 计算本身与列表表格共用(`width-budget` 的 `weightedSizesOfSpecs`);这里只把 `EditableColumn` 换算成 `FitSpec`(值类型 `kind` 给缺省下限 / 定宽 / 权重)。
 *
 * - 任一列写了 `fit` 或 `grow` 才走这里;都没写时表格照旧(弹性列各按弹性下限的最大值预留、均分余量)。
 * - 每列的基础宽:显式 `width` > `fit` 量出的宽(夹在上下限之间)> 值类型定宽 / 弹性下限,都不小于表头所需。
 * - 余量 = 容器宽 − 各列基础宽之和,按 `grow` 比例分;最后一个可伸展列不写数字宽、只给下限,由浏览器把剩下的全给它,
 *   注入列(拖柄)与表格边框的误差都落在它身上,不出横向滚动、右侧不留白。容器还没量到时可伸展列按下限的最大值预留(同旧口径)。
 * - 缺省权重:弹性类型(`picker` / `text`、没写 `kind`)1,定宽类型 0(列表表格缺省一律 0,见 `table-column-layout` 的 `listFittedColumns`)。
 */
import { fixedWidthOfKind, minWidthOfKind } from "../value-kind";
import { headerMinWidthOf } from "./node-text";
import type { EditableColumn } from "./editable-table-types";
import {
  fitWidthOfSpec,
  growOfSpec,
  specFits,
  weightedSizesOfSpecs,
  type ColumnSizes,
  type FitSpec,
  type FitWidths,
  type GrowSpace,
} from "./width-budget";

export { FIT_MAX_WIDTH, FIT_SHRINK_HYSTERESIS, settleFitWidths, type ColumnSizes, type FitWidths, type GrowSpace } from "./width-budget";

/** `EditableColumn` → 共用计算的输入。 */
function specOf<T extends object>(column: EditableColumn<T>): FitSpec {
  const fixed = fixedWidthOfKind(column.kind);
  const minimum = minWidthOfKind(column.kind);
  return {
    key: column.key,
    width: column.width,
    fit: column.fit,
    grow: column.grow,
    header: headerMinWidthOf(column),
    floor: minimum ?? fixed ?? 0,
    base: fixed ?? minimum ?? 0,
    defaultGrow: fixed === undefined ? 1 : 0,
  };
}

/** 这一列按内容定宽(显式 `width` 优先,不量)。 */
export function fitsContent<T extends object>(column: EditableColumn<T>): boolean {
  return specFits(column);
}

/** 表格按权重分余量:任一列写了 `fit` 或 `grow`。 */
export function isWeighted<T extends object>(columns: ReadonlyArray<EditableColumn<T>>): boolean {
  return columns.some((column) => fitsContent(column) || column.grow !== undefined);
}

/** `fit` 列的宽:实测值夹在 [下限, 上限];还没量到时取下限。 */
export function fitWidthOf<T extends object>(column: EditableColumn<T>, measured: number | undefined): number {
  return fitWidthOfSpec(specOf(column), measured);
}

/** 余量权重:显式 `width` 不伸展;缺省弹性类型 1、定宽类型 0。 */
export function growOf<T extends object>(column: EditableColumn<T>): number {
  return growOfSpec(specOf(column));
}

/** 按权重分余量后的各列宽(与 `columns` 同序)。 */
export function weightedSizesOf<T extends object>(columns: ReadonlyArray<EditableColumn<T>>, fits: FitWidths, space: GrowSpace): ColumnSizes[] {
  return weightedSizesOfSpecs(columns.map(specOf), fits, space);
}
