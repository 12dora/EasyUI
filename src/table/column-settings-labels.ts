/**
 * 列设置 / 拖动列宽的双语默认文案(纯数据, 服务端也可 import)。
 * 表格上经 `labels.columnSettings` 逐键覆盖;单独用 `ColumnSettings` 时经它自己的 `labels`。
 */
import type { BilingualLabels } from "../label-locale";

export interface ColumnSettingsLabels {
  /** 触发按钮与浮层的名字。 */
  columnSettings: string;
  /** 浮层顶部「全部显示」勾选框。 */
  show: string;
  /** 恢复缺省列顺序、显隐与列宽。 */
  reset: string;
  /** 表头列宽拖柄的读屏名字(后面接列标题)。 */
  resizeColumn: string;
  /** 拖柄的悬浮提示:拖动改宽、双击恢复这一列的缺省宽度。 */
  resizeHint: string;
}

export const COLUMN_SETTINGS_LABEL_CATALOG: BilingualLabels<ColumnSettingsLabels> = {
  name: "columnSettings",
  "zh-CN": {
    columnSettings: "列设置",
    show: "显示",
    reset: "恢复默认",
    resizeColumn: "拖动调整列宽",
    resizeHint: "拖动调整列宽，双击恢复默认",
  },
  en: {
    columnSettings: "Columns",
    show: "Show",
    reset: "Restore defaults",
    resizeColumn: "Drag to resize column",
    resizeHint: "Drag to resize, double-click to reset",
  },
};
