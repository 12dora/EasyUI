"use client";

/**
 * 操作列预设 `actionsColumn`:单独成文件,`DataTable` / `ClientTable` 的 `actions` 属性只引它,
 * 不连带指标 / 状态 / 人员列的渲染件。`column-presets` 同名再导出。
 */

import type { ReactNode } from "react";

import { BUTTON_LABEL_CAP_CLASS, ROW_ACTIONS_SPACING_CLASS } from "../primitives/button-classes";
import { ACTIONS_FIT_MARK, withCellClip, type ActionsFitMark } from "./cell-controls";
import { COLUMN_WIDTH, base } from "./column-preset-base";
import { RowActionText } from "./row-action-text";
import { rowActionsNode, type MaxInlineActions, type RowAction } from "./row-actions";
import type { MobileColumn } from "./table-columns";

/** 本行动作的取法(`actionsColumn` 与表格 `actions` 属性共用):`items` 必给,`note` 是无动作时的弱化说明。 */
export interface RowActionsSource<T> {
  /**
   * 本行的结构化行动作:库画成 xs 文字链接(`danger` → `ghost-danger`),最多露出 `maxInline`(缺省 2)个、其余进「⋯」,与 `ListRow actions` 同一外观。
   * 空数组 = 本行无操作。操作格只能经它出按钮 —— 宿主不自画格子(强调由位置决定)。
   */
  items: (record: T, index: number) => readonly RowAction[];
  /**
   * 本行没有动作(`items` 返回空数组)时在操作格里显示的一句弱化说明(「已锁定」「已出库」),画成 `RowActionText tone="muted"`;
   * 只收字符串,放不进按钮。返回空 / `null` 时格子留空。test id 为 `${testId}-note`。
   */
  note?: (record: T, index: number) => string | null | undefined;
}

export interface ActionsColumnOptions<T = unknown> extends RowActionsSource<T> {
  /**
   * 像素值或 `COLUMN_WIDTH.actions` 的键;缺省不设档位(下限 = 表头所需宽度,列宽由实测按钮决定)。
   * 作为实测列宽的**下限**（floor），按钮更宽时列宽自动扩展容纳，不截断或折行；需要封顶时显式传 `maxWidth`。
   */
  width?: number | keyof typeof COLUMN_WIDTH.actions;
  /** 实测列宽的上限(px);省略时不封顶,由操作格内容决定。 */
  maxWidth?: number;
  /** 每行最多露出的动作数(缺省 2),其余进「⋯」;三个动作都要直接看到的表格(单证清单)写 3。 */
  maxInline?: MaxInlineActions;
  /** 每格动作容器(`data-part="row-actions"`)的 test id;「⋯」为 `${testId}-more`,说明为 `${testId}-note`。 */
  testId?: string;
  /**
   * 余量权重(列 `grow`,见 `MobileColumn.grow`):`ClientTable` / `DataTable` 里有列写了 `fit` / `grow` 时,
   * 容器多出的宽度分给这一列(按钮仍居中),而不是摊到名称列上;实测与档位宽取大作为基础宽。
   */
  grow?: number;
}

/** 操作列的列定义部分(标题、key、className、onHeaderCell 等);没有 `render` / `dataIndex` —— 格子由库按 `items` 画。 */
export type ActionsColumnBase<T> = Omit<MobileColumn<T>, "render" | "dataIndex">;

function resolveActionsFloorPx<T>(options: ActionsColumnOptions<T>): number {
  const width = options.width;
  // 不给档位时下限只取表头宽(`base` 里与表头需求取大),列宽交给实测:单个「查看」不再白占 120px、把数据列挤到钉列底下。
  const rawPx = width === undefined ? 0 : typeof width === "number" ? width : COLUMN_WIDTH.actions[width];
  if (options.maxWidth !== undefined && options.width === undefined) return Math.min(rawPx, options.maxWidth);
  return rawPx;
}

