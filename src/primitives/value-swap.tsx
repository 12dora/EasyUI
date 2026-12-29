"use client";

import { useCallback, useRef, type CSSProperties, type ReactNode } from "react";

import type { MotionProp } from "../motion-policy";
import { cssLength, heldMinHeight, stateTimingStyle, swapPhaseClass, useStateMotion, useSwapPhases, type SwapPhase } from "./swap-sequence";

export type { SwapPhase } from "./swap-sequence";

/** 换值的标识:变了才播「旧值淡出 → 新值淡入」;同一个值重渲染(内容更新)直接替换。 */
export type ValueSwapKey = string | number | boolean | null;

export interface UseSwapSequenceOptions {
  /** 当前 key 对应的内容;淡出期间返回的 `content` 仍是旧 key 最后一次的内容。 */
  content?: ReactNode;
  /** state 档动效覆盖;"none" 时直接替换。缺省跟随 MotionPolicy(减少动态总是优先)。 */
  motion?: MotionProp;
  /** 静态最小高度(数字 → px,或任意 CSS 长度);换值期间与锁住的高度取大者。 */
  minHeight?: number | string;
  /**
   * 换值期间锁高写到哪个属性,默认 `"minHeight"`。表格行组(`<tbody>`)不认 min-height,用 `"height"`
   * (行组的 height 只撑大不压缩,所以新内容更高时照样显示完整)。
   */
  holdAs?: "minHeight" | "height";
}

/** 展开到自定义元素上的属性;宿主自己的 className / style / ref 需要与之合并,不要直接覆盖。 */
export interface SwapElementProps {
  ref: (node: HTMLElement | null) => void;
  className: string;
  style: CSSProperties | undefined;
  "data-swap-phase": SwapPhase;
}

export interface SwapSequenceResult<K> {
  /** 当前显示的 key:淡出期间仍是旧 key。 */
  displayed: K;
  phase: SwapPhase;
  /** 应渲染的内容(传了 `content` 时):淡出期间是旧内容,换值后是最新内容。 */
  content: ReactNode;
  swapProps: SwapElementProps;
}

function holdStyle(options: UseSwapSequenceOptions, held: number | undefined): CSSProperties | undefined {
  if (options.holdAs === "height") {
    const sized: CSSProperties = {};
    if (options.minHeight !== undefined) sized.minHeight = cssLength(options.minHeight);
    if (held !== undefined) sized.height = `${held}px`;
    return Object.keys(sized).length > 0 ? sized : undefined;
  }
  const min = heldMinHeight(options.minHeight, held);
  return min === undefined ? undefined : { minHeight: cssLength(min) };
}

function joinStyle(a: CSSProperties | undefined, b: CSSProperties | undefined): CSSProperties | undefined {
  return a || b ? { ...a, ...b } : undefined;
}

/**
 * ValueSwap 的时序逃生口:给 ValueSwap 渲染不了的元素(例如 antd Table `components.body.wrapper` 的 `<tbody>`)
 * 套上同一套「先出后入」:state 档时长、可打断(A→B→A)、换值期间锁高、减少动态 / none 立即替换。
 *
 * 返回 `swapProps`(ref、阶段类 `easy-value-swap easy-value-swap-<phase>`、内联时长与锁高、`data-swap-phase`)
 * 展开到元素上;传 `content` 时用返回的 `content` 渲染(淡出期间保留旧内容)。
 *
 * @example
 * // antd 表格只换 tbody 行:表头、分页、loading 外壳保持挂载
 * const Body = forwardRef<HTMLTableSectionElement, HTMLAttributes<HTMLTableSectionElement>>(
 *   function Body({ children, className = "", style, ...rest }, ref) {
 *     const { generation } = useContext(GenerationContext);
 *     const swap = useSwapSequence(generation, { content: children, holdAs: "height" });
 *     return (
 *       <tbody
 *         {...rest}
 *         ref={(node) => { swap.swapProps.ref(node); assignRef(ref, node); }}
 *         className={`${swap.swapProps.className} ${className}`}
 *         style={{ ...style, ...swap.swapProps.style }}
 *         data-swap-phase={swap.phase}
 *       >
 *         {swap.content}
 *       </tbody>
 *     );
 *   },
 * );
 */
export function useSwapSequence<K>(value: K, options: UseSwapSequenceOptions = {}): SwapSequenceResult<K> {
  const timing = useStateMotion(options.motion);
  const node = useRef<HTMLElement | null>(null);
  const ref = useCallback((element: HTMLElement | null) => {
    node.current = element;
  }, []);
  // 淡出期间继续显示旧 key 的内容(定格由 useSwapPhases 负责,AsyncStateTransition 同一机制)。
  const { displayed, phase, heldHeight, content } = useSwapPhases(value, options.content, timing, node);
  const style = joinStyle(stateTimingStyle(timing.customSpec), holdStyle(options, heldHeight));
  const className = `easy-value-swap ${swapPhaseClass("easy-value-swap", phase)}`;
  return { displayed, phase, content, swapProps: { ref, className, style, "data-swap-phase": phase } };
}

export interface ValueSwapProps {
  /** 当前值 / 内容的 key。变化时旧内容先淡出,再换成新内容淡入。 */
  value: ValueSwapKey;
  /** 显示内容;缺省直接显示 `value`(文本 / 数字)。 */
  children?: ReactNode;
  /** 外层标签:`"div"`(默认,块级)或 `"span"`(行内文字 / 数字,inline-block,跟随基线)。其它元素用 `useSwapSequence`。 */
  as?: "div" | "span";
  /** 最小高度(数字 → px,或任意 CSS 长度);换值期间另会锁住旧内容的高度(只锁高度,不锁宽度)。 */
  minHeight?: number | string;
  className?: string;
  testId?: string;
  /** state 档动效覆盖;"none" 时直接替换。缺省跟随 MotionPolicy(减少动态总是优先)。 */
  motion?: MotionProp;
}

/**
 * 「先出后入」换值:KPI 数字、状态文字、单块内容换 key 时,旧内容淡出后再换新内容淡入。
 *
 * - 时序与 AsyncStateTransition 共用(swap-sequence.ts):state 档,淡出 = 半个时长,淡入 = 一个时长;
 *   subtle 档按 MOTION_SUBTLE_FACTOR 缩短;减少动态 / 级别 none / motion="none" 立即替换。
 * - 可打断:A→B→A 在淡出途中回到 A,直接停在 A,不闪。
 * - 换值期间(淡出 + 淡入)锁住开始换值时的高度(min-height),上下邻居高度不跳;结束后释放。
 *   只锁高度、不锁宽度:行内数字宽度会变时,宿主加 `tabular-nums` 并给固定宽度(如 `className="tabular-nums inline-block w-[6ch] text-right"`)。
 * - 只用 CSS(`.easy-value-swap-*`),不引 motion/react。
 * - 与 AnimatedNumber 不同:这里不滚数字,只做旧值退场、新值入场;与 KeyedCrossfade 不同:新旧不重叠。
 */
export function ValueSwap({ value, children, as: Tag = "div", minHeight, className = "", testId, motion }: ValueSwapProps) {
  const swap = useSwapSequence(value, { content: children === undefined ? value : children, motion, minHeight });
  const layout = Tag === "span" ? "inline-block" : "";
  return (
    <Tag
      {...swap.swapProps}
      className={`${swap.swapProps.className} ${layout} ${className}`.replace(/\s+/g, " ").trim()}
      data-part="value-swap"
      data-test-id={testId}
    >
      {swap.content}
    </Tag>
  );
}
