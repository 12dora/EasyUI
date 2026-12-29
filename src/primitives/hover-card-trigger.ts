"use client";

/**
 * 悬停浮层的触发元素接线(内部模块,HoverCard / TruncatedText 共用):给任意子元素合并 ref、事件与读屏属性(保留子元素自己的处理函数),
 * 以及可交互浮层的 Tab 进出。开合本身在 `useHoverFocusOpen`。
 */
import {
  cloneElement,
  useCallback,
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type Ref,
  type RefObject,
} from "react";

import { FOCUSABLE_SELECTOR } from "./focus-trap";
import type { HoverFocusTriggerHandlers } from "./use-hover-focus-open";

type Handler<E> = ((event: E) => void) | undefined;

/**
 * 触发元素上可能已有的属性(子元素自己的处理函数要保留)。处理函数写成方法签名(参数双变):
 * `TruncatedText` 传进来的是 `<span>` 的属性(`PointerEvent<HTMLSpanElement>` 等),也能直接接住。
 */
export type TriggerChildProps = {
  ref?: Ref<HTMLElement>;
  tabIndex?: number;
  "aria-describedby"?: string;
  onPointerEnter?(event: PointerEvent<HTMLElement>): void;
  onPointerLeave?(event: PointerEvent<HTMLElement>): void;
  onPointerDown?(event: PointerEvent<HTMLElement>): void;
  onPointerCancel?(event: PointerEvent<HTMLElement>): void;
  onClick?(event: MouseEvent<HTMLElement>): void;
  onFocus?(event: FocusEvent<HTMLElement>): void;
  onBlur?(event: FocusEvent<HTMLElement>): void;
  onKeyDown?(event: KeyboardEvent<HTMLElement>): void;
};

/** 先跑子元素自己的处理函数,再跑浮层接线。 */
function chain<E>(theirs: Handler<E>, ours: (event: E) => void): (event: E) => void {
  return (event) => {
    theirs?.(event);
    ours(event);
  };
}

function setRef<T>(ref: Ref<T> | undefined, node: T | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) (ref as RefObject<T | null>).current = node;
}

/** 把节点交给子元素自己的 ref;返回卸载时的收尾:回调 ref 返回了清理函数(React 19)就用它,否则按惯例以 null 再调一次。 */
function attachRef<T>(ref: Ref<T> | undefined, node: T): () => void {
  if (typeof ref === "function") {
    const cleanup = ref(node);
    return typeof cleanup === "function" ? cleanup : () => ref(null);
  }
  setRef(ref, node);
  return () => setRef(ref, null);
}

/** 子元素自己的 aria-describedby 保留,浮层说明追加在后面。 */
function joinIds(...ids: ReadonlyArray<unknown>): string | undefined {
  const list = ids.filter((id): id is string => typeof id === "string" && id.length > 0);
  return list.length > 0 ? list.join(" ") : undefined;
}

/** 把开合接线串到元素自己的处理函数之后(HoverCard 的克隆触发点、TruncatedText 的文本节点共用)。 */
export function chainTriggerHandlers(own: TriggerChildProps, handlers: HoverFocusTriggerHandlers) {
  return {
    onPointerEnter: chain(own.onPointerEnter, handlers.onPointerEnter),
    onPointerLeave: chain(own.onPointerLeave, handlers.onPointerLeave),
    onPointerDown: chain(own.onPointerDown, handlers.onPointerDown),
    onPointerCancel: chain(own.onPointerCancel, handlers.onPointerCancel),
    onClick: chain(own.onClick, handlers.onClick),
    onFocus: chain(own.onFocus, handlers.onFocus),
    onBlur: chain(own.onBlur, handlers.onBlur),
  };
}

export interface CloneTriggerArgs {
  readonly child: ReactElement<TriggerChildProps>;
  /** `useTriggerRef` 给的稳定 ref(同时写 anchorRef 与子元素自己的 ref)。 */
  readonly triggerRef: (node: HTMLElement | null) => void;
  readonly handlers: HoverFocusTriggerHandlers;
  /** 读屏属性(aria-describedby 或 aria-expanded / aria-controls / aria-haspopup)。 */
  readonly aria: Record<string, string | boolean | undefined>;
  readonly onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
}

/**
 * 合并 anchorRef 与子元素自己的 ref;子元素 ref 不变时回调不变 ——
 * 每次渲染换新回调,React 会先以 null 再以节点调用它,宿主的回调 ref(如 setState)每次多渲染一轮。
 */
export function useTriggerRef(anchorRef: RefObject<HTMLElement | null>, own: Ref<HTMLElement> | undefined) {
  return useCallback(
    (node: HTMLElement | null) => {
      anchorRef.current = node;
      if (node === null) {
        setRef(own, null);
        return undefined;
      }
      const detach = attachRef(own, node);
      // 返回清理函数:React 19 卸载时只调它、不再以 null 调 ref,子元素 ref 的清理函数不能丢。
      return () => {
        anchorRef.current = null;
        detach();
      };
    },
    [anchorRef, own],
  );
}

