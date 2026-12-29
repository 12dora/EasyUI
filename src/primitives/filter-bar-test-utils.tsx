import { expect } from "vitest";

import { click } from "../enterprise/behavior-test-utils";

/** 不依赖 happy-dom 忽略 CSS:焦点元素自己不能带 hidden / empty:hidden,祖先不能带 hidden(否则真实浏览器里 focus() 无效)。 */
export function expectFocusableInBrowser(element: Element | null) {
  expect(element).not.toBeNull();
  expect(element).not.toBe(document.body);
  for (let node = element as HTMLElement | null; node && node !== document.body; node = node.parentElement) {
    const tokens = node.className.split(/\s+/);
    expect(tokens, `hidden class on ${node.tagName}`).not.toContain("hidden");
    if (node === element) expect(tokens).not.toContain("empty:hidden");
  }
}

/** 聚焦并点击某个胶囊的 ×(读屏名「移除 + 条件名」)。 */
export async function clearChip(host: ParentNode, label: string): Promise<void> {
  const button = host.querySelector<HTMLElement>(`[aria-label="移除 ${label}"]`);
  if (!button) throw new Error(`missing chip ${label}`);
  button.focus();
  await click(button);
}
