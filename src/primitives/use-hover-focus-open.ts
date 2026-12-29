"use client";

/**
 * 库内唯一的「悬停 / 聚焦即开」接线(内部模块,不进公开导出):`HelpPopover`(Field help / InfoTooltip)、
 * `HoverCard`、`TruncatedText` 的全文浮层共用。鼠标悬停开(可带打开延迟)、离开后留 `POPOVER_HOVER_CLOSE_DELAY_MS` 再关;键盘 focus 开、失焦关;
 * 触屏 / 触控笔没有 hover,点按切换。浮层本身算「里面」:指针移进浮层、焦点移进浮层都不关。
 * Esc / 点外面由 `AnchoredPopover` 的 onDismiss(全库层栈)接住,调用方把它接到 `hide`。
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

import { POPOVER_HOVER_CLOSE_DELAY_MS } from "./popover-timing";

/** 触屏 / 触控笔:没有 hover,点按切换开合;鼠标走 hover,键盘走 focus。 */
export function isTouchLike(pointerType: string): boolean {
  return pointerType === "touch" || pointerType === "pen";
}

export interface HoverFocusOpenOptions {
  /** 鼠标悬停多久才打开(ms);键盘聚焦与触屏点按立即打开。缺省 0(说明本来就是用户主动指向时要看的)。 */
  readonly openDelay?: number;
  /**
   * 鼠标点击(及键盘 Enter / 空格触发的 click)是否打开:触发点本身就是「看说明」的按钮(? / ⓘ)时为 true;
   * 挂在自带动作的按钮 / 链接上时为 false,点击只做元素自己的事。
   */
  readonly clickOpens?: boolean;
  /** 视为「里面」的节点(触发点 + 浮层):焦点在它们之间移动不算失焦。 */
  readonly insideRefs?: ReadonlyArray<RefObject<HTMLElement | null>>;
  /**
   * 触屏点按是否切换开合,缺省 `true`。浮层只是在重复触发元素的读屏名(图标按钮的名称提示)时传 `false`:
   * 点按只做按钮自己的事(复制、生成),不留一个挡视线的提示。
   */
  readonly tapToggles?: boolean;
}

/**
 * 处理函数只读事件的 `pointerType` / `relatedTarget`:React 合成事件与原生事件都能直接传入
 * (`TruncatedText focusable={false}` 在可交互祖先上用原生监听接同一套接线)。
 */
type PointerLike = { readonly pointerType: string };
type FocusLike = { readonly relatedTarget: EventTarget | null };
type FocusInLike = { readonly target: EventTarget | null };
type HoverHandler = (event: PointerLike) => void;
type BlurHandler = (event: FocusLike) => void;

export interface HoverFocusTriggerHandlers {
  readonly onPointerEnter: HoverHandler;
  readonly onPointerLeave: HoverHandler;
  readonly onPointerDown: HoverHandler;
  readonly onPointerCancel: () => void;
  readonly onClick: () => void;
  readonly onFocus: (event: FocusInLike) => void;
  readonly onBlur: BlurHandler;
}

export interface HoverFocusPanelHandlers {
  readonly onPointerEnter: HoverHandler;
  readonly onPointerLeave: HoverHandler;
  readonly onBlur: BlurHandler;
}

export interface HoverFocusOpen {
  readonly open: boolean;
  /** 立即关闭(接 AnchoredPopover 的 onDismiss)。 */
  readonly hide: () => void;
  /** 立即打开(键盘显式进入可交互浮层:方向键 ↓ / Enter)。 */
  readonly show: () => void;
  /** 挂到触发元素上。 */
  readonly trigger: HoverFocusTriggerHandlers;
  /** 挂到浮层上:指针 / 焦点在浮层里时保持打开。 */
  readonly panel: HoverFocusPanelHandlers;
  /** 把焦点交还触发点而不重新打开(焦点在浮层里时按 Esc / Tab 出浮层)。 */
  readonly refocusTrigger: (node: HTMLElement | null) => void;
}

