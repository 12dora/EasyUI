/**
 * EntityPicker 的双语默认文案(纯数据, 只引类型, 不拉 antd)。
 * 占位符是通用的「搜索」; 业务对象明确时宿主应覆盖(如「搜索客户名称、简称、拼音或编码」)。
 * 可选的 `recent` 两种语言都给齐, 用默认文案即开启「最近使用」分组。
 */
import type { BilingualLabels } from "../label-locale";
import type { EntityPickerLabels } from "./entity-picker";

const zhCN = { placeholder: "搜索", loading: "正在加载", empty: "无匹配项", failed: "加载失败，请重试", unknown: "已删除或无权限", recent: "最近使用", parentPlaceholder: "请先选择…", searchNoun: "搜索{noun}" } satisfies Omit<Required<EntityPickerLabels>, "noun">;
const en = { placeholder: "Search", loading: "Loading", empty: "No matches", failed: "Failed to load. Try again.", unknown: "Deleted or no access", recent: "Recent", parentPlaceholder: "Select a parent first…", searchNoun: "Search {noun}" } satisfies Omit<Required<EntityPickerLabels>, "noun">;

export const ENTITY_PICKER_LABEL_CATALOG: BilingualLabels<EntityPickerLabels> = { name: "entityPicker", "zh-CN": zhCN, en };
