/**
 * ConfirmAction 的双语默认文案(纯数据, 服务端也可 import)。
 * 只给通用动词; 删除、停用等具体动作宿主仍应覆盖 `confirm`(如「删除」)。
 * 可选的 `close` 两种语言都给齐, 保证读屏的关闭按钮有名字。
 */
import type { BilingualLabels } from "../label-locale";
import type { ConfirmActionLabels } from "./confirm-action";

const zhCN = { confirm: "确认", cancel: "取消", close: "关闭", impactLoading: "正在评估影响…", impactFailed: "无法加载影响范围", impactRetry: "重试", impactMore: "另有 {count} 条", preview: "确认内容", linesTotal: "合计" } satisfies Required<ConfirmActionLabels>;
const en = { confirm: "Confirm", cancel: "Cancel", close: "Close", impactLoading: "Checking impact…", impactFailed: "Could not load impact", impactRetry: "Retry", impactMore: "{count} more", preview: "Summary", linesTotal: "Total" } satisfies Required<ConfirmActionLabels>;

export const CONFIRM_ACTION_LABEL_CATALOG: BilingualLabels<ConfirmActionLabels> = { name: "confirmAction", "zh-CN": zhCN, en };
