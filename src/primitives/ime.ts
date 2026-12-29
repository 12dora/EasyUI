/**
 * 输入法组字中的按键(回车上屏 / Esc 取消组字)。Chrome 带 `isComposing`;Safari / iOS WebView 在 compositionend
 * 之后才发 keydown,此时 `isComposing=false` 但 `keyCode` 为 229。库内回车提交、Esc 层栈、快捷键都用这一个判断。
 * 原生 `KeyboardEvent` 与 React 合成事件(组字状态在 `nativeEvent` 上)都可直接传入。
 */
interface ImeKeyState {
  readonly isComposing?: boolean;
  readonly keyCode?: number;
}

export function isImeKeyEvent(event: ImeKeyState & { readonly nativeEvent?: ImeKeyState }): boolean {
  const native = event.nativeEvent ?? event;
  return native.isComposing === true || native.keyCode === 229 || event.keyCode === 229;
}