/** 开合状态 + 唯一的计时器:打开延迟与关闭延迟共用,新的动作总是取消上一个。 */
function useDelayedOpen() {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | null>(null);
  const cancel = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const set = useCallback(
    (next: boolean, delay = 0) => {
      cancel();
      if (delay <= 0) {
        setOpen(next);
        return;
      }
      timer.current = window.setTimeout(() => {
        timer.current = null;
        setOpen(next);
      }, delay);
    },
    [cancel],
  );
  useEffect(() => cancel, [cancel]);
  return { open, set };
}

function isInside(refs: ReadonlyArray<RefObject<HTMLElement | null>> | undefined, node: EventTarget | null): boolean {
  if (!(node instanceof Node) || !refs) return false;
  return refs.some((ref) => ref.current?.contains(node) === true);
}

/**
 * 聚焦是否「看得见」:只有键盘(或程序在键盘操作后)聚焦才自动开。鼠标点进来、对话框关闭后把焦点还给触发点
 * (鼠标关的)都不弹提示。不支持 `:focus-visible` 的老内核按可见处理。
 */
function focusVisible(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true;
  try {
    return target.matches(":focus-visible");
  } catch {
    return true;
  }
}

function mouseOnly(handler: () => void): HoverHandler {
  return (event) => {
    if (event.pointerType === "mouse") handler();
  };
}

/** 悬停 / 聚焦 / 触屏点按的开合接线;见文件头。 */
export function useHoverFocusOpen(options: HoverFocusOpenOptions = {}): HoverFocusOpen {
  const { openDelay = 0, clickOpens = false, insideRefs, tapToggles = true } = options;
  const { open, set } = useDelayedOpen();
  const hide = useCallback(() => set(false), [set]);
  const show = useCallback(() => set(true), [set]);
  // 本次点按是否来自触屏:触屏点按会先 focus 再 click,focus 不能先把浮层打开,否则 click 又把它关上。
  const touchPress = useRef(false);
  // 焦点由程序交还触发点(Esc / Tab 出浮层)时,这一次 focus 不重新打开。
  const skipFocusOpen = useRef(false);
  const closeSoon = () => set(false, POPOVER_HOVER_CLOSE_DELAY_MS);
  const blurOut: BlurHandler = (event) => {
    if (!isInside(insideRefs, event.relatedTarget)) hide();
  };
  const trigger: HoverFocusTriggerHandlers = {
    onPointerEnter: mouseOnly(() => set(true, openDelay)),
    onPointerLeave: mouseOnly(closeSoon),
    onPointerDown: (event) => {
      touchPress.current = isTouchLike(event.pointerType);
    },
    // 触屏按下后被取消(滚动 / 系统手势)不会有 click:清掉标记,否则之后的键盘 focus 打不开浮层。
    onPointerCancel: () => {
      touchPress.current = false;
    },
    onClick: () => {
      const toggle = touchPress.current;
      touchPress.current = false;
      if (toggle && tapToggles) set(!open);
      else if (clickOpens) set(true);
    },
    onFocus: (event) => {
      const skip = touchPress.current || skipFocusOpen.current;
      skipFocusOpen.current = false;
      if (!skip && focusVisible(event.target)) set(true);
    },
    onBlur: (event) => {
      touchPress.current = false;
      blurOut(event);
    },
  };
  const panel: HoverFocusPanelHandlers = { onPointerEnter: mouseOnly(() => set(true)), onPointerLeave: mouseOnly(closeSoon), onBlur: blurOut };
  const refocusTrigger = useCallback((node: HTMLElement | null) => {
    if (!node || document.activeElement === node) return;
    // focus 事件在 focus() 里同步派发;没聚焦成功也要清掉标记,免得吞掉下一次真正的聚焦。
    skipFocusOpen.current = true;
    node.focus({ preventScroll: true });
    skipFocusOpen.current = false;
  }, []);
  return { open, hide, show, trigger, panel, refocusTrigger };
}
