"use client";

import type { UiLocale } from "../label-locale";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type AnimationEvent, type CSSProperties } from "react";

// useEffect 仍用于 ToastCard 的自动消失定时器
import { createPortal } from "react-dom";
import { DURATION } from "../motion";
import { useMotion, type MotionProp } from "../motion-policy";
import { Icon } from "../icons/icon";
import { FEEDBACK_GLYPH, FEEDBACK_ICON_ON_PAPER } from "./feedback-tone";
import { useDefaultLabels } from "../use-default-labels";
import { TOASTER_LABEL_CATALOG, type ToasterLabels } from "./toaster-labels";
import { useToastHover } from "./toaster-hover";
import { useFlipLayout } from "./use-flip-layout";
import { useOverlayMotion } from "./use-overlay-motion";
import { useReturnFocus } from "./use-return-focus";
import { LAYER_Z_CLASS } from "./layer-tiers";
import { toastBus, type ToastAction, type ToastItem, type ToastVariant } from "../toast";

/**
 * 全站 Toast 渲染器.
 *
 * 挂载在根 layout 一次即可; 之后任何代码调用 `toast.success("…")` 都会在
 * 屏幕右下角 portal 渲染一个通知.
 *
 * - CSS enter animation (no motion/react) so the toaster is not on the global critical path
 * - 通过 createPortal 直接挂 body, 不受任何容器 overflow 影响
 * - 设计语言: 纯白底 + 细边框 + 状态色细条 + 状态图标(库 Icon), 不喧宾夺主
 * - 状态色: success=evergreen / error=signal / warning=status-pending-ink 琥珀深档 / info=链接蓝(图标对白底 ≥ 3:1)
 *
 * 无障碍:
 * - error 走 role=alert / aria-live=assertive, 15 秒可暂停倒计时, 并且随时可以手动关闭 ——
 *   失败要被读屏立刻播报, 也要给足阅读时间, 不能像成功提示那样 3 秒就溜走.
 * - 其余 variant 走 role=status / aria-live=polite, 3 秒后自动消失.
 * - `duration <= 0` 的 toast 常驻, 只能手动关闭(逃生舱, 留给必须人工确认的失败).
 * - 关闭按钮的可访问名称取 `TOASTER_LABEL_CATALOG`(组件 `locale` → `UiLocaleProvider` → 中文, 与 Dialog 同一约定),
 *   宿主用 `labels.dismiss` 逐键覆盖.
 * - 带 `action` 的 toast 在消息与关闭按钮之间渲染一个文字按钮(可见文案即可访问名称),
 *   焦点进入按钮同样暂停倒计时; 点击只执行一次 onClick, 随后关闭.
 */

const VARIANT_LIVE: Record<ToastVariant, { role: "alert" | "status"; live: "assertive" | "polite" }> = {
  success: { role: "status", live: "polite" },
  info: { role: "status", live: "polite" },
  warning: { role: "status", live: "polite" },
  error: { role: "alert", live: "assertive" },
};


/** 描边是装饰(填充档 40%);状态图标与左色条走 `FEEDBACK_ICON_ON_PAPER`(白卡上 ≥ 3:1,警告用 `-ink` 档)。 */
const VARIANT_RING: Record<ToastVariant, string> = {
  success: "border-[rgb(var(--evergreen))]/40",
  error: "border-[rgb(var(--signal))]/40",
  warning: "border-[rgb(var(--status-pending))]/40",
  info: "border-[rgb(var(--amber))]/40",
};

// 稳定的 dismiss 引用:内联闭包每次 Toaster 重渲染都换标识,会让每张已存在 toast 的
// 自动消失 effect(依赖 onDismiss)重置计时——新 toast 一来,旧 toast 计时全部重置、迟迟不消失。
const dismissToast = (id: string) => toastBus.dismiss(id);

interface ToastCardProps {
  item: ToastItem;
  onDismiss: (id: string) => void;
  dismissLabel: string;
  testId?: string;
  /** 用户点了操作/关闭按钮之后, 把焦点还给进入 toaster 之前的元素. */
  restoreFocus: () => void;
  /** 退场兜底毫秒数;null = 无动效, 关闭即移除. */
  exitMs: number | null;
  motionStyle: CSSProperties | undefined;
  /** 指针正压在这张卡上(由 Toaster 对整个栈统一判定)。 */
  pointerOver: boolean;
}

