/**
 * ActionMenu / MenuButton / SplitButton 的双语默认文案(纯数据, 服务端也可 import)。
 * `more` = 只有图标的「更多」触发器、SplitButton 下拉半边的读屏名称; 宿主按场景用 `labels` 覆盖(如「批量操作」)。
 */
import type { BilingualLabels } from "../label-locale";

export interface ActionMenuLabels {
  /** 菜单触发器的无障碍名称。 */
  more: string;
}

const zhCN = { more: "更多操作" } satisfies ActionMenuLabels;
const en = { more: "More actions" } satisfies ActionMenuLabels;

export const ACTION_MENU_LABEL_CATALOG: BilingualLabels<ActionMenuLabels> = { name: "actionMenu", "zh-CN": zhCN, en };
