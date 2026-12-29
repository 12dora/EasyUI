/** 点击事件里判断「会不会在当前窗口导航」所需的字段(React `MouseEvent` 与 DOM `MouseEvent` 都满足)。 */
export type NavClickEvent = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
};

/**
 * 普通左键点击、同窗口打开 —— 只有这种点击才会让路由在当前页导航:
 * 无修饰键(⌘ / Ctrl / Shift / Alt)、非中键、没被别人 `preventDefault()`,
 * 且链接不是 `target="_blank"` 之类(缺省或 `_self` 才算)、也不是 `download` 下载链接。
 *
 * 路由接管点击、记「导航意图」之前都先过它:其余点击浏览器自己处理(新标签页 / 下载),当前页的 `pathname` 不会变,
 * 记了意图选中标记会按在用户没去的入口上,直到超时兜底把当前页整页跳走。
 * `target` / `download` 来自链接自己的属性。
 */
export function isPlainNavClick(event: NavClickEvent, target?: string, download?: boolean | string): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (download !== undefined && download !== false) return false;
  return !target || target === "_self";
}
