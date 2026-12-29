/**
 * 拖拽排序的纯逻辑:落点计算、DOM 取行、位移量、拖拽状态仓库(`SortableList` 与表格 `sortable` 共用)。
 *
 * 不碰 React —— 组件只在这里读写状态,行组件 / 拖柄 / 读屏播报各自按需订阅,
 * 拖动中指针每跨一行只重渲染受影响的几行,整个列表 / 表体不重渲染。
 */

/** 落点在目标行之前还是之后(上移 = before,下移 = after)。 */
export type SortPosition = "before" | "after";

/**
 * 按 `onReorder(fromKey, toKey)` 移动一项后的新顺序:`fromKey` 挪到 `toKey` 原来的位置上。
 * 任一 key 不在 `keys` 里时原样返回(复制)。
 */
export function reorderKeys<K>(keys: readonly K[], fromKey: K, toKey: K): K[] {
  const next = [...keys];
  const from = next.indexOf(fromKey);
  const to = next.indexOf(toKey);
  if (from < 0 || to < 0 || from === to) return next;
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved as K);
  return next;
}

/** 正在退场的行(表格 `rowMotion` 等退场动画给的 `inert` / `aria-hidden`):马上就要消失,不算落点。 */
function isExiting(row: HTMLElement): boolean {
  return row.hasAttribute("inert") || row.getAttribute("aria-hidden") === "true";
}

/** `element` 所在的行(带 `data-row-key` 的祖先,含自身)的父节点 = 这一组行的容器。 */
export function sortContainerOf(element: Element): HTMLElement | null {
  return element.closest<HTMLElement>("[data-row-key]")?.parentElement ?? null;
}

/** 同组的行元素:与 `element` 所在行同一父节点下、带 `data-row-key` 的直接子元素(表格 `<tr>` / 列表 `<li>`),退场行除外。 */
export function siblingRowsOf(element: Element): HTMLElement[] {
  const container = sortContainerOf(element);
  if (!container) return [];
  return Array.from(container.children).filter(
    (child): child is HTMLElement => child instanceof HTMLElement && child.hasAttribute("data-row-key") && !isExiting(child),
  );
}

/** 可以和 `from` 换位的行(含它自己),按屏幕顺序;`constrain` 返回 false 的行跳过。 */
export function sortSlots(rows: readonly HTMLElement[], from: string, constrain?: (fromKey: string, toKey: string) => boolean): string[] {
  const keys = rows.map((row) => row.getAttribute("data-row-key") ?? "");
  return keys.filter((key) => key !== "" && (key === from || !constrain || constrain(from, key)));
}

/** 纵向区间(px)。 */
export interface SortRect {
  top: number;
  bottom: number;
}

/**
 * 拿起那一刻各落点行的纵向区间,相对容器顶边(按 `slots` 顺序)。
 * 拖动中行会被位移(transform),所以只量这一次;滚动时容器整体移动,指针换算时再加上容器当时的顶边。
 */
export function measureSlots(element: Element, slots: readonly string[]): SortRect[] {
  const container = sortContainerOf(element);
  const origin = container?.getBoundingClientRect().top ?? 0;
  const byKey = new Map(siblingRowsOf(element).map((row) => [row.getAttribute("data-row-key") ?? "", row]));
  return slots.map((key) => {
    const rect = byKey.get(key)?.getBoundingClientRect();
    return { top: (rect?.top ?? origin) - origin, bottom: (rect?.bottom ?? origin) - origin };
  });
}

/** 一次进行中的拖拽。 */
export interface SortDrag {
  from: string;
  /** 可落点的行 key(含 `from`),按屏幕顺序。 */
  slots: readonly string[];
  /** 拿起时各落点行的纵向区间(相对容器顶边,见 `measureSlots`)。 */
  rects: readonly SortRect[];
  /** `from` 在 `slots` 里的原位。 */
  origin: number;
  /** 当前落点在 `slots` 里的下标。 */
  index: number;
  mode: "pointer" | "keyboard";
}

export function startDrag(slots: readonly string[], rects: readonly SortRect[], from: string, mode: SortDrag["mode"]): SortDrag {
  const origin = Math.max(0, slots.indexOf(from));
  return { from, slots, rects, origin, index: origin, mode };
}

/** 落点 → `onReorder` 的参数;没动(回到原位)时为 `null`。 */
export function dropTarget(drag: SortDrag): { toKey: string; position: SortPosition } | null {
  if (drag.index === drag.origin) return null;
  const toKey = drag.slots[drag.index];
  if (toKey === undefined) return null;
  return { toKey, position: drag.index > drag.origin ? "after" : "before" };
}

export function clampIndex(drag: SortDrag, index: number): number {
  return Math.min(drag.slots.length - 1, Math.max(0, index));
}

