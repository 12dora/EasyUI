/**
 * 「外观」页主题部分(个人外观 / 全站外观)的双语默认文案(纯数据,服务端也可 import)。
 *
 * 主题与主色的名称与内核白名单一一对应(`THEME_IDS` / `ACCENT_IDS`);
 * 颜色叫什么与宿主是内部系统还是对客系统无关。
 */
import type { BilingualLabels } from "../../label-locale";
import type { AccentId, ThemeId } from "../../appearance/types";

export interface EnterpriseAppearanceThemeLabels {
  /** 个人卡片标题,例如「个人外观」。 */
  personalTitle: string;
  personalDescription: string;
  /** 开关:三项都跟随全站。 */
  followSite: string;
  /** 管理员锁定全站外观时,替代开关说明的一句话。 */
  lockedNote: string;
  /** 全站卡片标题,例如「全站外观」。 */
  siteTitle: string;
  siteDescription: string;
  /** 主题卡片组的标题 / 读屏名。 */
  theme: string;
  /** 主色色块组的标题。 */
  accent: string;
  accentDescription: string;
  /** 第一个色块:用主题自带的主色(`accent: null`)。 */
  presetAccent: string;
  /** 模式分段控件的标题。 */
  colorScheme: string;
  colorSchemeDescription: string;
  schemeLight: string;
  schemeDark: string;
  schemeSystem: string;
  /** 全站卡片里的锁定开关。 */
  lock: string;
  lockHint: string;
  /** 写回在途的状态字。 */
  saving: string;
  themes: Record<ThemeId, string>;
  accents: Record<AccentId, string>;
}

const zhCN: EnterpriseAppearanceThemeLabels = {
  personalTitle: "个人外观",
  personalDescription: "只影响你自己看到的界面。",
  followSite: "跟随全站",
  lockedNote: "管理员已锁定全站外观。",
  siteTitle: "全站外观",
  siteDescription: "所有成员的默认外观。",
  theme: "主题",
  accent: "主色",
  accentDescription: "按钮、选中与链接的颜色。",
  presetAccent: "主题自带",
  colorScheme: "模式",
  colorSchemeDescription: "跟随系统时按电脑或手机的设置自动切换。",
  schemeLight: "浅色",
  schemeDark: "深色",
  schemeSystem: "跟随系统",
  lock: "锁定，成员不能修改",
  lockHint: "锁定后成员的个人外观不再生效。",
  saving: "正在保存",
  themes: { navy: "海军蓝", cloud: "云白", gray: "雅灰", corporate: "商务蓝", indigo: "靛紫", jade: "松石绿", orange: "活力橙" },
  accents: {
    sky: "晴空蓝",
    corporate: "商务蓝",
    indigo: "靛紫",
    grape: "葡萄紫",
    jade: "松石绿",
    forest: "森林绿",
    orange: "活力橙",
    rouge: "胭脂红",
    gray: "雅灰",
  },
};

const en: EnterpriseAppearanceThemeLabels = {
  personalTitle: "My appearance",
  personalDescription: "Only changes what you see.",
  followSite: "Follow site",
  lockedNote: "An administrator has locked the site appearance.",
  siteTitle: "Site appearance",
  siteDescription: "The default appearance for all members.",
  theme: "Theme",
  accent: "Accent",
  accentDescription: "Colour of buttons, selection and links.",
  presetAccent: "Theme default",
  colorScheme: "Mode",
  colorSchemeDescription: "System follows your computer or phone setting.",
  schemeLight: "Light",
  schemeDark: "Dark",
  schemeSystem: "System",
  lock: "Lock for members",
  lockHint: "When locked, members' personal appearance no longer applies.",
  saving: "Saving",
  themes: {
    navy: "Navy",
    cloud: "Cloud white",
    gray: "Elegant gray",
    corporate: "Corporate blue",
    indigo: "Indigo",
    jade: "Jade",
    orange: "Vibrant orange",
  },
  accents: {
    sky: "Sky blue",
    corporate: "Corporate blue",
    indigo: "Indigo",
    grape: "Grape",
    jade: "Jade",
    forest: "Forest green",
    orange: "Vibrant orange",
    rouge: "Rouge",
    gray: "Elegant gray",
  },
};

export const APPEARANCE_THEME_LABEL_CATALOG: BilingualLabels<EnterpriseAppearanceThemeLabels> = {
  name: "enterprise.appearanceTheme",
  "zh-CN": zhCN,
  en,
};
