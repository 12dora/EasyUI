/**
 * `searchColumn({ suggest })` 建议列表的双语默认文案(纯数据,只引类型)。
 * 计数与层级的业务含义由宿主的 `getCount` / `parentOf` 给,这里没有业务词。
 */
import type { BilingualLabels } from "../label-locale";

export interface SearchSuggestLabels {
  /** 输入框的读屏名(没有占位文字时用)。 */
  search: string;
  /** 建议列表的读屏名。 */
  suggestions: string;
  /** 搜索中(防抖中 / 请求中),列表里还没有结果时。 */
  loading: string;
  /** 没有匹配项。 */
  empty: string;
  /** 加载失败(显示在列表里,不弹 toast)。 */
  failed: string;
  /** 已选 id 查无记录(已删除 / 无权限)。 */
  unknown: string;
  /** 多选时上级已勾、下级禁用的提示(悬停 / 读屏)。 */
  implied: string;
}

const zhCN = { search: "搜索", suggestions: "搜索建议", loading: "正在加载", empty: "无匹配项", failed: "加载失败，请重试", unknown: "已删除或无权限", implied: "已含在所选上级中" } satisfies SearchSuggestLabels;
const en = { search: "Search", suggestions: "Suggestions", loading: "Loading", empty: "No matches", failed: "Failed to load. Try again.", unknown: "Deleted or no access", implied: "Included in the selected group" } satisfies SearchSuggestLabels;

export const SEARCH_SUGGEST_LABEL_CATALOG: BilingualLabels<SearchSuggestLabels> = { name: "searchSuggest", "zh-CN": zhCN, en };
