"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { activateEscapeLayer } from "./escape-stack";

/**
 * 全库唯一的 Escape 机制:文档级「层栈 + 捕获」(栈本身在内部模块 `escape-stack.ts`)。
 *
 * - 每个打开的层(Dialog、SlideOver、手机抽屉、锚定浮层 / 菜单、说明浮层、图表提示框、链接栏、展开的日期面板……)
 *   打开期间入栈;按 Esc 时只交给栈顶那一层,并 `preventDefault` + `stopPropagation`(本次按键被消费)。
 *   第二次 Esc 才轮到下一层:图表放在对话框里,第一次只收提示框,第二次才关对话框。
 * - 整个文档只有一个捕获阶段监听,栈空即移除;组件不再各自挂 keydown。
 * - 同一轮里一起激活的层(effect 子先父后)按挂载先后入栈:先挂载的(父)在下,后挂载的(子 / 新开的)在上。
 * - 不消费的情况:输入法组字中(`isComposing`);焦点在展开着的 combobox 上(antd Select 等先收自己的下拉);
 *   模态层传了 `root`,而最上层显示着的 `aria-modal` 不在本层里、也不包着本层(盖在上面的 antd Modal / Drawer 自己处理 Esc)。
 *   「最上层模态」与焦点陷阱共用 `topmost-modal.ts` 的同一个判断。
 */

export interface EscapeCaptureOptions {
  /**
   * 模态层(对话框、侧滑、抽屉)的根节点:最上层显示着的 `aria-modal` 与本层根互不包含时,本层让出 Esc。
   * 浮层 / 提示框不传 —— 它们的触发器常在别家模态里,照样应先收自己。
   */
  readonly root?: Element | null;
}

let mountSeq = 0;

/**
 * `active` 为 true 期间本层在 Esc 栈里;栈顶时 Esc 调 `onEscape` 并消费该按键。
 * 入栈 / 出栈只随 `active` 变化:`onEscape` 与 `root` 走 ref,调用方每次传新的箭头函数不会让本层「出栈再入栈」爬到别层上面。
 * 层「打开但暂时不能关」(提交中)时照样保持 active、在 `onEscape` 里什么也不做 —— Esc 仍被本层吃掉,不会落到下层。
 */
export function useEscapeCapture(active: boolean, onEscape: () => void, options?: EscapeCaptureOptions): void {
  const [seq] = useState(() => (mountSeq += 1));
  const handler = useRef(onEscape);
  const root = useRef<Element | null>(options?.root ?? null);
  const nextRoot = options?.root ?? null;
  useLayoutEffect(() => {
    handler.current = onEscape;
    root.current = nextRoot;
  });
  useEffect(() => {
    if (!active) return undefined;
    return activateEscapeLayer({ seq, handler, root });
  }, [active, seq]);
}