/** 克隆触发元素:合并 ref、串接事件、补读屏属性(可聚焦性见 `useFocusableTrigger`)。 */
export function cloneTrigger({ child, triggerRef, handlers, aria, onKeyDown }: CloneTriggerArgs): ReactElement {
  const own = child.props;
  return cloneElement(child as ReactElement<Record<string, unknown>>, {
    ...aria,
    "aria-describedby": joinIds(own["aria-describedby"], aria["aria-describedby"]),
    ref: triggerRef,
    ...chainTriggerHandlers(own, handlers),
    onKeyDown: onKeyDown ? chain(own.onKeyDown, onKeyDown) : own.onKeyDown,
  });
}

/** 浮层里可 Tab 到的元素(浮层 portal 在 body 末尾,不在触发点之后的 Tab 序列里)。 */
export function tabbablesIn(panel: HTMLElement | null): HTMLElement[] {
  if (!panel) return [];
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.tabIndex >= 0 && el.closest("[hidden],[inert]") === null,
  );
}

/** Tab 出浮层的边界:正向在最后一个、反向在第一个(或浮层里没有可聚焦元素)。 */
export function leavesPanel(panel: HTMLElement | null, shiftKey: boolean): boolean {
  const items = tabbablesIn(panel);
  if (items.length === 0) return true;
  const edge = shiftKey ? items[0] : items[items.length - 1];
  return document.activeElement === edge;
}

interface FocusableTriggerArgs {
  readonly anchorRef: RefObject<HTMLElement | null>;
  /** 有浮层内容时才补(内容为空的 HoverCard 只渲染触发元素本身)。 */
  readonly enabled: boolean;
  /** 可交互浮层:非原生控件的触发点同时补 `role="button"`(aria-expanded / aria-haspopup 需要角色)。 */
  readonly interactive: boolean;
}

type OwnedAttr = "tabindex" | "role";

/** 库补上的值;DOM 上不再是这个值(宿主改了 / 删了)即不再归库所有。 */
const LIB_VALUE: Readonly<Record<OwnedAttr, string>> = { tabindex: "0", role: "button" };

/**
 * 库当前持有的触发点属性。宿主后来写同名属性(哪怕写成同一个值)即交还宿主,库再也不删:
 * 观察器记下库以外对这两个属性的每一次写入(React 提交时的写入在 layout effect 里用 `takeRecords` 取到),
 * 外加逐次核对值。
 */
interface Ownership {
  readonly el: HTMLElement;
  readonly attrs: Set<OwnedAttr>;
  observer: MutationObserver | null;
}

function handOver(own: Ownership, records: readonly MutationRecord[]): void {
  for (const record of records) own.attrs.delete(record.attributeName as OwnedAttr);
}

/** 交还宿主动过的属性:观察到的写入 + 值已不是库补的。 */
function releaseForeign(own: Ownership): void {
  if (own.observer) handOver(own, own.observer.takeRecords());
  for (const attr of own.attrs) if (own.el.getAttribute(attr) !== LIB_VALUE[attr]) own.attrs.delete(attr);
}

/** 库自己写:写完丢掉这次写入的观察记录(之后的记录都算宿主的)。 */
function write(own: Ownership, attr: OwnedAttr, on: boolean): void {
  if (on === own.attrs.has(attr)) return;
  if (on) {
    own.el.setAttribute(attr, LIB_VALUE[attr]);
    own.attrs.add(attr);
  } else {
    own.el.removeAttribute(attr);
    own.attrs.delete(attr);
  }
  own.observer?.takeRecords();
}

/** 只要库还持有属性就盯着节点;不再持有即断开。 */
function syncObserver(own: Ownership): void {
  if (own.attrs.size > 0 && !own.observer && typeof MutationObserver !== "undefined") {
    // 提交之间被宿主交还完最后一项时立即断开(不等下一次提交)
    own.observer = new MutationObserver((records) => {
      handOver(own, records);
      syncObserver(own);
    });
    own.observer.observe(own.el, { attributes: true, attributeFilter: ["tabindex", "role"] });
  } else if (own.attrs.size === 0 && own.observer) {
    own.observer.disconnect();
    own.observer = null;
  }
}

/** 按当前 DOM 与开关重新判定两项(每次提交都判,不被上一次的结论短路)。tabindex 先定,角色按定后的可聚焦性判。 */
function reconcile(own: Ownership, enabled: boolean, interactive: boolean): void {
  const { el, attrs } = own;
  write(own, "tabindex", enabled && (attrs.has("tabindex") || lacksFocus(el)));
  write(own, "role", enabled && interactive && roleEligible(el) && (attrs.has("role") || !el.hasAttribute("role")));
  syncObserver(own);
}

