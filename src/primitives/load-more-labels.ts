/**
 * LoadMore 的双语默认文案(纯数据, 服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface LoadMoreLabels {
  /** 按钮文字。 */
  loadMore: string;
  /** 加载失败时按钮换成的文字(点它重试)。 */
  failed: string;
  /** 没有下一页时的结尾文字。 */
  end: string;
  /** 已知总数时的计数,如「已显示 20 / 共 56 条」。 */
  count: (shown: number, total: number) => string;
  /** 追加完成后给读屏的播报。 */
  loaded: (count: number) => string;
}

const zhCN = {
  loadMore: "加载更多",
  failed: "加载失败，重试",
  end: "没有更多了",
  count: (shown: number, total: number) => `已显示 ${shown} / 共 ${total} 条`,
  loaded: (count: number) => `已加载 ${count} 条`,
} satisfies LoadMoreLabels;
const en = {
  loadMore: "Load more",
  failed: "Failed to load. Retry",
  end: "No more items",
  count: (shown: number, total: number) => `Showing ${shown} of ${total}`,
  loaded: (count: number) => (count === 1 ? "Loaded 1 item" : `Loaded ${count} items`),
} satisfies LoadMoreLabels;

export const LOAD_MORE_LABEL_CATALOG: BilingualLabels<LoadMoreLabels> = { name: "loadMore", "zh-CN": zhCN, en };
