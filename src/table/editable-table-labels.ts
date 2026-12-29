/**
 * 可编辑表格(`EditableTable`)的双语默认文案(纯数据, 服务端也可 import)。
 * 行号 `row` 一律从 1 起。
 */
import type { BilingualLabels } from "../label-locale";

export interface EditableTableLabels {
  /** 表格下方的添加按钮。 */
  add: string;
  /** 动作列标题。 */
  actions: string;
  /** 行模式进入编辑 / 手机打开编辑面板。 */
  edit: string;
  save: string;
  cancel: string;
  /** 手机编辑面板(逐格编辑模式)的关闭按钮。 */
  done: string;
  remove: string;
  /** 行动作按钮的读屏名:`${动作} 第 N 行`。 */
  rowAction: (action: string, row: number) => string;
  /** 有错误的行的「编辑」按钮读屏名(参数为 `rowAction` 的结果)。 */
  rowInvalid: (name: string) => string;
  /** 手机编辑面板标题。 */
  editTitle: (row: number) => string;
  /** 删除确认的标题(`removeConfirm` 开启时)。 */
  removeTitle: (row: number) => string;
  /** 已到 `max` 行时添加按钮的原因。 */
  maxReached: (max: number) => string;
  /** 行模式下有行正在编辑时,其它行动作 / 添加按钮的原因。 */
  finishEditing: string;
  /** 错误汇总标题。 */
  errorTitle: string;
  /** 错误汇总里的一条:行号 + 字段错误文案。 */
  rowError: (row: number, message: string) => string;
  /** 行上「在下方插入」(`insertBelow`)。 */
  insertBelow: string;
  /** 粘贴时这一格的文字在选项里找不到(格上的字段错误)。 */
  pasteNoMatch: string;
  /** 粘贴到数字列的文字不是数字。 */
  pasteInvalid: string;
}

export const EDITABLE_TABLE_LABEL_CATALOG: BilingualLabels<EditableTableLabels> = {
  name: "editableTable",
  "zh-CN": {
    add: "添加一行",
    actions: "操作",
    edit: "编辑",
    save: "保存",
    cancel: "取消",
    done: "完成",
    remove: "删除",
    rowAction: (action, row) => `${action}第 ${row} 行`,
    rowInvalid: (name) => `${name}（有错误）`,
    editTitle: (row) => `编辑第 ${row} 行`,
    removeTitle: (row) => `删除第 ${row} 行？`,
    maxReached: (max) => `最多 ${max} 行`,
    finishEditing: "请先保存或取消正在编辑的行",
    errorTitle: "明细有误",
    rowError: (row, message) => `第 ${row} 行：${message}`,
    insertBelow: "在下方插入",
    pasteNoMatch: "无匹配选项",
    pasteInvalid: "不是有效数字",
  },
  en: {
    add: "Add row",
    actions: "Actions",
    edit: "Edit",
    save: "Save",
    cancel: "Cancel",
    done: "Done",
    remove: "Remove",
    rowAction: (action, row) => `${action} row ${row}`,
    rowInvalid: (name) => `${name} (has errors)`,
    editTitle: (row) => `Edit row ${row}`,
    removeTitle: (row) => `Remove row ${row}?`,
    maxReached: (max) => `Up to ${max} rows`,
    finishEditing: "Save or cancel the row being edited first",
    errorTitle: "Some rows need attention",
    rowError: (row, message) => `Row ${row}: ${message}`,
    insertBelow: "Insert below",
    pasteNoMatch: "No matching option",
    pasteInvalid: "Not a valid number",
  },
};
