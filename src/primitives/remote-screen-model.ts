/**
 * RemoteScreen 的纯函数:屏幕坐标 → 远端视口坐标、修饰键、键盘转发判定。不含 React,宿主可在别处复用同一口径。
 */

/** 远端视口(CSS 像素),如网关浏览器的 1440×900。 */
export interface RemoteViewport {
  width: number;
  height: number;
}

/** 远端视口内的坐标(CSS 像素,已夹在视口内)。 */
export interface RemotePoint {
  x: number;
  y: number;
}

export interface RemoteModifiers {
  alt: boolean;
  ctrl: boolean;
  meta: boolean;
  shift: boolean;
}

export interface RemoteBoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 指针按下 / 抬起 / 移动。`button` 为 DOM 编号(0 左 / 1 中 / 2 右);移动时是按住的键,没有按住为 null。 */
export interface RemotePointerInput {
  kind: "down" | "up" | "move";
  point: RemotePoint;
  button: number | null;
  /** DOM `buttons` 位掩码(按住的全部键)。 */
  buttons: number;
  pointerType: string;
  modifiers: RemoteModifiers;
}

export interface RemoteWheelInput {
  point: RemotePoint;
  deltaX: number;
  deltaY: number;
  /** DOM `deltaMode`:0 像素 / 1 行 / 2 页。 */
  deltaMode: number;
  modifiers: RemoteModifiers;
}

export interface RemoteKeyInput {
  kind: "down" | "up";
  key: string;
  code: string;
  /** 可打印字符(单字符、没按 Ctrl / ⌘ / Alt)随按下给出,远端据此输入文字。 */
  text?: string;
  repeat: boolean;
  modifiers: RemoteModifiers;
}

interface ModifierSource {
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

/** 合成事件 / 部分环境的事件可能缺修饰键字段:一律落成布尔值。 */
export const remoteModifiersOf = (event: ModifierSource): RemoteModifiers => ({ alt: Boolean(event.altKey), ctrl: Boolean(event.ctrlKey), meta: Boolean(event.metaKey), shift: Boolean(event.shiftKey) });

/** 鼠标移动的缺省最小发送间隔(毫秒,约 30 帧);按下 / 抬起 / 滚轮不节流。 */
export const REMOTE_MOVE_INTERVAL_MS = 33;

/**
 * 屏幕上的指针位置 → 远端视口坐标:按显示框与视口的比例换算并夹在视口内。
 * 显示框尺寸为 0(未布局、被隐藏)或视口无效时返回 null(不发送)。
 */
export function remotePointFrom(rect: RemoteBoxRect, clientX: number, clientY: number, viewport: RemoteViewport): RemotePoint | null {
  if (rect.width <= 0 || rect.height <= 0 || viewport.width <= 0 || viewport.height <= 0) return null;
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  const clamp = (value: number, upper: number) => Math.max(0, Math.min(upper - 1, value));
  // 先乘后除:显示框是视口的整数分之一时坐标是整数(先除会出现 739.9999…)。
  return {
    x: clamp(((clientX - rect.left) * viewport.width) / rect.width, viewport.width),
    y: clamp(((clientY - rect.top) * viewport.height) / rect.height, viewport.height),
  };
}

interface KeySource extends ModifierSource {
  key: string;
  isComposing?: boolean;
}

/**
 * 缺省的键盘转发判定:普通按键转发;带 Ctrl / ⌘ / Alt 的组合键(浏览器与系统快捷键)、Tab(键盘焦点要能离开画面)、
 * 输入法组字中的按键留给页面。
 */
export function isRemoteTypingKey(event: KeySource): boolean {
  // 霰弹豁免：按下与抬起成对转发,这里只看 isComposing;套用 229 判定会只丢掉按下那一半,远端收到多余的抬起
  if (event.isComposing) return false;
  return !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== "Tab";
}

export function remoteKeyInput(kind: "down" | "up", event: KeySource & { code: string; repeat: boolean }): RemoteKeyInput {
  const printable = kind === "down" && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
  return { kind, key: event.key, code: event.code, repeat: event.repeat, modifiers: remoteModifiersOf(event), ...(printable ? { text: event.key } : {}) };
}
