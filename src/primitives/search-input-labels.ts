// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface SearchInputLabels {
  /** 输入框与搜索按钮的读屏名。 */
  search: string;
  /** 清除按钮(×)的读屏名。 */
  clear: string;
}

/** `SearchInput` 默认文案(zh-CN / en);宿主 `labels` 逐键覆盖。 */
export const SEARCH_INPUT_LABEL_CATALOG: BilingualLabels<SearchInputLabels> = {
  name: "searchInput",
  "zh-CN": { search: "搜索", clear: "清除" },
  en: { search: "Search", clear: "Clear" },
};
