import { isShowing } from "./topmost-modal";

/**
 * 「模态层打开」信号:新出现或由隐藏变显示的 `aria-modal="true"`(含 antd)。订阅时已开的不算。
 * 只在变动涉及模态层(增删含它的节点、改它或其祖先的属性)时才读计算样式。
 */

type Listener = () => void;

const SELECTOR = '[aria-modal="true"]';
const listeners = new Set<Listener>();
let observer: MutationObserver | null = null;
let present: Element[] = [];
let known = new Set<Element>();

export function showingModals(): Element[] {
  return Array.from(document.querySelectorAll(SELECTOR)).filter(isShowing);
}

function addsOrRemovesModal(nodes: NodeList, removed: boolean): boolean {
  return Array.from(nodes).some((node) => {
    if (!(node instanceof Element)) return false;
    if (removed) return present.some((modal) => node === modal || node.contains(modal));
    return node.matches(SELECTOR) || node.querySelector(SELECTOR) !== null;
  });
}

function relevant(record: MutationRecord): boolean {
  if (record.type === "childList") return addsOrRemovesModal(record.addedNodes, false) || addsOrRemovesModal(record.removedNodes, true);
  if (record.attributeName === "aria-modal") return true;
  const target = record.target;
  return present.some((modal) => target === modal || target.contains(modal));
}

function check(records: MutationRecord[]): void {
  if (!records.some(relevant)) return;
  present = Array.from(document.querySelectorAll(SELECTOR));
  const now = new Set(present.filter(isShowing));
  const opened = Array.from(now).some((modal) => !known.has(modal));
  known = now;
  if (opened) for (const listener of Array.from(listeners)) listener();
}

function start(): void {
  present = Array.from(document.querySelectorAll(SELECTOR));
  known = new Set(present.filter(isShowing));
  observer = new MutationObserver(check);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-modal", "hidden", "inert", "style", "class"],
  });
}

export function subscribeModalOpen(listener: Listener): () => void {
  listeners.add(listener);
  if (!observer) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0 || !observer) return;
    observer.disconnect();
    observer = null;
    present = [];
    known = new Set();
  };
}
