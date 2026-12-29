/**
 * `InlineEditCell`(表格格子里的就地编辑)的双语默认文案(纯数据,服务端也可 import)。
 * 值为空时宿主常把 `edit` 换成「补填」;读屏名由 `editName` 拼上格子的 `label`(「修改用途」)。
 */
import type { BilingualLabels } from "../label-locale";

export interface InlineEditCellLabels {
  /** 读态的入口链接。 */
  edit: string;
  save: string;
  cancel: string;
  /** 入口链接的读屏名:`action` = 当前入口文字(修改 / 补填),`label` = 格子的名称。 */
  editName: (action: string, label: string) => string;
  /** 同一范围里另一格正在编辑时,点入口的提示。 */
  finishEditing: string;
  /** 保存失败、宿主没给 `errorText` 时的错误。 */
  failed: string;
}

const zhCN = {
  edit: "修改",
  save: "保存",
  cancel: "取消",
  editName: (action, label) => `${action}${label}`,
  finishEditing: "请先保存或取消正在编辑的一格",
  failed: "保存失败，请重试",
} satisfies InlineEditCellLabels;

const en = {
  edit: "Edit",
  save: "Save",
  cancel: "Cancel",
  editName: (action, label) => `${action} ${label}`,
  finishEditing: "Save or cancel the cell you are editing first",
  failed: "Could not save. Try again.",
} satisfies InlineEditCellLabels;

export const INLINE_EDIT_CELL_LABEL_CATALOG: BilingualLabels<InlineEditCellLabels> = { name: "inlineEditCell", "zh-CN": zhCN, en };
