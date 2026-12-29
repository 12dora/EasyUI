/**
 * PendingLabel 的双语默认文案(纯数据, 服务端也可 import)。
 * `loading` = 名字还没取回时给读屏的说明(占位本身对读屏隐藏)。
 */
import type { BilingualLabels } from "../label-locale";

export interface PendingLabelLabels {
  /** 名字加载中的读屏文字。 */
  loading: string;
}

const zhCN = { loading: "正在加载" } satisfies PendingLabelLabels;
const en = { loading: "Loading" } satisfies PendingLabelLabels;

export const PENDING_LABEL_LABEL_CATALOG: BilingualLabels<PendingLabelLabels> = { name: "pendingLabel", "zh-CN": zhCN, en };
