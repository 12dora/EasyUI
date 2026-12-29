// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface SearchHistoryPopoverLabels {
  /** 缺省触发按钮的文字,也是浮层(`role="dialog"`)的读屏名。 */
  title: string;
  /** 第一页加载中。 */
  loading: string;
  /** 没有记录。 */
  empty: string;
  /** 第一页加载失败(行内,旁边是「重试」)。 */
  loadError: string;
  /** 重试按钮。 */
  retry: string;
  /** 一行的读屏名:摘要 + 时间。 */
  row: (summary: string, time: string) => string;
}

/** `SearchHistoryPopover` 默认文案(zh-CN / en);宿主 `labels` 逐键覆盖。 */
export const SEARCH_HISTORY_LABEL_CATALOG: BilingualLabels<SearchHistoryPopoverLabels> = {
  name: "searchHistory",
  "zh-CN": {
    title: "检索记录",
    loading: "正在加载",
    empty: "暂无检索记录",
    loadError: "检索记录加载失败",
    retry: "重试",
    row: (summary, time) => (time ? `${summary}，${time}` : summary),
  },
  en: {
    title: "Search history",
    loading: "Loading…",
    empty: "No search history",
    loadError: "Could not load search history",
    retry: "Retry",
    row: (summary, time) => (time ? `${summary}, ${time}` : summary),
  },
};
