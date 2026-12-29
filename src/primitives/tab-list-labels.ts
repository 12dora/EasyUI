// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface TabListLabels {
  /** 页签条(role="tablist")的缺省读屏名;宿主 `aria-label` 优先(一页多条时应传各自的名称)。 */
  list: string;
  /** `overflow="menu"` 时「更多」触发器的读屏名,参数为收进菜单的页签数。 */
  moreTabs: (count: number) => string;
  /** 「更多」触发器上的可见文字,参数同上。 */
  moreTabsShort: (count: number) => string;
  /** `overflow="menu"` 时菜单代码加载失败后触发器的读屏名 / 提示(点击重试),参数同上。 */
  moreTabsFailed?: (count: number) => string;
}

const zhCN = {
  list: "页签",
  moreTabs: (count: number) => `更多页签（${count}）`,
  moreTabsShort: (count: number) => `+${count}`,
  moreTabsFailed: (count: number) => `更多页签（${count}）加载失败，点击重试`,
} satisfies Required<TabListLabels>;
const en = {
  list: "Tabs",
  moreTabs: (count: number) => `More tabs (${count})`,
  moreTabsShort: (count: number) => `+${count}`,
  moreTabsFailed: (count: number) => `More tabs (${count}) failed to load. Select to retry`,
} satisfies Required<TabListLabels>;

/** `TabList` 默认文案(zh-CN / en):条的缺省读屏名与 `overflow="menu"` 的「更多」。宿主 `labels` 逐键覆盖。 */
export const TAB_LIST_LABEL_CATALOG: BilingualLabels<Required<TabListLabels>> = { name: "tabList", "zh-CN": zhCN, en };
