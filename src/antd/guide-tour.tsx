"use client";

import { Tour, type TourProps } from "antd";
import { useCallback, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

import type { UiLocale } from "../label-locale";
import { useMotion, type MotionProp } from "../motion-policy";
import { useEscapeCapture } from "../primitives/escape-capture";
import { isImeKeyEvent } from "../primitives/ime";
import { useCompactLayout } from "../primitives/use-compact-layout";
import { useDefaultLabels } from "../use-default-labels";
import { GUIDE_TOUR_LABEL_CATALOG, type GuideTourLabels } from "./float-action-labels";
import { useTourEndTriggers } from "./guide-tour-dismiss";
import { SnoozeActions, type GuideTourSnooze } from "./guide-tour-snooze";
import { useTourTargetSync } from "./guide-tour-sync";

/** 自己决定下一步指哪里的宿主用同一个「最上层模态」判断:目标是否被盖住、此刻最上层是哪一层。 */
export { isCoveredByModal, topmostModal } from "../primitives/topmost-modal";

export interface GuideTourStep {
  /** 目标节点的 `data-test-id`;缺省或找不到 / 不在视口内时居中显示。 */
  target?: string;
  title: ReactNode;
  description?: ReactNode;
}

export interface GuideTourProps {
  steps: readonly GuideTourStep[];
  /** 受控打开;不传时按 `storageKey` 自动打开一次。 */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 「已看过」记录键(localStorage);看完或跳过后写入,之后不再自动打开。 */
  storageKey?: string;
  onFinish?: () => void;
  /** 气泡一律放在目标下方;缺省跟随紧凑布局(useCompactLayout)。 */
  compact?: boolean;
  motion?: MotionProp;
  labels?: Partial<GuideTourLabels>;
  /** 「不再显示」菜单(选项由宿主给,如 7 天 / 30 天 / 永不);选中后引导关闭并回调。缺省不显示。 */
  snooze?: GuideTourSnooze;
  locale?: UiLocale;
  testId?: string;
}

function readSeen(key?: string): boolean {
  if (!key) return false;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeSeen(key?: string): void {
  if (!key) return;
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // 隐私模式 / 存储被禁:只是下次还会再显示
  }
}

/** 目标节点;不存在或尺寸为 0 时 null(antd 居中);视口外的照常返回。 */
export function resolveTourTarget(testId?: string): HTMLElement | null {
  if (!testId) return null;
  const el = document.querySelector<HTMLElement>(`[data-test-id="${CSS.escape(testId)}"]`);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return rect.width === 0 && rect.height === 0 ? null : el;
}

function useTourOpen(props: GuideTourProps) {
  const { onOpenChange, storageKey } = props;
  const [auto, setAuto] = useState(() => storageKey !== undefined && !readSeen(storageKey));
  // storageKey 晚到(如登录后才有用户维度的键)时重新判定一次
  useEffect(() => {
    if (storageKey !== undefined) setAuto(!readSeen(storageKey));
  }, [storageKey]);
  const open = props.open ?? auto;
  const close = useCallback(() => {
    writeSeen(storageKey);
    setAuto(false);
    onOpenChange?.(false);
  }, [onOpenChange, storageKey]);
  return { open, close };
}

/** ←/→ 不归引导:编辑文字、组字、已处理或在模态框里。 */
function arrowOwnedElsewhere(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || isImeKeyEvent(event)) return true;
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return false;
  if (target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return true;
  return target.closest('[aria-modal="true"]') !== null;
}

function arrowStep(key: string, current: number, last: number): number {
  if (key === "ArrowLeft") return Math.max(0, current - 1);
  if (key === "ArrowRight") return Math.min(last, current + 1);
  return current;
}

/** 补回 ←/→ 换步(antd keyboard 已关,Esc 归层栈)。 */
function useArrowSteps(open: boolean, current: number, last: number, setCurrent: Dispatch<SetStateAction<number>>): void {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (arrowOwnedElsewhere(event)) return;
      const next = arrowStep(event.key, current, last);
      if (next === current) return;
      event.preventDefault();
      setCurrent(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, current, last, setCurrent]);
}

/** 标题单行省略;`title` 取渲染文字供悬停看全文。 */
function TourTitle({ children }: { children: ReactNode }) {
  return (
    <span
      data-part="guide-tour-title"
      ref={(node) => {
        if (node) node.title = node.textContent ?? "";
      }}
    >
      {children}
    </span>
  );
}

/** 页脚动作:在标准按钮左侧加「不再显示」;选中先回调宿主,再走与「关闭」相同的 `close`。 */
function snoozeActionsRender(snooze: GuideTourSnooze, label: string, testId: string | undefined, close: () => void): NonNullable<TourProps["actionsRender"]> {
  const onPick = (key: string) => {
    snooze.onSelect(key);
    close();
  };
  return (origin) => (
    <SnoozeActions snooze={snooze} label={label} testId={testId} onPick={onPick}>
      {origin}
    </SnoozeActions>
  );
}

/**
 * 新手引导:antd Tour 的薄适配(按 data-test-id 定位、Esc 层栈、「已看过」记忆、MotionPolicy)。
 * 关闭钮显示 `labels.skip` 文字;自行结束的时机见 guide-tour-dismiss.ts。
 */
export function GuideTour(props: GuideTourProps) {
  const { steps, motion, labels, locale, testId, onFinish, snooze } = props;
  const compactLayout = useCompactLayout();
  const compact = props.compact ?? compactLayout;
  const text = useDefaultLabels(GUIDE_TOUR_LABEL_CATALOG, labels, locale);
  const spec = useMotion("enter", motion);
  const { open, close } = useTourOpen(props);
  const [current, setCurrent] = useState(0);
  // 关闭(含宿主自己把 open 置 false)后回到第一步
  useEffect(() => {
    if (!open) setCurrent(0);
  }, [open]);
  useEscapeCapture(open, close);
  const last = steps.length - 1;
  useArrowSteps(open, current, last, setCurrent);
  const resolveCurrent = () => resolveTourTarget(steps[current]?.target);
  useTourEndTriggers(open, resolveCurrent, close);
  useTourTargetSync(open, resolveCurrent, current);
  const actionsRender = snooze ? snoozeActionsRender(snooze, text.snooze, testId, close) : undefined;
  const items: TourProps["steps"] = steps.map((step, index) => ({
    title: <TourTitle>{step.title}</TourTitle>,
    description: <div data-test-id={testId ? `${testId}-step-${index}` : undefined}>{step.description}</div>,
    target: () => resolveTourTarget(step.target) as HTMLElement,
    placement: compact ? "bottom" : undefined,
    prevButtonProps: { children: text.prev },
    nextButtonProps: { children: index === last ? text.finish : text.next },
  }));
  return (
    <Tour
      open={open}
      current={current}
      onChange={setCurrent}
      steps={items}
      keyboard={false}
      actionsRender={actionsRender}
      scrollIntoViewOptions={{ block: "center", inline: "nearest" }}
      animated={spec !== null}
      // rc-tour 完成时先调 onClose 再调 onFinish:关闭只走 onClose
      onClose={close}
      onFinish={onFinish}
      rootClassName="easy-guide-tour"
      closable={{ closeIcon: <span data-test-id={testId ? `${testId}-skip` : undefined}>{text.skip}</span>, "aria-label": text.skip }}
    />
  );
}
