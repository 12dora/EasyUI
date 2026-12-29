/**
 * 快捷键的纯函数部分:Esc 禁绑校验、`mod` 平台映射与显示格式化、页面作用域挂起判断。
 */

import { isImeKeyEvent } from "../primitives/ime";
import { isShowing } from "../primitives/topmost-modal";

declare const process: { readonly env: { readonly NODE_ENV?: string } };

/** 页面作用域(缺省):有模态层(对话框 / 侧滑 / 抽屉)显示时挂起;自定义作用域同此规则。 */
export const PAGE_SCOPE = "page";
/** 全局作用域:浮层打开时照常生效。 */
export const GLOBAL_SCOPE = "global";

const ESCAPE_NAMES = new Set(["esc", "escape"]);

function combosOf(keys: string): string[] {
  return keys
    .split(",")
    .map((combo) => combo.trim())
    .filter(Boolean);
}

function partsOf(combo: string): string[] {
  return combo.split("+").map((part) => part.trim().toLowerCase());
}

/** 一组「?」快捷键要求的修饰键(Shift 不算:产生 ? 本身就要按 Shift)。 */
export interface QuestionCombo {
  readonly ctrl: boolean;
  readonly meta: boolean;
  readonly alt: boolean;
}

/** 把快捷键串拆成普通组合与「?」组合:「?」按字符匹配,但各自的 Ctrl / ⌘ / Alt 要求保留。 */
export function splitQuestionCombos(keys: string, platform?: string): { readonly rest: string; readonly question: readonly QuestionCombo[] } {
  const apple = isApplePlatform(platform);
  const rest: string[] = [];
  const question: QuestionCombo[] = [];
  for (const combo of combosOf(keys)) {
    const parts = partsOf(combo);
    if (parts[parts.length - 1] !== "?") {
      rest.push(combo);
      continue;
    }
    const has = (name: string) => parts.includes(name);
    question.push({ ctrl: has("ctrl") || (has("mod") && !apple), meta: has("meta") || (has("mod") && apple), alt: has("alt") });
  }
  return { rest: rest.join(", "), question };
}

/** 本次按键的 Ctrl / ⌘ / Alt 是否恰好符合某一组「?」组合。 */
export function matchesQuestionCombo(event: KeyboardEvent, question: readonly QuestionCombo[]): boolean {
  return question.some((combo) => combo.ctrl === event.ctrlKey && combo.meta === event.metaKey && combo.alt === event.altKey);
}

/** 是否绑了 Esc(Esc 归 `useEscapeCapture` 层栈所有)。 */
export function bindsEscape(keys: string): boolean {
  return combosOf(keys).some((combo) => partsOf(combo).some((part) => ESCAPE_NAMES.has(part)));
}

/** 开发环境下绑 Esc 直接抛错;生产环境返回 false 让调用方静默跳过。 */
export function assertHotkeyAllowed(keys: string): boolean {
  if (!bindsEscape(keys)) return true;
  if (process.env.NODE_ENV !== "production") {
    throw new Error(`useHotkey: 不能绑定 Esc("${keys}"),Esc 由 useEscapeCapture 层栈处理`);
  }
  return false;
}

/** 是否 Apple 平台(`mod` = ⌘)。缺省读 `navigator`。 */
function isApplePlatform(platform?: string): boolean {
  const value = platform ?? (typeof navigator === "undefined" ? "" : navigator.platform || navigator.userAgent);
  return /mac|iphone|ipad|ipod/i.test(value);
}

const MAC_SYMBOLS: Readonly<Record<string, string>> = { mod: "⌘", meta: "⌘", ctrl: "⌃", alt: "⌥", shift: "⇧" };
const PC_NAMES: Readonly<Record<string, string>> = { mod: "Ctrl", meta: "Win", ctrl: "Ctrl", alt: "Alt", shift: "Shift" };
const KEY_NAMES: Readonly<Record<string, string>> = {
  enter: "Enter",
  space: "Space",
  slash: "/",
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
  backspace: "Backspace",
  delete: "Delete",
  tab: "Tab",
};

/** 「?」的各种写法统一显示成 `?`(不同键盘布局下 `?` 不一定是 Shift+/)。 */
const QUESTION_COMBOS = new Set(["?", "shift+slash", "shift+/"]);

function displayPart(part: string, apple: boolean): string {
  const modifier = (apple ? MAC_SYMBOLS : PC_NAMES)[part];
  if (modifier) return modifier;
  return KEY_NAMES[part] ?? (part.length === 1 ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1));
}

/**
 * 把 `"mod+s, ctrl+k"` 格式化成逐组按键:Mac 上 `[["⌘","S"],["⌃","K"]]`,其它平台 `[["Ctrl","S"],["Ctrl","K"]]`。
 */
export function formatHotkey(keys: string, platform?: string): string[][] {
  const apple = isApplePlatform(platform);
  return combosOf(keys).map((combo) => (QUESTION_COMBOS.has(combo.toLowerCase().replace(/\s/g, "")) ? ["?"] : partsOf(combo).map((part) => displayPart(part, apple))));
}

/**
 * 当前是否有模态层显示着:库的 Dialog / SlideOver / 抽屉与 antd Modal / Drawer 都带 `aria-modal="true"`。
 * 只认模态 —— 提示框、悬浮卡等非模态浮层不挂起快捷键;antd 关闭后仍留在 DOM 里的面板用 `isShowing` 排除。
 */
export function overlayOpen(): boolean {
  if (typeof document === "undefined") return false;
  return Array.from(document.querySelectorAll('[aria-modal="true"]')).some(isShowing);
}

/** 本次按键是否应忽略:输入法组字中,或非 global 作用域且有模态层显示着。 */
export function shouldIgnoreHotkeyEvent(event: KeyboardEvent, scope: string): boolean {
  if (isImeKeyEvent(event)) return true;
  return scope !== GLOBAL_SCOPE && overlayOpen();
}
