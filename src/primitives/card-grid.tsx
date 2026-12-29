"use client";

import { Children, createContext, isValidElement, useCallback, useContext, useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";

import { useEntryOnce, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { useFlipLayout } from "./use-flip-layout";
import { useStaggerEnter } from "./use-presence-list";

/**
 * 卡片网格(对齐靠结构保证,见 card.tsx 的原则注释)。
 *
 * - 列数按**工作区**宽度(`ws-md` / `ws-lg` / `ws-xl`,与 StatGrid 相同的容器断点,见 docs/WORKSPACE.md)递增。
 * - 每个子元素包一层 `<div data-part="card-grid-item" class="h-full min-w-0">`:网格项被拉到行高,
 *   里面 `h-full` 的 Card 就同一行等高、页脚贴底对齐;`min-w-0` 防止长内容撑破列宽。
 * - 同一行混放不同尺寸(size)的卡片属于误用:标题带与页脚带高度不同,横线对不齐。
 * - 动效:网格首次挂载时各项错峰入场;之后新增的项单独入场;刷新数据不重播(类名锁定,CSS 动画不会重放)。
 *   要做「删除后退场」,子元素直接给 `<CardGridItem exiting onExited>`(配合 usePresenceList),
 *   不要在网格项外再套 AnimatePresence —— 它会被网格项包住,退场永远播不出来。
 * - 位移(`layout`,默认开):增删 / 重排后其余卡片从旧位置平移到新位置(FLIP,只动 transform),
 *   退场卡片移除后,后面的卡片不再瞬间跳格。普通重渲染不量尺寸。
 */
export type CardGridColumnCount = 1 | 2 | 3 | 4 | 5 | 6;

export interface CardGridResponsiveColumns {
  base?: number;
  md?: number;
  lg?: number;
  xl?: number;
}

export interface CardGridProps {
  /** 数字 = 最宽时的列数,窄工作区自动递减(1 → 2 → 3 → n);对象 = 逐断点指定。 */
  columns?: number | CardGridResponsiveColumns;
  /**
   * 列缝。默认 `lg` = 卡片统一列缝 `--ui-gap-lg`(与 StatGrid、WorkbenchTemplate 主侧栏一致,回退 16px = 紧凑档);
   * `md` 走字段行距 `--ui-gap-md`(紧凑档 16px,宽松 20px),随「行距」偏好变化,用于小卡片密排。
   */
  gap?: "md" | "lg";
  /** 入场 / 退场 / 位移动效覆盖(级别 / 预设名 / 局部规格);缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  /**
   * 默认 true:卡片增删 / 重排后,其余卡片平移到新位置(state 档时长,只动 transform)。
   * 传 false 时直接落位(例如网格里放着自带拖拽排序的卡片)。
   */
  layout?: boolean;
  className?: string;
  testId?: string;
  children: ReactNode;
}

// 类名必须是字面量,Tailwind 才扫描得到。
const BASE_COLS: Record<CardGridColumnCount, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
  5: "grid-cols-5",
  6: "grid-cols-6",
};
const MD_COLS: Record<CardGridColumnCount, string> = {
  1: "ws-md:grid-cols-1",
  2: "ws-md:grid-cols-2",
  3: "ws-md:grid-cols-3",
  4: "ws-md:grid-cols-4",
  5: "ws-md:grid-cols-5",
  6: "ws-md:grid-cols-6",
};
const LG_COLS: Record<CardGridColumnCount, string> = {
  1: "ws-lg:grid-cols-1",
  2: "ws-lg:grid-cols-2",
  3: "ws-lg:grid-cols-3",
  4: "ws-lg:grid-cols-4",
  5: "ws-lg:grid-cols-5",
  6: "ws-lg:grid-cols-6",
};
const XL_COLS: Record<CardGridColumnCount, string> = {
  1: "ws-xl:grid-cols-1",
  2: "ws-xl:grid-cols-2",
  3: "ws-xl:grid-cols-3",
  4: "ws-xl:grid-cols-4",
  5: "ws-xl:grid-cols-5",
  6: "ws-xl:grid-cols-6",
};

const GAP_CLASS = {
  md: "gap-[var(--ui-gap-md,16px)]",
  lg: "gap-[var(--ui-gap-lg,16px)]",
} as const;

function clampCount(n: number): CardGridColumnCount {
  return Math.min(6, Math.max(1, Math.round(n))) as CardGridColumnCount;
}

/** 数字列数展开成断点:手机一列,ws-md 最多两列,ws-lg 最多三列,ws-xl 到目标列数。 */
function expandColumns(n: number): CardGridResponsiveColumns {
  const count = clampCount(n);
  return { base: 1, md: Math.min(count, 2), lg: Math.min(count, 3), xl: count };
}

function pick(table: Record<CardGridColumnCount, string>, n: number | undefined): string | null {
  return n === undefined ? null : table[clampCount(n)];
}

/** 列数 → grid-cols 类名(未给 base 时手机一列)。 */
export function cardGridColumnClass(columns: number | CardGridResponsiveColumns = 3): string {
  const spec = typeof columns === "number" ? expandColumns(columns) : columns;
  return [pick(BASE_COLS, spec.base ?? 1), pick(MD_COLS, spec.md), pick(LG_COLS, spec.lg), pick(XL_COLS, spec.xl)]
    .filter(Boolean)
    .join(" ");
}

interface GridMotionState {
  motion: MotionProp | undefined;
  /** 网格是否处在首次挂载(决定新项错峰还是单独入场)。 */
  entry: boolean;
}

// 网格之外单独使用的 CardGridItem 没有入场错峰(entry=false 时单独入场)。
const GridMotionContext = createContext<GridMotionState>({ motion: undefined, entry: false });
const GridIndexContext = createContext(0);

export interface CardGridItemProps {
  /** 置 true 时淡出并轻微缩小(只动 opacity / transform),结束后调 `onExited`;无动效时下一拍即调。 */
  exiting?: boolean;
  onExited?: () => void;
  children: ReactNode;
}

const EXIT_STYLE: CSSProperties = { opacity: 0, transform: "scale(0.98)", pointerEvents: "none" };

/** exiting 变 true 后:opacity 过渡结束或兜底计时(时长 + 50ms)先到者通知宿主,每次退场只通知一次。 */
function useItemExit(exiting: boolean | undefined, onExited: (() => void) | undefined, spec: MotionSpec | null) {
  const callback = useRef(onExited);
  const done = useRef(false);
  useEffect(() => {
    callback.current = onExited;
  }, [onExited]);
  const notify = useCallback(() => {
    if (done.current) return;
    done.current = true;
    callback.current?.();
  }, []);
  // 依赖用毫秒数而不是 spec 对象:退场途中宿主重渲染不会把兜底计时重置。
  const fallbackMs = spec === null ? 0 : Math.round(spec.duration * 1000) + 50;
  useEffect(() => {
    if (!exiting) return;
    done.current = false;
    const timer = window.setTimeout(notify, fallbackMs);
    return () => window.clearTimeout(timer);
  }, [exiting, fallbackMs, notify]);
  return notify;
}

function exitStyle(exiting: boolean | undefined, spec: MotionSpec | null): CSSProperties | undefined {
  if (exiting === undefined) return undefined;
  const transition: CSSProperties =
    spec === null
      ? {}
      : {
          transitionProperty: "opacity, transform",
          transitionDuration: `${spec.duration}s`,
          transitionTimingFunction: `cubic-bezier(${spec.ease.join(",")})`,
        };
  return exiting ? { ...transition, ...EXIT_STYLE } : transition;
}

/**
 * 网格项。CardGrid 自动给普通子元素套上它;宿主要做退场时直接写 `<CardGridItem key exiting onExited>`,
 * 网格不会再套第二层。
 */
export function CardGridItem({ exiting, onExited, children }: CardGridItemProps) {
  const { motion, entry } = useContext(GridMotionContext);
  const index = useContext(GridIndexContext);
  const enterSpec = useMotion("enter", motion);
  const exitSpec = useMotion("exit", motion);
  const notify = useItemExit(exiting, onExited, exitSpec);
  const enter = useStaggerEnter({ spec: enterSpec, parentEntry: entry, index });
  const outro = exitStyle(exiting, exitSpec);
  const style = enter || outro ? { ...enter?.style, ...outro } : undefined;
  return (
    <div
      className={enter ? `h-full min-w-0 ${enter.className}` : "h-full min-w-0"}
      style={style}
      data-part="card-grid-item"
      {...(exiting ? { "data-exiting": "true", inert: true, "aria-hidden": true } : {})}
      onAnimationEnd={enter?.onAnimationEnd}
      onTransitionEnd={
        exiting
          ? (event) => {
              if (event.target === event.currentTarget && event.propertyName === "opacity") notify();
            }
          : undefined
      }
    >
      {children}
    </div>
  );
}

function renderGridChild(child: ReactNode, index: number) {
  const key = isValidElement(child) && child.key !== null ? child.key : index;
  const item = isValidElement(child) && child.type === CardGridItem ? child : <CardGridItem>{child}</CardGridItem>;
  return (
    <GridIndexContext.Provider key={key} value={index}>
      {item}
    </GridIndexContext.Provider>
  );
}

const GRID_ITEM_SELECTOR = ":scope > [data-part='card-grid-item']";

export function CardGrid({ columns = 3, gap = "lg", motion, layout = true, className = "", testId, children }: CardGridProps) {
  const entry = useEntryOnce();
  const state = useMemo(() => ({ motion, entry }), [motion, entry]);
  const moveSpec = useMotion("state", motion);
  const gridRef = useFlipLayout<HTMLDivElement>({ spec: layout ? moveSpec : null, selector: GRID_ITEM_SELECTOR });
  return (
    <GridMotionContext.Provider value={state}>
      <div
        ref={gridRef}
        className={`grid ${GAP_CLASS[gap]} ${cardGridColumnClass(columns)} ${className}`.trim()}
        data-part="card-grid"
        data-test-id={testId}
      >
        {Children.toArray(children).map(renderGridChild)}
      </div>
    </GridMotionContext.Provider>
  );
}