/** 撤掉库仍持有的属性(先交还宿主动过的)。 */
function release(own: Ownership): void {
  releaseForeign(own);
  write(own, "tabindex", false);
  write(own, "role", false);
  syncObserver(own);
}

/** 卸载时触发点仍持有焦点:库补的 tabindex 留到失焦再撤。 */
const deferredRelease = new WeakMap<HTMLElement, { own: Ownership; onBlur: () => void }>();

/**
 * 卸载收尾(内容变空时浮层部分卸载,触发点仍在):触发点正聚焦时撤掉 tabindex 会让焦点掉到 body,
 * 所以 tabindex 留到失焦;内容很快又出现时由 `adoptDeferred` 接回。
 */
function releaseOnUnmount(own: Ownership): void {
  releaseForeign(own);
  if (!own.attrs.has("tabindex") || document.activeElement !== own.el) {
    release(own);
    return;
  }
  write(own, "role", false);
  const onBlur = () => {
    deferredRelease.delete(own.el);
    release(own);
  };
  own.el.addEventListener("blur", onBlur, { once: true });
  deferredRelease.set(own.el, { own, onBlur });
  syncObserver(own);
}

function adoptDeferred(el: HTMLElement | null): Ownership | null {
  const held = el ? deferredRelease.get(el) : undefined;
  if (!el || !held) return null;
  el.removeEventListener("blur", held.onBlur);
  deferredRelease.delete(el);
  return held.own;
}

/**
 * 触发元素本身不可聚焦(span / div 文本、antd Tag 这类组件渲染的 span、没有 href 的 a)时补 `tabindex="0"`,
 * 键盘才能打开浮层;提交后按实际 DOM 判断,组件触发点也一样。宿主自己写了 tabIndex(含 -1)或元素被禁用时不动 tabindex。
 * 可交互浮层的非原生触发点(含宿主自己写了 `tabIndex={0}` 的 span)没有角色时补 `role="button"`;宿主写了 role 不动。
 * 每次提交重新判定,且只撤库仍持有的属性:宿主后来接管(写同名属性,含同值)即交还,宿主删掉自己的属性后库按需再补。
 */
export function useFocusableTrigger({ anchorRef, enabled, interactive }: FocusableTriggerArgs): void {
  // 按需增删(不在每次提交先删再加:聚焦中的元素失去 tabindex 会被浏览器移走焦点)。
  const owned = useRef<Ownership | null>(null);
  useLayoutEffect(() => {
    const el = anchorRef.current;
    let own = owned.current ?? adoptDeferred(el);
    if (own) releaseForeign(own);
    if (own && own.el !== el) {
      release(own);
      own = null;
    }
    if (el) {
      own ??= { el, attrs: new Set(), observer: null };
      reconcile(own, enabled, interactive);
    }
    owned.current = own && own.attrs.size > 0 ? own : null;
  });
  useLayoutEffect(
    () => () => {
      if (owned.current) releaseOnUnmount(owned.current);
      owned.current = null;
    },
    [],
  );
}

/** 元素自己不可聚焦、宿主也没写 tabIndex、没被禁用。 */
function lacksFocus(el: HTMLElement): boolean {
  return !el.hasAttribute("tabindex") && !el.matches(`${FOCUSABLE_SELECTOR}, :disabled`);
}

/** 可 Tab 到的非原生元素(宿主 tabIndex=-1 / 禁用的不补:不可聚焦的按钮角色只会误导读屏)。 */
function roleEligible(el: HTMLElement): boolean {
  return !isNativeControl(el) && el.tabIndex >= 0 && !el.matches(":disabled");
}

/** 原生控件(Enter / 空格有自己的动作);其余是补了 role="button" 的触发点。 */
export function isNativeControl(el: Element): boolean {
  return el.matches("a[href], button, input, select, textarea, summary");
}

/**
 * 文档顺序里触发点之后的第一个可 Tab 元素(跳过浮层与触发点内部);Tab 出浮层最后一项时焦点去这里。
 * CSS 隐藏的元素(display:none / visibility:hidden)聚焦会静默失败:调用方以焦点是否真的移过去为准(见 `focusMoved`)。
 */
export function nextTabbableAfter(trigger: HTMLElement, panel: HTMLElement | null): HTMLElement | null {
  const all = tabbablesIn(document.body);
  return (
    all.find(
      (el) =>
        !panel?.contains(el) &&
        !trigger.contains(el) &&
        (trigger.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    ) ?? null
  );
}

/** 试着聚焦;焦点真的到了它身上才算(CSS 隐藏的元素 `focus()` 静默失败)。 */
export function focusMoved(el: HTMLElement | null): boolean {
  if (!el) return false;
  el.focus();
  return document.activeElement === el;
}
