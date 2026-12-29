"use client";

/**
 * 拖柄(指针拖动 + 键盘拿起 / 移动 / 放下)与读屏播报区。都从 `SortContext` 取控制器,
 * 被记忆化的单元格(rc-table)里也照样更新。宿主自己的拖柄元素用 `useSortableRow().handleProps`。
 */

import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";

import { Icon } from "../icons/icon";
import { isActivationKey } from "../primitives/activation-key";
import { useEscapeCapture } from "../primitives/escape-capture";
import { useSortController, useSortKeyboardLifted, useSortLifted, useSortMessage, type SortController } from "./sortable-controller";
import { pointerIndex, sortContainerOf } from "./sortable-model";

/** 指针按下后移动多少像素才算开始拖:单击、轻微抖动都不算。 */
export const SORT_ACTIVATION_DISTANCE = 4;

/** 拖柄除尺寸外的样式;粗指针(触屏)下 `easy-hit` 把命中区补到 44px,视觉尺寸不变。 */
const SORT_HANDLE_BASE =
  "easy-hit inline-flex w-5 shrink-0 cursor-grab touch-none select-none items-center justify-center " +
  "rounded-[var(--radius-control)] text-ink-faint outline-none hover:text-ink aria-pressed:text-bond " +
  "active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-[rgb(var(--amber))] " +
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:text-ink-faint";

/** 拖柄的样式(`SortHandle` 用;宿主自绘拖柄可沿用):20×24px 的框。 */
export const SORT_HANDLE_CLASS = `h-6 ${SORT_HANDLE_BASE}`;

/** 紧凑行(`SortableList variant="compact"`)的拖柄:20×20px 的框,行高 28px 放得下。 */
export const SORT_HANDLE_COMPACT_CLASS = `h-5 ${SORT_HANDLE_BASE}`;

/** 子部件的 `data-test-id`:`${testId}-<part>`;没给 `testId` 不落。 */
export function sortPartId(controller: SortController, part: string): string | undefined {
  return controller.testId ? `${controller.testId}-${part}` : undefined;
}

interface PendingPointer {
  id: number;
  startY: number;
  active: boolean;
}

/** 指针捕获:旧浏览器 / 测试环境没有这组 API,或指针已失效时会抛错 —— 拖拽照常(只是指针离开拖柄后收不到事件)。 */
function capture(element: Element, pointerId: number, on: boolean): void {
  try {
    if (on) element.setPointerCapture?.(pointerId);
    else if (element.hasPointerCapture?.(pointerId)) element.releasePointerCapture(pointerId);
  } catch {
    // 忽略:见上。
  }
}

/** 指针:按下 → 越过激活距离才拿起 → 跟随纵坐标换落点 → 抬起放下;指针被系统收走(滚动、来电)= 取消。 */
function usePointerDrag(controller: SortController, rowKey: string) {
  const pending = useRef<PendingPointer | null>(null);
  const latest = useRef(controller);
  latest.current = controller;
  // 拖到一半拖柄卸载了(紧凑版式切换、行被删):这一下作废,不让拖拽状态悬着。
  useEffect(() => {
    const pointer = pending;
    const owner = latest;
    return () => {
      if (pointer.current?.active && owner.current.store.drag()?.from === rowKey) owner.current.cancel();
      pointer.current = null;
    };
  }, [rowKey]);
  const finish = (event: PointerEvent<HTMLElement>) => {
    const current = pending.current;
    pending.current = null;
    capture(event.currentTarget, event.pointerId, false);
    return current;
  };
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (controller.disabled || event.button !== 0) return;
      // 不让按下变成选字 / 触屏滚动的起点;拖柄本身 `touch-action: none`。
      event.preventDefault();
      pending.current = { id: event.pointerId, startY: event.clientY, active: false };
      capture(event.currentTarget, event.pointerId, true);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const current = pending.current;
      if (!current || current.id !== event.pointerId) return;
      if (!current.active) {
        if (Math.abs(event.clientY - current.startY) < SORT_ACTIVATION_DISTANCE) return;
        current.active = true;
        controller.lift(event.currentTarget, rowKey, "pointer");
      }
      const drag = controller.store.drag();
      if (!drag) return;
      const offset = sortContainerOf(event.currentTarget)?.getBoundingClientRect().top ?? 0;
      controller.moveTo(pointerIndex(drag.rects, event.clientY, drag.index, offset));
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      if (finish(event)?.active) controller.drop();
    },
    onPointerCancel(event: PointerEvent<HTMLElement>) {
      if (finish(event)?.active) controller.cancel();
    },
    // 系统收走了指针捕获(正常抬起时 pending 已清空,不会走到这里)。
    onLostPointerCapture(event: PointerEvent<HTMLElement>) {
      if (finish(event)?.active) controller.cancel();
    },
  };
}

