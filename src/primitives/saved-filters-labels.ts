// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface SavedFilterBarLabels {
  /** 胶囊组(role="group")的读屏名。 */
  title: string;
  /** 溢出按钮文字,参数为隐藏的条数。 */
  more: (count: number) => string;
  /** 溢出按钮的读屏名。 */
  moreLabel: (count: number) => string;
  /** 条上的「保存」动作,也是命名框标题。 */
  save: string;
  /** 条上的「重命名」动作(仅 `placement="row"`),也是命名框标题。 */
  rename: string;
  /** 命名框里的名称字段。 */
  nameField: string;
  /** 命名框确认按钮。 */
  confirm: string;
  cancel: string;
  /** 名称为空。 */
  nameRequired: string;
  /** 名称与已有条目重复。 */
  nameDuplicate: string;
  /** 删除后的撤销提示,参数为名称。 */
  removed: (label: string) => string;
  undo: string;
  /** 列表加载中(骨架的读屏名)。 */
  loading: string;
  /** 列表加载失败。 */
  loadFailed: string;
  retry: string;
  /** 乐观变更被服务端拒绝、已还原时的提示。 */
  saveFailed: string;
  renameFailed: string;
  removeFailed: string;
  /** 撤销删除失败(恢复请求被拒绝)。 */
  restoreFailed: string;
}

/** `SavedFilterBar` 默认文案(zh-CN / en);宿主 `labels` 优先。 */
export const SAVED_FILTER_BAR_LABEL_CATALOG: BilingualLabels<SavedFilterBarLabels> = {
  name: "savedFilterBar",
  "zh-CN": {
    title: "已保存的搜索",
    more: (count) => `+${count}`,
    moreLabel: (count) => `其余 ${count} 个已保存的搜索`,
    save: "保存搜索",
    rename: "重命名",
    nameField: "名称",
    confirm: "保存",
    cancel: "取消",
    nameRequired: "请输入名称",
    nameDuplicate: "名称已存在",
    removed: (label) => `已删除「${label}」`,
    undo: "撤销",
    loading: "正在加载已保存的搜索",
    loadFailed: "已保存的搜索加载失败",
    retry: "重试",
    saveFailed: "保存失败，已还原",
    renameFailed: "重命名失败，已还原",
    removeFailed: "删除失败，已还原",
    restoreFailed: "撤销失败",
  },
  en: {
    title: "Saved searches",
    more: (count) => `+${count}`,
    moreLabel: (count) => `${count} more saved searches`,
    save: "Save search",
    rename: "Rename",
    nameField: "Name",
    confirm: "Save",
    cancel: "Cancel",
    nameRequired: "Enter a name",
    nameDuplicate: "This name already exists",
    removed: (label) => `Deleted "${label}"`,
    undo: "Undo",
    loading: "Loading saved searches",
    loadFailed: "Could not load saved searches",
    retry: "Retry",
    saveFailed: "Could not save. Changes reverted",
    renameFailed: "Could not rename. Changes reverted",
    removeFailed: "Could not delete. Changes reverted",
    restoreFailed: "Could not undo",
  },
};
