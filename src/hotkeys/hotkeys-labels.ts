import type { BilingualLabels } from "../label-locale";

/** 快捷键帮助对话框的文案。 */
export interface HotkeyLabels {
  /** 对话框标题。 */
  readonly title: string;
  /** 内置「?」快捷键本身的说明。 */
  readonly openHelp: string;
  /** 没有已注册快捷键时的提示。 */
  readonly empty: string;
  /** 分组标题:页面级快捷键(默认作用域)。 */
  readonly scopePage: string;
  /** 分组标题:全局快捷键。 */
  readonly scopeGlobal: string;
}

export const HOTKEY_LABEL_CATALOG: BilingualLabels<HotkeyLabels> = {
  name: "HotkeyProvider",
  "zh-CN": {
    title: "键盘快捷键",
    openHelp: "显示快捷键",
    empty: "当前页面没有快捷键",
    scopePage: "当前页面",
    scopeGlobal: "全局",
  },
  en: {
    title: "Keyboard shortcuts",
    openHelp: "Show shortcuts",
    empty: "No shortcuts on this page",
    scopePage: "This page",
    scopeGlobal: "Global",
  },
};
