/**
 * HoverCard 行为测试共用夹具:指针 / 键盘派发、浮层面板查询、span 组件触发点。
 * 只给测试用,不进任何导出入口。
 */
import { act, type ReactNode, type Ref } from "react";

export function panel(testId = "card"): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-test-id='${testId}-content']`);
}

/** React 的 onPointerEnter / Leave 由 pointerover / pointerout 合成。 */
const NATIVE: Record<string, string> = { pointerenter: "pointerover", pointerleave: "pointerout" };

export async function pointer(el: Element, type: string, pointerType = "mouse") {
  await act(async () => {
    el.dispatchEvent(new PointerEvent(NATIVE[type] ?? type, { bubbles: true, pointerType, relatedTarget: type === "pointerleave" ? document.body : null }));
  });
}

export async function pressEscape(target: Element) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
}

/** 派发 keydown,返回是否被 preventDefault(Tab 没被拦 = 浏览器照常去下一个元素)。 */
export async function press(target: Element, key: string, shiftKey = false): Promise<boolean> {
  const event = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
  await act(async () => {
    target.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

/** 渲染成 span 的组件触发点(antd Tag 一类):ref 落到 DOM,其余属性透传。 */
export function Chip({ ref, ...rest }: { ref?: Ref<HTMLSpanElement>; children: ReactNode }) {
  return <span ref={ref} data-test-id="chip" {...rest} />;
}
