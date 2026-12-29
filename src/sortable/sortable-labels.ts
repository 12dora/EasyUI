/**
 * 拖拽排序的默认文案(纯数据, 服务端也可 import)。
 * `{n}` = 在可排序的那一组里的第几位(从 1 起),`{total}` = 组内总数。
 */
import type { BilingualLabels } from "../label-locale";

export interface SortableLabels {
  /** 拖柄的名字(`aria-label` / `title`)。 */
  dragHandle: string;
  /** 拖柄的角色说明(`aria-roledescription`,读屏用它替代「按钮」)。 */
  dragRole: string;
  /** 键盘拿起后的播报(含操作提示)。 */
  dragLifted: string;
  /** 键盘移动 / 上移下移按钮之后的播报。 */
  dragMoved: string;
  /** 放下后的播报。 */
  dragDropped: string;
  /** Esc 取消后的播报。 */
  dragCancelled: string;
  /** 紧凑版式下替代拖柄的两个按钮。 */
  moveUp: string;
  moveDown: string;
}

export const SORTABLE_LABEL_CATALOG: BilingualLabels<SortableLabels> = {
  name: "sortable",
  "zh-CN": {
    dragHandle: "拖动排序",
    dragRole: "排序手柄",
    dragLifted: "已拿起，当前第 {n} 位。方向键移动，空格放下，Esc 取消。",
    dragMoved: "已移到第 {n} 位",
    dragDropped: "已放到第 {n} 位",
    dragCancelled: "已取消排序",
    moveUp: "上移",
    moveDown: "下移",
  },
  en: {
    dragHandle: "Drag to reorder",
    dragRole: "drag handle",
    dragLifted: "Picked up at position {n}. Use the arrow keys to move, Space to drop, Escape to cancel.",
    dragMoved: "Moved to position {n}",
    dragDropped: "Dropped at position {n}",
    dragCancelled: "Reorder cancelled",
    moveUp: "Move up",
    moveDown: "Move down",
  },
};

/** 文案键(控制器按值比较文案,值没变就不换身份)。 */
export const SORTABLE_LABEL_KEYS = Object.keys(SORTABLE_LABEL_CATALOG["zh-CN"]) as (keyof SortableLabels)[];

/** `{n}` / `{total}` 插值。 */
export function formatSortLabel(template: string, n: number, total: number): string {
  return template.replaceAll("{n}", String(n)).replaceAll("{total}", String(total));
}
