"use client";

import { Children, isValidElement, type ReactNode } from "react";

import { DURATION, EASE_OUT_PAPER } from "../motion";
import { useEntryOnce, useMotion, useMotionLevel, type MotionProp, type MotionSpec } from "../motion-policy";
import { useStaggerEnter } from "./use-presence-list";

/**
 * 统计卡网格。
 *
 * 列数按**工作区**宽度(`ws-*`,见 docs/WORKSPACE.md)递增,手机 / 窄工作区一律两列 ——
 * 三列在 390px 屏上每张只剩 ~115px,26px 的数字放不下。列缝 = 卡片统一列缝 `--ui-gap-lg`
 * (与 CardGrid、WorkbenchTemplate 主侧栏同一个值,跟随「行距」偏好)。
 *
 * 只放 StatCard(KPI 卡)。卡片里的「名上值下」小事实(开票 / 回款 / 应收 …)用 `FactGrid`(fact-grid.tsx),
 * 不要拿 StatGrid 当事实网格 —— 卡片列缝放在卡片里面太松。
 *
 * 页脚带等高:StatCard 的页脚带只装涨跌 / 对比文字 / 趋势图;没有这些内容的卡带一条默认不显示的空带。
 * 网格里**只要有一张卡**有页脚内容,就把所有空带显示出来(`:has()`,每张卡都留 28px,同一行等高、页脚对齐);
 * 整组都没有页脚内容(汇总卡、只有数据范围说明的卡)就都没有带,数字下面不留空白。
 *
 * `stagger`(默认开):卡片挂载时依次上浮淡入(8px,步长 40ms,最多 8 步),走 CSS `.easy-motion-enter`
 * (fill backwards、播完摘类):服务端输出不带内联 opacity:0,没有 JS 也看得到卡片;MotionPolicy 档位、
 * 系统减少动态由 CSS 与 useMotion 共同处理。网格挂载之后才加入的卡单独入场、不错峰。
 * `motion` / MotionPolicy 可改用 enter 档规格(时长、位移、错峰步长与封顶)或设为 "none";
 * 默认级别且未覆盖时保持历史时序(0.4s、8px、40ms×8)。
 */
export type StatGridColumns = 2 | 3 | 4 | 5 | 6;

export interface StatGridProps {
  columns?: StatGridColumns;
  children: ReactNode;
  testId?: string;
  /** 挂载时的依次入场,默认 true。 */
  stagger?: boolean;
  /** 入场动效覆盖:"none" / "subtle" / 预设名 / 局部参数;缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  className?: string;
}

const COLUMN_CLASS: Record<StatGridColumns, string> = {
  2: "grid-cols-2",
  3: "grid-cols-2 ws-lg:grid-cols-3",
  4: "grid-cols-2 ws-lg:grid-cols-4",
  5: "grid-cols-2 ws-md:grid-cols-3 ws-xl:grid-cols-5",
  6: "grid-cols-2 ws-md:grid-cols-3 ws-xl:grid-cols-6",
};

/** 网格里有任何一张卡带页脚内容(`data-stat-footer="filled"`)时,显示其余卡的空页脚带。完整字面量,Tailwind 才扫得到。 */
const RESERVE_EMPTY_FOOTERS = "[&:has([data-stat-footer=filled])_[data-stat-footer=empty]]:flex";

const STAGGER_STEP = 0.04;
const STAGGER_MAX_STEPS = 8;

/** 第 i 张卡的入场延迟(秒):默认 40ms 一步,第 8 张之后不再加长。 */
export function statGridDelay(index: number, stepS = STAGGER_STEP, maxSteps = STAGGER_MAX_STEPS): number {
  return Math.min(index, maxSteps) * stepS;
}

/** 历史默认入场:0.4s / 8px / 40ms×8(默认级别且未覆盖时使用,保证宿主观感不变)。 */
const LEGACY_SPEC: MotionSpec = {
  duration: DURATION.slow,
  ease: EASE_OUT_PAPER,
  distance: 8,
  stagger: STAGGER_STEP * 1000,
  staggerMax: STAGGER_MAX_STEPS,
};

/** 网格项:首次挂载时锁定入场类与错峰延迟,播完摘掉(常驻页签切回不重播)。 */
function StatGridItem({ spec, parentEntry, index, children }: { spec: MotionSpec | null; parentEntry: boolean; index: number; children: ReactNode }) {
  const enter = useStaggerEnter({ spec, parentEntry, index });
  return (
    <div
      className={enter ? `h-full min-w-0 ${enter.className}` : "h-full min-w-0"}
      style={enter?.style}
      onAnimationEnd={enter?.onAnimationEnd}
      data-part="stat-grid-item"
    >
      {children}
    </div>
  );
}

function useGridSpec(motion: MotionProp | undefined): MotionSpec | null {
  const spec = useMotion("enter", motion);
  const level = useMotionLevel();
  if (!spec) return null;
  return motion === undefined && level === "default" ? LEGACY_SPEC : spec;
}

export function StatGrid({ columns = 4, children, testId, stagger = true, motion: motionProp, className = "" }: StatGridProps) {
  const resolved = useGridSpec(motionProp);
  const animated = stagger && resolved !== null;
  const entry = useEntryOnce();
  return (
    <div
      className={`grid gap-[var(--ui-gap-lg,16px)] ${COLUMN_CLASS[columns]} ${RESERVE_EMPTY_FOOTERS} ${className}`.trim()}
      data-test-id={testId}
      data-stagger={animated ? "true" : undefined}
    >
      {/* 包裹层永远存在(`min-w-0` 防止长内容撑破列宽;`h-full` 让卡片的 h-full 有确定高度,
          同一行卡片等高、页脚贴底对齐):动效开关变化时子树不重挂,卡片里的数字不会重新滚一遍。 */}
      {Children.toArray(children).map((child, index) => (
        <StatGridItem key={isValidElement(child) && child.key !== null ? child.key : index} spec={animated ? resolved : null} parentEntry={entry} index={index}>
          {child}
        </StatGridItem>
      ))}
    </div>
  );
}
