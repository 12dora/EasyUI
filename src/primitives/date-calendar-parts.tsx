"use client";

import { motion } from "motion/react";
import "../motion-abort";
import type { KeyboardEvent, ReactNode } from "react";
import { Icon } from "../icons/icon";
import type { MotionSpec } from "../motion-policy";
import { addDays } from "./date-calendar-grid";

/** 一个日期格子渲染所需的全部状态(网格与周议程共用)。 */
export interface CalendarDay {
  readonly date: string;
  readonly inPage: boolean;
  readonly weekday: string;
  readonly selected: boolean;
  readonly isToday: boolean;
  readonly disabled: boolean;
  readonly marker: ReactNode;
}

/** 网格与议程共用的渲染上下文。 */
export interface DayRenderContext {
  readonly pillId: string;
  /** 选中底色的位移规格;null = 不带动画(MotionPolicy none / 系统减少动态)。 */
  readonly pillMotion: MotionSpec | null;
  readonly testId?: string;
  /** 键盘停靠点(roving tabindex):Tab 只进这一格,方向键在格子间移动焦点。 */
  readonly focusDate: string;
  /** 日期按钮的可访问名称(取自 labels.dayLabel)。 */
  dayLabel(date: string): string;
  onSelect(date: string): void;
}

const PILL_CLASS = "absolute inset-0 rounded-lg bg-action";

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45";
export const TODAY_RING = "ring-1 ring-inset ring-[rgb(var(--amber))]/60";

const NAV_BASE = `rounded-md text-ink-soft transition-colors hover:bg-ink/[0.05] hover:text-ink disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent ${FOCUS_RING}`;
export const ICON_BUTTON = `easy-hit inline-flex size-7 items-center justify-center ${NAV_BASE}`;
export const TEXT_BUTTON = `easy-hit inline-flex h-7 items-center px-2 text-caption ${NAV_BASE}`;

export function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <Icon glyph={direction === "left" ? "chevronLeft" : "chevronRight"} size={16} />
  );
}

/** 选中底色:随 layoutId 在格子间滑动,时长与曲线取 MotionPolicy(补间,不回弹);无动效时直接出现。 */
export function SelectedPill({ pillId, motion: spec }: { pillId: string; motion: MotionSpec | null }) {
  if (!spec) return <span aria-hidden="true" className={PILL_CLASS} />;
  return <motion.span aria-hidden="true" layoutId={pillId} transition={{ duration: spec.duration, ease: spec.ease }} className={PILL_CLASS} />;
}

/** 日期按钮共用的状态样式:选中 / 页外 / 今天 / 不可用 + 焦点环(日历格子、日程月格子共用)。 */
export function dayStateClass(day: CalendarDay): string {
  const tone = day.selected ? "text-on-action" : day.inPage ? "text-ink" : "text-ink-faint/70";
  return [
    "relative rounded-lg tabular-nums transition-colors",
    FOCUS_RING,
    tone,
    day.isToday && !day.selected ? TODAY_RING : "",
    day.disabled ? "cursor-not-allowed opacity-35" : "hover:bg-ink/[0.04]",
  ].join(" ");
}

const ARROW_STEP: Readonly<Record<string, readonly [grid: number, agenda: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [-7, -1],
  ArrowDown: [7, 1],
};

function dayButtonOf(group: Element, date: string): HTMLButtonElement | null {
  return group.querySelector<HTMLButtonElement>(`button[data-day="${date}"]`);
}

/** 方向键:网格左右 ±1 天、上下 ±7 天;周议程(纵向 7 行)上下 ±1 天。跳过不可用的日子,出了本页就停。 */
function moveDayFocus(event: KeyboardEvent<HTMLButtonElement>, date: string): void {
  const steps = ARROW_STEP[event.key];
  const group = event.currentTarget.closest("[data-layout]");
  if (!steps || !group) return;
  const step = group.getAttribute("data-layout") === "agenda" ? steps[1] : steps[0];
  if (step === 0) return;
  event.preventDefault();
  let next = addDays(date, step);
  let button = dayButtonOf(group, next);
  while (button?.disabled) {
    next = addDays(next, step);
    button = dayButtonOf(group, next);
  }
  button?.focus();
}

/** 日期按钮共用的语义属性与测试钩子。 */
export function dayButtonProps(day: CalendarDay, context: DayRenderContext) {
  return {
    type: "button" as const,
    disabled: day.disabled,
    "aria-pressed": day.selected,
    "aria-current": day.isToday ? ("date" as const) : undefined,
    "aria-label": context.dayLabel(day.date),
    "data-test-id": context.testId ? `${context.testId}-day-${day.date}` : undefined,
    "data-selected": String(day.selected),
    "data-today": String(day.isToday),
    "data-in-page": String(day.inPage),
    "data-day": day.date,
    tabIndex: day.date === context.focusDate ? 0 : -1,
    onClick: () => context.onSelect(day.date),
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => moveDayFocus(event, day.date),
  };
}