function buildActionsFitMark(sizedWidth: unknown, fallback: number, maxWidth: number | undefined): ActionsFitMark {
  const floor = typeof sizedWidth === "number" ? sizedWidth : fallback;
  return maxWidth === undefined ? { floor } : { floor, max: maxWidth };
}

/** 本行操作格的内容:有动作画链接组;没有动作时画弱化说明(有的话);都没有为 `null`。 */
export function rowActionsCell<T>(source: RowActionsSource<T> & Pick<ActionsColumnOptions<T>, "maxInline">, record: T, index: number, testId: string | undefined): ReactNode {
  const items = source.items(record, index);
  if (items.length > 0) return rowActionsNode(items, testId, source.maxInline);
  const note = source.note?.(record, index);
  return note ? (
    <RowActionText tone="muted" wrap testId={testId ? `${testId}-note` : undefined}>
      {note}
    </RowActionText>
  ) : null;
}

/**
 * 操作列:钉在右侧、`key: "actions"`(宿主已给 `key` 则保留)、表头与单元格水平居中、按渲染出的操作格实测宽度(`max(下限, 实测内容 + 格边距)`,
 * 显式 `maxWidth` 才封顶)、单元格与动作条永不换行。
 * 格子只由 `options.items`(结构化 `RowAction[]`)画:xs 文字链接 + 「⋯」;无动作时可显示 `note` 弱化说明。没有宿主 `render`
 * —— 行动作的强调由位置决定,宿主放不进填充 / 描边按钮(手写 `key: "actions"` + `render` 的列由门禁 `easy-ui/row-action-emphasis` 报出)。
 * 各行动作按列对齐:从右数第 k 个动作落在同一列(只有一个动作的行落在最右一列),列宽取本页该列最宽的动作(`row-actions-grid.ts` 随列宽一起量);
 * 整块在格里居中,表头标题对着块的中线。
 * 输出包进 `data-part="row-actions"`;格上带 `data-cell="actions"` 标记(`table.css` 不裁剪动作格:按钮被截掉就点不到);
 * `kind: "actions"` 让手机卡片把它放进卡片底部操作区。`DataTable` / `ClientTable` 的 `actions` 属性生成的就是这一列。
 */
export function actionsColumn<T>(column: ActionsColumnBase<T>, options: ActionsColumnOptions<T>): MobileColumn<T> {
  const px = resolveActionsFloorPx(options);
  const grow = options.grow ?? column.grow;
  const sized = base(column as MobileColumn<T>, "actions", px, undefined);
  const fitMark = buildActionsFitMark(sized.width, px, options.maxWidth);
  const built = withCellClip<T>(
    {
      ...(grow === undefined ? sized : { ...sized, grow }),
      key: column.key ?? "actions",
      fixed: "right",
      align: column.align ?? "center",
      render: (_value: unknown, record: T, index: number) => wrapRowActions(rowActionsCell(options, record, index, options.testId), options.testId),
    },
    "actions",
  );
  return Object.assign(built, { [ACTIONS_FIT_MARK]: fitMark });
}

/**
 * 动作条:与 `ListRow` 操作条同一套间距(`ROW_ACTIONS_SPACING_CLASS`)与标签 12em 封顶,永不折行。
 * 表格格子里由 `table.css` 按 `data-actions-grid` 靠右排进对齐的各列;手机卡片没有列,按自己的间距排。
 */
const ROW_ACTIONS_BAR_CLASS = `inline-flex flex-nowrap items-center justify-center-safe ${ROW_ACTIONS_SPACING_CLASS} whitespace-nowrap ${BUTTON_LABEL_CAP_CLASS}`;

/** 操作格内容包进 `data-part="row-actions"`;空结果不包容器,卡片也就不出空的动作行。 */
function wrapRowActions(node: ReactNode, testId: string | undefined): ReactNode {
  if (node === null || node === undefined) return null;
  return (
    <div data-part="row-actions" data-actions-grid="" data-test-id={testId} className={ROW_ACTIONS_BAR_CLASS}>
      {node}
    </div>
  );
}