/**
 * 键盘:空格 / 回车拿起,↑↓ 在可落点之间移动,空格 / 回车放下;失焦也取消。拿起期间各键对应的动作:
 * Esc 取消不在这里 —— 走全库唯一的 Esc 层栈(`useEscapeCapture`),拿起的拖柄在栈顶,先于所在对话框收到。
 */
const LIFTED_KEYS: Record<string, (controller: SortController) => void> = {
  ArrowUp: (controller) => controller.moveBy(-1),
  ArrowDown: (controller) => controller.moveBy(1),
  " ": (controller) => controller.drop(),
  Enter: (controller) => controller.drop(),
};

function isKeyboardLifted(controller: SortController, rowKey: string): boolean {
  const drag = controller.store.drag();
  return drag?.from === rowKey && drag.mode === "keyboard";
}

function keyHandler(controller: SortController, rowKey: string) {
  return (event: KeyboardEvent<HTMLElement>) => {
    // 停用的拖柄仍可聚焦(为了读出原因),但不拿起、不吞键。
    if (controller.disabled) return;
    if (!isKeyboardLifted(controller, rowKey)) {
      if (!isActivationKey(event.key)) return;
      event.preventDefault();
      controller.lift(event.currentTarget, rowKey, "keyboard");
      return;
    }
    const action = Object.prototype.hasOwnProperty.call(LIFTED_KEYS, event.key) ? LIFTED_KEYS[event.key] : undefined;
    if (!action) return;
    action(controller);
    // 拿起期间这几个键归拖柄:不滚页面、不关所在的对话框。
    event.preventDefault();
    event.stopPropagation();
  };
}

/** 停用时的读屏描述:指向这一组里那个视觉隐藏的原因节点。 */
export function sortReasonProps(controller: SortController): { "aria-disabled"?: true; "aria-describedby"?: string } {
  if (!controller.disabled) return {};
  return controller.disabledReason ? { "aria-disabled": true, "aria-describedby": controller.reasonId } : { "aria-disabled": true };
}

/** 拖柄要落到宿主元素上的属性(角色说明、拿起状态、停用原因、指针 / 键盘事件)。宿主元素须可聚焦(按钮最好)。 */
export interface SortHandleProps {
  "aria-label": string;
  "aria-roledescription": string;
  "aria-pressed": boolean;
  "aria-disabled"?: true;
  "aria-describedby"?: string;
  title: string;
  "data-part": "sort-handle";
  "data-test-id"?: string;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onBlur: () => void;
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
  onLostPointerCapture: (event: PointerEvent<HTMLElement>) => void;
}

export function useSortHandleProps(controller: SortController, rowKey: string): SortHandleProps {
  const lifted = useSortLifted(controller.store, rowKey);
  // 键盘拿起期间入 Esc 栈:第一次 Esc 取消拖拽,第二次才轮到所在的对话框 / 侧滑。
  useEscapeCapture(useSortKeyboardLifted(controller.store, rowKey), () => controller.cancel());
  const pointer = usePointerDrag(controller, rowKey);
  const { labels, disabledReason } = controller;
  return {
    "aria-label": labels.dragHandle,
    "aria-roledescription": labels.dragRole,
    ...sortReasonProps(controller),
    "aria-pressed": lifted,
    title: disabledReason ?? labels.dragHandle,
    "data-test-id": sortPartId(controller, `sort-handle-${rowKey}`),
    "data-part": "sort-handle",
    onKeyDown: keyHandler(controller, rowKey),
    onBlur: () => {
      if (isKeyboardLifted(controller, rowKey)) controller.cancel();
    },
    ...pointer,
  };
}

/** 拖柄按钮(行激活天然跳过它)。停用时 `aria-disabled`(仍可聚焦),不用原生 `disabled`。不在可排序组内时不渲染。 */
export function SortHandle({ rowKey }: { rowKey: string }) {
  const controller = useSortController();
  if (!controller) return null;
  return <SortHandleButton controller={controller} rowKey={rowKey} />;
}

function SortHandleButton({ controller, rowKey }: { controller: SortController; rowKey: string }) {
  const props = useSortHandleProps(controller, rowKey);
  return (
    <button type="button" className={SORT_HANDLE_CLASS} {...props}>
      <Icon glyph="gripVertical" size={14} />
    </button>
  );
}

/** 读屏播报(视觉隐藏);键盘拖动是逐步操作,用 assertive 立即播报。停用原因也在这里(`aria-describedby` 指向它)。 */
export function SortLiveRegion({ controller }: { controller: SortController }) {
  const message = useSortMessage(controller.store);
  return (
    <>
      <div className="sr-only" aria-live="assertive" aria-atomic="true" data-test-id={sortPartId(controller, "sort-live")}>
        {message}
      </div>
      {controller.disabledReason ? (
        <span id={controller.reasonId} className="sr-only" data-test-id={sortPartId(controller, "sort-reason")}>
          {controller.disabledReason}
        </span>
      ) : null}
    </>
  );
}
