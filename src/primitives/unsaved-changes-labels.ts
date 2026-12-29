/**
 * 未保存改动确认框的默认文案(纯数据, 服务端也可 import)。
 * `unsaved-changes.tsx` 按原名再导出, 旧的 import 路径照旧可用。
 */
import type { BilingualLabels } from "../label-locale";

export interface UnsavedChangesLabels {
  /** 对话框标题(只有「留下 / 放弃」两个动作时),例:Discard unsaved changes? */
  title: string;
  /** 有第三动作(页面登记的 `save`)或不给「放弃」(`discard: false`)时的中性标题:问句「放弃…?」与按钮对不上。 */
  titleWithSave: string;
  /** 正文:说清楚「不保存就会丢」。 */
  description: string;
  /** 安全动作(主按钮):留在当前页继续编辑。 */
  stay: string;
  /** 破坏性动作:丢弃草稿并离开。 */
  leave: string;
  /** 第三动作(页面登记的 `save`,未给 `saveLabel` 时)的缺省文案:先保存再离开。 */
  saveAndLeave: string;
}

/**
 * 英文缺省文案。既没给 `locale` 也没有 `UiLocaleProvider` 时仍以它为底(0.7.0 之前的行为)。
 */
export const DEFAULT_UNSAVED_CHANGES_LABELS: UnsavedChangesLabels = {
  title: "Discard unsaved changes?",
  titleWithSave: "You have unsaved changes",
  description: "This form has changes that have not been saved. If you leave now, they will be lost.",
  stay: "Keep editing",
  leave: "Discard changes",
  saveAndLeave: "Save and leave",
};

/** 中文缺省文案。 */
export const DEFAULT_UNSAVED_CHANGES_LABELS_ZH: UnsavedChangesLabels = {
  title: "放弃未保存的修改？",
  titleWithSave: "有未保存的修改",
  description: "当前表单有未保存的修改，放弃后无法恢复。",
  stay: "继续编辑",
  leave: "放弃",
  saveAndLeave: "保存并离开",
};

export const UNSAVED_CHANGES_LABEL_CATALOG: BilingualLabels<UnsavedChangesLabels> = {
  name: "unsavedChanges",
  "zh-CN": DEFAULT_UNSAVED_CHANGES_LABELS_ZH,
  en: DEFAULT_UNSAVED_CHANGES_LABELS,
};
