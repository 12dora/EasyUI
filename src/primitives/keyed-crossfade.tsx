"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { useEntryOnce, type MotionProp } from "../motion-policy";
import { useExitNotice } from "./exit-collapse";
import { stateTimingStyle, useStateMotion } from "./swap-sequence";
import { usePresenceList } from "./use-presence-list";

export type KeyedCrossfadeKey = string | number;

export interface KeyedCrossfadeProps<K extends KeyedCrossfadeKey = KeyedCrossfadeKey> {
  /** 当前显示的 key;变化时旧层淡出、新层同时淡入(重叠),旧层播完后卸载。 */
  activeKey: K;
  /** 按 key 渲染一层内容;旧层退场时定格在它退场前最后一次渲染的内容(不会拿新数据重画旧 key)。 */
  children: (key: K) => ReactNode;
  /**
   * 交叉期间锁高:新旧层叠在同一格子里都参与布局,容器高度取两者较大值,播完回到新层高度;
   * 适合「有数据 ↔ 空」、行数变化这类高度会跳的内容(图表就是这样用的)。缺省只由新层决定高度,
   * 比新层高的旧层在交叉期间被裁掉。
   */
  lockHeight?: boolean;
  className?: string;
  testId?: string;
  /** state 档动效覆盖;"none" 时直接替换。缺省跟随 MotionPolicy(减少动态总是优先)。 */
  motion?: MotionProp;
}

interface LayerProps {
  exiting: boolean;
  onExited: () => void;
  exitMs: number;
  /** 本层挂载时外层已不在首次挂载:新层淡入;首屏那一层不播。 */
  enterOnMount: boolean;
  style: CSSProperties | undefined;
  children: ReactNode;
}

/** 锁高:舞台变成单格网格,每层都放进这一格(行内样式盖过退场层的绝对定位),高度取各层最大值。 */
const LOCK_STAGE_STYLE: CSSProperties = { display: "grid" };
const LOCK_LAYER_STYLE: CSSProperties = { gridArea: "1 / 1", position: "relative", minWidth: 0 };

/** 退场层定格:记住最后一次非退场时的内容,退场期间一直渲染它。 */
function useFrozenWhileExiting(exiting: boolean, children: ReactNode): ReactNode {
  const last = useRef(children);
  useLayoutEffect(() => {
    if (!exiting) last.current = children;
  });
  return exiting ? last.current : children;
}

function layerClass(exiting: boolean, enter: boolean): string {
  if (exiting) return "easy-keyed-crossfade-layer easy-keyed-crossfade-exit";
  return enter ? "easy-keyed-crossfade-layer easy-keyed-crossfade-enter" : "easy-keyed-crossfade-layer";
}

function CrossfadeLayer({ exiting, onExited, exitMs, enterOnMount, style, children }: LayerProps) {
  // 挂载时锁定:之后的重渲染(数据刷新)不重播淡入。
  const [enter] = useState(enterOnMount);
  useExitNotice(exiting, onExited, exitMs);
  const content = useFrozenWhileExiting(exiting, children);
  return (
    <div
      className={layerClass(exiting, enter)}
      style={style}
      data-part="keyed-crossfade-layer"
      data-exiting={exiting ? "true" : undefined}
      aria-hidden={exiting ? true : undefined}
      inert={exiting}
    >
      {content}
    </div>
  );
}

/**
 * 重叠交叉淡入淡出:换 key 时旧层与新层同时在场,旧层淡出、新层淡入,播完卸载旧层。
 *
 * - 外层尺寸只由当前层决定:退场层绝对定位叠在上方(不可交互、对读屏隐藏),不撑开容器。
 *   层都放在内层舞台里,`className`(含内边距)作用在外层,退场层不会因内边距错位。
 * - 交叉淡入淡出期间舞台 `overflow: hidden`(lockHeight 除外):比新层高的旧层被裁到当前高度,不盖住下方内容;
 *   代价是这一小段时间里层内贴边的阴影 / 焦点环也会被裁(播完即恢复)。
 * - 时长 = state 档完整时长(默认 160ms,subtle 缩短);减少动态 / 级别 none / motion="none" 只渲染新层。
 * - 可打断:A→B→A 时正在退场的 A 被取回成当前层(usePresenceList 同 key 回来即取消退场)。
 * - `lockHeight`:新旧层都参与布局(单格网格),交叉期间高度取较大值,不裁(不设 overflow)也不跳。
 * - 退场层定格在退场前最后一次渲染的内容:宿主可以只按「当前数据」写 children,旧 key 不会拿新数据重画。
 * - 首屏不播淡入;只用 CSS(`.easy-keyed-crossfade-*`),不引 motion/react。
 * - 与 ValueSwap 不同:不等旧内容退完;与 KeepPreviousFrame 不同:新内容是另一个 key,而不是变淡的旧树。
 */
export function KeyedCrossfade<K extends KeyedCrossfadeKey>({ activeKey, children, lockHeight = false, className = "", testId, motion }: KeyedCrossfadeProps<K>) {
  const timing = useStateMotion(motion);
  const containerEntry = useEntryOnce();
  const entries = usePresenceList([activeKey], String, { motion: timing.reduceMotion ? "none" : motion });
  const timingStyle = stateTimingStyle(timing.customSpec);
  const style = lockHeight ? { ...timingStyle, ...LOCK_LAYER_STYLE } : timingStyle;
  const crossfading = entries.some((entry) => entry.exiting);
  return (
    <div className={`easy-keyed-crossfade ${className}`.trim()} data-part="keyed-crossfade" data-test-id={testId}>
      {/* 层叠在内层舞台里:宿主的 className / 内边距留在外层,退场层与当前层同一个定位原点(都在内容盒),
          交叉淡入淡出期间舞台 overflow:hidden(lockHeight 不裁),比新层高的旧层不会画到容器下方的内容上。 */}
      <div
        className="easy-keyed-crossfade-stage"
        data-part="keyed-crossfade-stage"
        data-crossfading={crossfading ? "true" : undefined}
        data-lock-height={lockHeight ? "true" : undefined}
        style={lockHeight ? LOCK_STAGE_STYLE : undefined}
      >
        {entries.map((entry) => (
          <CrossfadeLayer
            key={entry.key}
            exiting={entry.exiting}
            onExited={entry.onExited}
            exitMs={timing.inMs}
            enterOnMount={!containerEntry && !timing.reduceMotion}
            style={style}
          >
            {children(entry.item)}
          </CrossfadeLayer>
        ))}
      </div>
    </div>
  );
}
