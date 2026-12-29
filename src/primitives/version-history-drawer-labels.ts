// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface VersionHistoryDrawerLabels {
  /** 版本号的显示(列表每项的标题)。 */
  version: (version: string) => string;
  /** 当前生效版本的状态徽标。 */
  active: string;
  /** 最早一版(没有上一版可比)的说明。 */
  initial: string;
  /** 与上一版相比没有字段变化。 */
  noChanges: string;
  /** 「操作人 · 时间」之间的分隔与读屏顺序。 */
  meta: (who: string, when: string) => string;
  /** 加载失败(旁边是「重试」)。 */
  loadError: string;
  retry: string;
  /** 没有任何版本。 */
  empty: string;
  /** 版本列表(`<ol>`)的读屏名。 */
  list: string;
  /** 布尔值的缺省显示。 */
  yes: string;
  no: string;
  /** 数组值缺省显示时各项之间的分隔。 */
  listSeparator: string;
}

/** `VersionHistoryDrawer` 默认文案(zh-CN / en);宿主 `labels` 逐键覆盖。 */
export const VERSION_HISTORY_LABEL_CATALOG: BilingualLabels<VersionHistoryDrawerLabels> = {
  name: "versionHistory",
  "zh-CN": {
    version: (version) => `版本 ${version}`,
    active: "当前生效",
    initial: "首个版本",
    noChanges: "与上一版相同",
    meta: (who, when) => [who, when].filter(Boolean).join(" · "),
    loadError: "版本历史加载失败",
    retry: "重试",
    empty: "暂无版本记录",
    list: "版本列表",
    yes: "是",
    no: "否",
    listSeparator: "、",
  },
  en: {
    version: (version) => `Version ${version}`,
    active: "Active",
    initial: "First version",
    noChanges: "Same as previous version",
    meta: (who, when) => [who, when].filter(Boolean).join(" · "),
    loadError: "Could not load version history",
    retry: "Retry",
    empty: "No versions yet",
    list: "Versions",
    yes: "Yes",
    no: "No",
    listSeparator: ", ",
  },
};