function ToastCard({ item, onDismiss, dismissLabel, testId, restoreFocus, exitMs, motionStyle, pointerOver }: ToastCardProps) {
  const [focusInside, setFocusInside] = useState(false);
  const [exitingItem, setExitingItem] = useState<ToastItem | null>(null);
  const exitingItemRef = useRef<ToastItem | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const paused = pointerOver || focusInside;
  const exiting = exitingItem === item;

  // 退场结束(animationend 或兜底计时)只移除武装了这次退场的那个 item.
  const finishExit = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    // A stable-id replacement occupies the same React card. Only the exact
    // item that armed this exit may be removed; a replacement gets its own
    // complete lifetime and eventual exit schedule.
    if (toastBus.getSnapshot().includes(item)) onDismiss(item.id);
  }, [item, onDismiss]);

  const requestDismiss = useCallback(() => {
    if (exitingItemRef.current === item) return;
    exitingItemRef.current = item;

    if (exitMs === null) {
      // 与动画分支同一守卫: action.onClick 里可能已用同 id 推了替换(如「已恢复」),
      // 按 id 关闭会把替换品一并带走, 所以只关闭仍在 bus 里的这一个 item.
      if (toastBus.getSnapshot().includes(item)) onDismiss(item.id);
      return;
    }

    setExitingItem(item);
    // Keep the item in toastBus until CSS exit presence completes. It therefore
    // remains visible in the bus accounting invariant while this card exits.
    exitTimerRef.current = window.setTimeout(finishExit, exitMs);
  }, [item, onDismiss, exitMs, finishExit]);

  const onAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (exiting && event.target === event.currentTarget) finishExit();
  };

  useEffect(
    () => () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (exitingItemRef.current === item) exitingItemRef.current = null;
    },
    [item],
  );

  // 剩余时长放 ref:暂停时把已过去的时间扣掉,恢复时接着走,而不是从头重数。
  const remainingRef = useRef(item.duration);
  const resumedAtRef = useRef(0);
  useEffect(() => {
    // The bus creates a new item object for every replacement, so even two
    // pushes in the same millisecond restart from the replacement's duration.
    remainingRef.current = item.duration;
  }, [item]);

  useEffect(() => {
    if (item.duration <= 0) return; // 逃生舱:常驻,只能手动关闭
    if (paused) return;
    resumedAtRef.current = Date.now();
    const handle = window.setTimeout(requestDismiss, remainingRef.current);
    return () => {
      window.clearTimeout(handle);
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - resumedAtRef.current));
    };
  }, [item, paused, requestDismiss]);

  // 按钮触发的关闭: 卡片即将卸载, 焦点若留在按钮上会掉回 <body>, 键盘用户丢失位置.
  const dismissByUser = useCallback(() => {
    requestDismiss();
    restoreFocus();
  }, [requestDismiss, restoreFocus]);

  const tone = FEEDBACK_ICON_ON_PAPER[item.variant];
  const live = VARIANT_LIVE[item.variant];

  // 卡片本体不吃指针事件:error toast 会在屏幕上停留十几秒(悬停时更久), 若整张卡可点
  // 就会挡住右下角的界面(典型如 Dialog 页脚的主操作按钮)。只有关闭按钮与操作按钮需要 pointer-events。
  return (
    <div
      data-toast-id={item.id}
      role={live.role}
      aria-live={live.live}
      onFocusCapture={() => setFocusInside(true)}
      onBlurCapture={() => setFocusInside(false)}
      data-test-toast
      data-test-id={testId}
      data-toast-variant={item.variant}
      style={motionStyle}
      onAnimationEnd={onAnimationEnd}
      className={`${exiting ? "easy-toast-exit" : "easy-toast-enter"} pointer-events-none relative flex shrink-0 items-start gap-3 overflow-hidden rounded-[calc(var(--radius-control)+1px)] border ${VARIANT_RING[item.variant]} bg-paper px-3.5 py-2.5 pr-8 shadow-overlay min-w-65 max-w-105`}
    >
      <span className={`absolute left-0 top-0 h-full w-0.75 ${tone.bg}`} data-part="toast-accent" aria-hidden />
      <ToastVariantIcon variant={item.variant} className={tone.text} />
      <div className={`flex-1 ${item.action ? "min-w-0 " : ""}text-body text-ink whitespace-pre-line`}>{item.message}</div>
      {item.action ? <ToastActionButton item={item} action={item.action} onDone={dismissByUser} testId={testId ? `${testId}-action` : undefined} /> : null}
      <ToastDismissButton onDismiss={dismissByUser} label={dismissLabel} testId={testId ? `${testId}-dismiss` : undefined} />
    </div>
  );
}

/**
 * 状态图标:库 Icon(aria-hidden,语义由 role / aria-live 与正文承担),不是 ASCII 字标。
 * 图标框高 = 正文行高(22px),与第一行文字居中对齐。颜色按图形口径(≥ 3:1),见 feedback-tone.ts。
 */
function ToastVariantIcon({ variant, className }: { variant: ToastVariant; className: string }) {
  return (
    <span data-part="toast-icon" className={`flex h-5.5 shrink-0 items-center ${className}`}>
      <Icon glyph={FEEDBACK_GLYPH[variant]} size={16} />
    </span>
  );
}