/** 指针纵坐标落在哪一行上(`offset` = 容器当前顶边);在所有行之上 / 之下取首 / 尾,行缝里保持 `current`。 */
export function pointerIndex(rects: readonly SortRect[], y: number, current: number, offset = 0): number {
  if (rects.length === 0) return current;
  const local = y - offset;
  const hit = rects.findIndex((rect) => local >= rect.top && local <= rect.bottom);
  if (hit >= 0) return hit;
  const first = rects[0];
  const last = rects[rects.length - 1];
  if (first && local < first.top) return 0;
  if (last && local > last.bottom) return rects.length - 1;
  return current;
}

/** 行在拖拽中的外观状态:被拖的行 / 落点在它之前 / 之后。 */
export type SortRowState = "dragging" | "before" | "after" | null;

export function rowStateOf(drag: SortDrag | null, key: string | undefined): SortRowState {
  if (!drag || key === undefined) return null;
  if (key === drag.from) return "dragging";
  if (drag.index === drag.origin || drag.slots[drag.index] !== key) return null;
  return drag.index > drag.origin ? "after" : "before";
}

/** 被拖的行:挪到落点行的位置(下移对齐底边,上移对齐顶边)。 */
function draggedOffset(drag: SortDrag): number {
  const from = drag.rects[drag.origin];
  const to = drag.rects[drag.index];
  if (!from || !to) return 0;
  return drag.index > drag.origin ? to.bottom - from.bottom : to.top - from.top;
}

/** 原位与落点之间的行:让出被拖行的位置(被拖行高度 + 行距)。 */
function yieldOffset(drag: SortDrag, at: number): number {
  const { origin, index, rects } = drag;
  const from = rects[origin];
  if (!from) return 0;
  if (index > origin) return at > origin && at <= index ? from.top - (rects[origin + 1]?.top ?? from.bottom) : 0;
  return yieldUpOffset(drag, at, from);
}

/** 落点在原位上方:原位与落点之间的行下移让位。 */
function yieldUpOffset(drag: SortDrag, at: number, from: SortRect): number {
  const { origin, index, rects } = drag;
  if (index < origin && at >= index && at < origin) return from.bottom - (rects[origin - 1]?.bottom ?? from.top);
  return 0;
}

/** 拖拽中这一行的纵向位移(px):被拖的行挪到落点,中间的行让位;没在拖 / 不是落点行为 0。 */
export function displacementOf(drag: SortDrag | null, key: string | undefined): number {
  if (!drag || key === undefined || drag.index === drag.origin) return 0;
  const at = drag.slots.indexOf(key);
  if (at < 0) return 0;
  return at === drag.origin ? draggedOffset(drag) : yieldOffset(drag, at);
}

/** 拖拽状态仓库(`useSyncExternalStore` 订阅)。 */
export interface SortStore {
  drag(): SortDrag | null;
  message(): string;
  setDrag(next: SortDrag | null): void;
  announce(text: string): void;
  /** 放下 / 上移下移后要把焦点还回去的元素(行被重新插入时浏览器会把焦点丢到 body);不触发订阅。 */
  pendingFocus(): HTMLElement | null;
  setPendingFocus(element: HTMLElement | null): void;
  subscribe(listener: () => void): () => void;
}

export function createSortStore(): SortStore {
  let drag: SortDrag | null = null;
  let message = "";
  let focus: HTMLElement | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  return {
    drag: () => drag,
    message: () => message,
    setDrag(next) {
      drag = next;
      emit();
    },
    announce(text) {
      // 同一句话连播两次(连按两下方向键停在边上)读屏不会重读:末尾交替补一个不可见空格。
      message = text === message.trimEnd() && !message.endsWith(" ") ? `${text} ` : text;
      emit();
    },
    pendingFocus: () => focus,
    setPendingFocus(element) {
      focus = element;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** 当前焦点元素(不含 body);服务端 / 无 document 时为 null。 */
export function focusedElement(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/** 焦点该落在哪:元素本身;它已被禁用(下移到了末位)时换成同组里另一个可用按钮。 */
function focusTargetOf(element: HTMLElement): HTMLElement | null {
  if (!(element as HTMLButtonElement).disabled) return element;
  return element.closest("[data-part='sort-move']")?.querySelector<HTMLElement>("button:not(:disabled)") ?? null;
}

/**
 * 每次提交后调用:焦点还在原处 = 行还没换(继续等);焦点掉到 body = 行被重新插入,还回去;
 * 用户已经把焦点挪到别处 / 元素已卸载 = 放弃。
 */
export function restorePendingFocus(store: SortStore): void {
  const element = store.pendingFocus();
  if (!element) return;
  const active = focusedElement();
  if (active === element) return;
  store.setPendingFocus(null);
  if (active || !element.isConnected) return;
  focusTargetOf(element)?.focus();
}
