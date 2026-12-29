import { isImeKeyEvent } from "./ime";
import { isCoveredByModal } from "./topmost-modal";

/**
 * Esc 层栈的内部状态(不在 package exports 里):`useEscapeCapture` 是唯一入口,本文件只给它和测试用。
 */

export interface EscapeLayer {
  /** 挂载序号(渲染父先子后),同一轮激活的层按它排序。 */
  readonly seq: number;
  readonly handler: { readonly current: () => void };
  readonly root: { readonly current: Element | null };
}

// 栈底 → 栈顶。pending = 本轮刚激活、还没排进栈的层;下一个微任务或下一次 Esc 时按挂载序号整体入栈。
const layers: EscapeLayer[] = [];
let pending: EscapeLayer[] = [];

function flushPending(): void {
  if (pending.length === 0) return;
  layers.push(...pending.sort((a, b) => a.seq - b.seq));
  pending = [];
}

/** 焦点在展开着的 combobox 上:由控件先收起自己的下拉,不算本层的 Esc。 */
function inExpandedCombobox(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[role="combobox"][aria-expanded="true"]') !== null;
}

/** 本层以外、登记过 root 的库模态层:它们之间的上下由栈序决定,不按文档顺序比。 */
function belongsToOtherLayer(layer: EscapeLayer, modal: Element): boolean {
  return layers.some((other) => {
    const root = other.root.current;
    return other !== layer && root !== null && (root.contains(modal) || modal.contains(root));
  });
}

/** 模态层(传了 root)上面盖着别家模态(antd Modal / Drawer):让那一层自己处理 Esc。 */
function coveredByForeignModal(layer: EscapeLayer): boolean {
  const root = layer.root.current;
  return root !== null && isCoveredByModal(root, (modal) => belongsToOtherLayer(layer, modal));
}

function yieldsTo(event: KeyboardEvent, layer: EscapeLayer): boolean {
  return isImeKeyEvent(event) || inExpandedCombobox(event.target) || coveredByForeignModal(layer);
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  flushPending();
  const top = layers[layers.length - 1];
  if (!top || yieldsTo(event, top)) return;
  event.preventDefault();
  event.stopPropagation();
  top.handler.current();
}

function syncListener(): void {
  const count = layers.length + pending.length;
  if (count === 1) document.addEventListener("keydown", onKeyDown, true);
  if (count === 0) document.removeEventListener("keydown", onKeyDown, true);
}

/** 激活一层,返回出栈函数。 */
export function activateEscapeLayer(layer: EscapeLayer): () => void {
  // effect 子先父后,不能按到达顺序入栈:先进 pending,排序后再入栈。
  if (pending.length === 0) queueMicrotask(flushPending);
  pending.push(layer);
  syncListener();
  return () => {
    pending = pending.filter((item) => item !== layer);
    const index = layers.indexOf(layer);
    if (index >= 0) layers.splice(index, 1);
    syncListener();
  };
}

/** 当前栈深(测试用:确认层都已出栈)。 */
export function escapeLayerCount(): number {
  return layers.length + pending.length;
}