/**
 * 操作按钮(如「撤销」): 同一个 item 只触发一次 —— 退出动画期间卡片仍在, 连点会让撤销跑两遍。
 * 同 id 替换会换成新的 item 对象, 新按钮因此可以再次触发。
 * shrink-0 + 消息 min-w-0: 手机宽度下按钮留在右侧, 消息自行换行, 不把按钮挤到下一行。
 */
function ToastActionButton({ item, action, onDone, testId }: { item: ToastItem; action: ToastAction; onDone: () => void; testId?: string }) {
  const firedForRef = useRef<ToastItem | null>(null);
  const onClick = () => {
    if (firedForRef.current === item) return;
    firedForRef.current = item;
    try {
      action.onClick();
    } finally {
      onDone();
    }
  };
  return (
    <button
      type="button"
      data-part="toast-action"
      data-test-id={testId}
      onClick={onClick}
      className="easy-hit pointer-events-auto shrink-0 rounded-[var(--radius-control)] text-body font-medium text-[rgb(var(--amber))] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))]/50"
    >
      {action.label}
    </button>
  );
}

function ToastDismissButton({ onDismiss, label, testId }: { onDismiss: () => void; label: string; testId?: string }) {
  return (
    <button
      type="button"
      data-test-id={testId}
      aria-label={label}
      onClick={onDismiss}
      className="easy-hit pointer-events-auto absolute right-1.5 top-1.5 inline-flex text-ink-faint hover:text-ink"
    >
      <Icon glyph="x" size={14} />
    </button>
  );
}

/** 焦点在通知区(`[data-toaster]`)里。 */
function inToaster(element: Element): boolean {
  return element.closest("[data-toaster]") !== null;
}

export interface ToasterProps {
  /** 文案(关闭按钮的可访问名称);缺省取 `TOASTER_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<ToasterLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文(不再读 `<html lang>`)。 */
  locale?: UiLocale;
  /** 入场 / 退场动效:缺省跟随最近的 `<MotionPolicy>`;`"none"` 关闭(关闭即移除);`{ duration }`(秒)改时长。 */
  motion?: MotionProp;
  /** 容器 `data-test-id`;每条通知 `${testId}-<toast id>`,其操作 / 关闭按钮再加 `-action` / `-dismiss`。 */
  testId?: string;
}

export function Toaster({ labels, locale, motion, testId }: ToasterProps = {}) {
  // Unmount only invokes the subscription cleanup. Toast ownership remains in
  // toastBus, so route/layout remounts cannot silently clear visible or queued
  // notifications; the next renderer receives the same snapshot.
  const items = useSyncExternalStore(
    toastBus.subscribe,
    toastBus.getSnapshot,
    toastBus.getServerSnapshot,
  );

  // SSR 阶段 + 首次 hydration 都返回 null, mounted 之后再挂 portal —
  // 避免 server 树("无 portal")与 client 第一帧("有 portal")不一致触发
  // React 19 hydration mismatch. 这是 React 文档推荐的 deferred-portal 范式,
  // useEffect 里 setState 是必需的, lint 规则在这里需要静音。
  const restoreFocus = useReturnFocus(inToaster);
  const resolvedDismissLabel = useDefaultLabels(TOASTER_LABEL_CATALOG, labels, locale).dismiss;
  const overlayMotion = useOverlayMotion(motion);
  const exitMs = overlayMotion.exitMs(DURATION.fast);
  const [mounted, setMounted] = useState(false);
  const stackRef = useRef<HTMLDivElement | null>(null);
  // 栈整列贴底(卡片 shrink-0 保持自身高度,栈比视口高时多出的部分向上溢出视口,不挤压卡片):新卡进来 / 旧卡移走后,其余卡片用 FLIP 平移到新位置(只动 transform)。
  const settleSpec = useMotion("state", motion);
  useFlipLayout({ spec: overlayMotion.animated ? settleSpec : null, selector: ":scope > [data-toast-id]", containerRef: stackRef });
  const settleMs = overlayMotion.animated && settleSpec ? Math.round(settleSpec.duration * 1000) : 0;
  const hoveredId = useToastHover(stackRef, mounted && items.some((it) => it.duration > 0), items.map((it) => it.id).join("\u0000"), settleMs);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div ref={stackRef} data-toaster data-test-id={testId} data-easy-motion={overlayMotion.domLevel} className={`pointer-events-none fixed inset-y-0 right-4 pb-[calc(1rem+env(safe-area-inset-bottom))] ${LAYER_Z_CLASS.toast} flex flex-col items-end justify-end gap-2`}>
      {items.map((it) => (
        <ToastCard
          key={it.id}
          item={it}
          onDismiss={dismissToast}
          dismissLabel={resolvedDismissLabel}
          testId={testId ? `${testId}-${it.id}` : undefined}
          restoreFocus={restoreFocus}
          exitMs={exitMs}
          motionStyle={overlayMotion.style}
          pointerOver={hoveredId === it.id}
        />
      ))}
    </div>,
    document.body,
  );
}
