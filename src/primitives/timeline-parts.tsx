"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Icon } from "../icons/icon";
import type { ProgressTone } from "./progress-bar";
import type { StepFoldState } from "./step-fold-model";
import { motionDelayMs, motionStyle, useEntryOnce, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { PROGRESS_TONE_VAR } from "./progress-percent";

/** 与 `ProgressTone` 同一套:neutral / accent / success / warning / danger。 */
export type TimelineTone = ProgressTone;
/** 步骤状态 = 折叠规则的 `StepFoldState`(done / current / upcoming / blocked / skipped),一处定义。 */
export type TimelineStepState = StepFoldState;

/** tone → token 颜色(只走 CSS 变量;语义必须同时由文字/图标表达)。时间线的 accent 沿用琥珀色(进度条用操作色)。 */
const TONE_VAR: Record<TimelineTone, string> = { ...PROGRESS_TONE_VAR, accent: "--amber" };

export function toneColor(tone: TimelineTone = "neutral", alpha?: number): string {
  const v = TONE_VAR[tone];
  return alpha === undefined ? `rgb(var(${v}))` : `rgb(var(${v}) / ${alpha})`;
}

export const DEFAULT_TIME_ZONE = "Asia/Shanghai";

function validDate(iso: string | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** 按键缓存 formatter:时间线每个条目每次渲染都会格式化,不能每次 new。 */
function cachedFormatter(key: string, create: () => Intl.DateTimeFormat): Intl.DateTimeFormat {
  let fmt = formatters.get(key);
  if (!fmt) {
    fmt = create();
    formatters.set(key, fmt);
  }
  return fmt;
}

/** 指定时区下的日期键 YYYY-MM-DD(SSR 与浏览器一致);无效 ISO 返回空串。 */
export function dayKey(iso: string | undefined, timeZone: string = DEFAULT_TIME_ZONE): string {
  const d = validDate(iso);
  if (!d) return "";
  const fmt = cachedFormatter(`day|${timeZone}`, () => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }));
  return fmt.format(d);
}

export function dayLabel(
  iso: string,
  opts: { today?: string; yesterday?: string; formatDay?: (iso: string) => string; now?: Date; timeZone?: string },
): string {
  const tz = opts.timeZone ?? DEFAULT_TIME_ZONE;
  const now = opts.now ?? new Date();
  const key = dayKey(iso, tz);
  if (opts.today && key === dayKey(now.toISOString(), tz)) return opts.today;
  const y = new Date(now.getTime() - 86_400_000);
  if (opts.yesterday && key === dayKey(y.toISOString(), tz)) return opts.yesterday;
  return opts.formatDay ? opts.formatDay(iso) : key;
}

/** 指定时区下的 HH:mm(24 小时制)。 */
export function formatTimeIn(iso: string, timeZone: string = DEFAULT_TIME_ZONE): string {
  const d = validDate(iso);
  if (!d) return "";
  const fmt = cachedFormatter(`time|${timeZone}`, () => new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }));
  return fmt.format(d);
}

/** 时间线条目位移更小(4px);时长 / 错峰跟随 MotionPolicy 的 enter 规格(subtle 自动缩短)。 */
const TIMELINE_ENTER: Partial<MotionSpec> = { distance: 4 };

/** 组件 `motion` 决定档位 / 时长;位移固定 4px(宿主给了 distance 时以宿主为准)。 */
function useTimelineEnter(motion: MotionProp | undefined): MotionSpec | null {
  const spec = useMotion("enter", motion);
  // 只在首次出现时入场(挂载时锁定);`MotionEntryScope entry={false}` 之下不挂入场类。
  const entryOnce = useEntryOnce();
  const [entry] = useState(entryOnce);
  if (!spec || !entry) return null;
  return { ...spec, ...TIMELINE_ENTER, ...(typeof motion === "object" ? motion : null) };
}

/**
 * 入场错峰:CSS `.easy-motion-enter`(fill backwards),不再用 motion/react 的 `initial`:
 * SSR 输出不带 opacity:0 内联样式,脚本没跑 / 水合前内容照样可见。级别 none / 减少动态不动。
 */
export function StaggerLi({
  index,
  children,
  className,
  ariaCurrent,
  testId,
  motion,
}: {
  index: number;
  children: ReactNode;
  className?: string;
  ariaCurrent?: "step";
  testId?: string;
  motion?: MotionProp;
}) {
  const enter = useTimelineEnter(motion);
  const style = enter
    ? ({ ...motionStyle(enter), "--easy-motion-delay": `${motionDelayMs(enter, index)}ms` } as CSSProperties)
    : undefined;
  const classes = [enter ? "easy-motion-enter" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <li className={classes || undefined} style={style} aria-current={ariaCurrent} data-test-id={testId}>
      {children}
    </li>
  );
}

/*
 * 已完成节点的 ✓ 放在小圆点里,只容得下 12px:Icon 只开放 14/16/20,故以 size-3 收到 12px;
 * 24 网格缩到 12px 后 1.75 描边只剩 0.9px,用 3 保持原 1.65px 的笔画重量。
 */
const CHECK = <Icon glyph="check" size={14} strokeWidth={3} className="size-3" />;

/**
 * 当前步的光晕:只在圆形图标外沿一圈柔和的环(box-shadow,不占位、不缩放)。
 * `glow` = 环的不透明度缓慢小幅呼吸(CSS `.easy-step-halo`,见 theme.css);级别 none / 减少动态 → `static` 静态环。
 */
function CurrentHalo({ motion: motionProp }: { motion?: MotionProp }) {
  const feedback = useMotion("feedback", motionProp);
  // 挂在 24px 图标盒自身之内(-inset-0.5 抵掉 2px 边框 = 图标的边框盒),行再高也不会被拉伸。
  return <span aria-hidden="true" data-halo={feedback ? "glow" : "static"} className="easy-step-halo absolute -inset-0.5 rounded-full" />;
}

const CROSS = <Icon glyph="x" size={14} strokeWidth={3} className="size-3" />;

/** 审批链节点:done 中性浅底勾 / current 强调环 + 光晕(唯一的强调色节点)/ blocked 危险色环 + ✕ / upcoming 空心灰 / skipped 虚线。 */
export function StepNode({ state = "upcoming", index, icon, motion: motionProp }: { state?: TimelineStepState; index: number; icon?: ReactNode; motion?: MotionProp }) {
  const base = "relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption font-semibold tabular-nums";
  if (state === "done") {
    return (
      <span data-step-node="done" className={`${base} border border-hairline-strong bg-paper-subtle text-ink-soft`}>
        {icon ?? CHECK}
      </span>
    );
  }
  if (state === "current") {
    return (
      <span data-step-node="current" className={`${base} border-2 bg-paper`} style={{ borderColor: toneColor("accent"), color: toneColor("accent") }}>
        <CurrentHalo motion={motionProp} />
        {icon ?? index + 1}
      </span>
    );
  }
  if (state === "blocked") {
    return (
      <span data-step-node="blocked" className={`${base} border-2 bg-paper`} style={{ borderColor: toneColor("danger"), color: toneColor("danger") }}>
        {icon ?? CROSS}
      </span>
    );
  }
  const dashed = state === "skipped";
  return (
    <span
      data-step-node={state}
      className={`${base} border bg-paper text-ink-faint ${dashed ? "border-dashed" : ""}`}
      style={{ borderColor: "rgb(var(--hairline))" }}
    >
      {icon ?? index + 1}
    </span>
  );
}
