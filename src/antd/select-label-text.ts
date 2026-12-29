/**
 * antd `Select` 的 `labelRender` 一律回**纯文本**(EntityPicker 与 `usePendingLabelRender` 共用这一处)。
 *
 * rc-select 把 `labelRender` 的结果同时用于:输入框里的已选值、`title`、以及聚焦且下拉关着时挂在
 * `.ant-select` 旁边的读屏播报区(`aria-live="polite"`)。后两者只认字符串 / 数字,拿到 React 元素就
 * 退回原始 value —— 也就是 id。所以名字没到时也不能画元素占位,只能给一句文字(「加载中」等)。
 */
import type { ReactNode } from "react";

/** 名字(字符串 / 数字才算)→ 文本;不是可显示的文字时用 `fallback`。 */
export function selectLabelText(name: ReactNode | undefined, fallback: string): string {
  if (typeof name === "number") return String(name);
  return typeof name === "string" && name !== "" ? name : fallback;
}
