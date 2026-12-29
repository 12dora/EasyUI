"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { StatusTone } from "./status-badge";
import { resolveUiLocale } from "../label-locale";
import { motionDelayMs, motionStyle, useEntryOnce, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { useUiLocale } from "../ui-locale";
import { ActiveSheen, IndeterminateRunner, flowTransition, streamTransition } from "./progress-bar-active";
import { flipSegments, flipTransform, useSegmentFlip, type FlipGhost, type FlipSegment, type SegmentFlip } from "./progress-bar-flip";
import { PROGRESS_TONE_VAR, formatProgressPercent } from "./progress-percent";

export { formatProgressPercent } from "./progress-percent";

/** 状态色调与 `StatusTone` 同名(success / warning / danger / neutral),另加不表达状态的 `accent`(操作色)。 */
export type ProgressTone = Extract<StatusTone, "neutral" | "success" | "warning" | "danger"> | "accent";

/** 轨道高度档:xs 2px / sm 4px / md 6px / lg 8px。 */
export type ProgressBarSize = "xs" | "sm" | "md" | "lg";

export interface ProgressSegment {
  value: number;
  tone?: ProgressTone;
  /** 读屏与悬停提示用的分段名。 */
  label?: string;
  key?: string;
}

/** 轨道上的阈值线(如「批量配额 70%」):按 `value / max` 定位,不随分段生长。 */
export interface ProgressMarker {
  value: number;
  /** 读屏名与悬停提示(写明含义与数值,如「批量配额线 70%」)。 */
  label: string;
  /** 线的色调,缺省 neutral。 */
  tone?: ProgressTone;
  key?: string;
}

/**
 * 数值变化的补间方式:
 * - `"state"`(缺省):state 档规格(0.16 s 缓出),适合一次性的、偶发的数值变化;
 * - `"stream"`:流式数据(轮询到的传输 / 导入进度)—— 线性补间、时长略短于 1 s,1–2 s 一次的轮询看起来是连续前进;
 *   中途来新值时从当前画面位置接着走(不回跳)。系统减少动态或级别 none 时仍然立即到位。
 */
export type ProgressBarTween = "state" | "stream";

export interface ProgressValueInfo {
  value: number;
  max: number;
  /** 0–100,已夹紧。 */
  percent: number;
}

export interface ProgressBarProps {
  /** 单值进度;传了 `segments` 时忽略。 */
  value?: number;
  /** 满值,默认 100;堆叠时默认取各段之和与 100 中的较大者。 */
  max?: number;
  /** 单值时的色调,默认 accent。 */
  tone?: ProgressTone;
  /** 堆叠分段;每段色调只走语义 token。 */
  segments?: readonly ProgressSegment[];
  /** 左上方标题槽。 */
  label?: ReactNode;
  /** 右上方数值槽;函数形式拿到 value / max / percent。不传则不显示(`showPercent` 除外)。 */
  valueLabel?: ReactNode | ((info: ProgressValueInfo) => ReactNode);
  /** 数值槽显示百分比(向下取整,等宽数字);已传 `valueLabel` 时以 `valueLabel` 为准,`indeterminate` 时不显示。 */
  showPercent?: boolean;
  /** 进度未知:不给 `aria-valuenow`,轨道上有一段窄条循环游动;已填部分(`value`)照画,条只在剩余部分可见。无动效时:无已填则停一段静态三分之一条,有已填则只画已填。 */
  indeterminate?: boolean;
  /** 运行中:已填部分上有一道淡色光带周期性扫过(满值或无动效时不画)。暂停 / 排队 / 容量类的条不要开。 */
  active?: boolean;
  /** 数值变化的补间方式,缺省 `"state"`。 */
  tween?: ProgressBarTween;
  /** 轨道高度:xs 2px(表格单元格 / 卡片内)/ sm 4px / md 6px(进度清单)/ lg 8px(默认)。 */
  size?: ProgressBarSize;
  /** 单值达到满值时改用的色调(如 "success");堆叠时忽略。 */
  completeTone?: ProgressTone;
  /** 阈值线;不传时轨道结构与旧版一致。 */
  markers?: readonly ProgressMarker[];
  /** 首次生长与之后数值变化的补间动效覆盖;"none" 关闭。 */
  motion?: MotionProp;
  /** 无可见 label 时给读屏的名字。 */
  "aria-label"?: string;
  className?: string;
  testId?: string;
}

const TRACK_HEIGHT: Record<ProgressBarSize, string> = { xs: "h-0.5", sm: "h-1", md: "h-1.5", lg: "h-2" };

function clampPercent(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(100, Math.max(0, (value / max) * 100));
}

function singleSegment(props: ProgressBarProps): ProgressSegment {
  const value = props.value ?? 0;
  const complete = props.completeTone !== undefined && value >= (props.max ?? 100);
  return { value, tone: complete ? props.completeTone : (props.tone ?? "accent") };
}

function normalize(props: ProgressBarProps): { segments: ProgressSegment[]; max: number; total: number } {
  const segments = props.segments ? [...props.segments] : [singleSegment(props)];
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value || 0), 0);
  const max = props.max ?? (props.segments ? Math.max(total, 100) : 100);
  return { segments, max, total };
}

/** 首帧为 0、下一帧长到目标宽度;无动效时直接为目标。 */
function useGrown(animate: boolean): boolean {
  const [grown, setGrown] = useState(!animate);
  useEffect(() => {
    if (!animate) return;
    const frame = window.requestAnimationFrame(() => setGrown(true));
    return () => window.cancelAnimationFrame(frame);
  }, [animate]);
  return grown || !animate;
}

function renderValueLabel(slot: ProgressBarProps["valueLabel"], info: ProgressValueInfo): ReactNode {
  return typeof slot === "function" ? slot(info) : slot;
}

function ProgressHeader({ label, valueNode }: { label: ReactNode; valueNode: ReactNode }) {
  const hasValue = valueNode !== undefined && valueNode !== null;
  if (!label && !hasValue) return null;
  return (
    <div data-part="header" className="flex items-baseline justify-between gap-3 text-caption text-ink-soft">
      <span data-part="label">{label}</span>
      {hasValue && (
        <span data-part="value" className="tabular-nums text-ink">
          {valueNode}
        </span>
      )}
    </div>
  );
}

interface SegmentBarProps {
  segment: ProgressSegment;
  single: boolean;
  /** 段宽(轨道百分比);布局立即到位,视觉靠 transform 补间。`null` = 流式:整轨宽叠放,宽度与起点全由 transform 给。 */
  widthPercent: number | null;
  transform: string;
  /** 过渡(含错峰延迟);undefined = 不带过渡(无动效,或反向变换那一帧)。 */
  transition: string | undefined;
  /** 过渡变量所属的规格;流式补间为 null。 */
  spec: MotionSpec | null;
}

function SegmentBar({ segment, single, widthPercent, transform, transition, spec }: SegmentBarProps) {
  const tone = segment.tone ?? "accent";
  return (
    <span
      data-part="segment"
      data-tone={tone}
      title={segment.label}
      aria-label={single ? undefined : segment.label}
      className={widthPercent === null ? "absolute inset-y-0 left-0 block w-full origin-left" : "block h-full origin-left"}
      style={{
        width: widthPercent === null ? undefined : `${widthPercent}%`,
        backgroundColor: `rgb(var(${PROGRESS_TONE_VAR[tone]}))`,
        transform,
        transition,
        ...motionStyle(spec),
      }}
    />
  );
}

/**
 * 阈值线叠在轨道上(轨道是 progressbar,子节点对读屏是展示性的,线放在轨道外的同一定位框里)。
 * 线比轨道上下各高出 2px,带一圈纸色描边,压在任意色调的分段上都看得清。
 */
function MarkerLine({ marker, max, testId }: { marker: ProgressMarker; max: number; testId?: string }) {
  const tone = marker.tone ?? "neutral";
  return (
    <span
      data-part="progress-marker"
      data-tone={tone}
      role="img"
      aria-label={marker.label}
      title={marker.label}
      className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full"
      style={{ left: `${clampPercent(marker.value, max)}%`, backgroundColor: `rgb(var(${PROGRESS_TONE_VAR[tone]}))`, boxShadow: "0 0 0 1px rgb(var(--paper))" }}
      data-test-id={testId}
    />
  );
}

function trackAria(single: boolean, max: number, total: number, indeterminate: boolean) {
  if (!single) return { role: "group" };
  return { role: "progressbar", "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": indeterminate ? undefined : total };
}

/** 段的目标变换:首帧 scaleX(0);数值变化的那一帧是反向变换(按 key 取旧几何,见 progress-bar-flip.ts);其余恒等。 */
function segmentTransform(grown: boolean, from: SegmentFlip["from"], placed: FlipSegment | undefined): string {
  if (!grown) return "scaleX(0)";
  return from && placed ? flipTransform(from.get(placed.key), placed) : "scaleX(1)";
}

interface ProgressMotion {
  grown: boolean;
  flip: SegmentFlip;
  /** 过渡规格;null = 不带过渡(无动效,或反向变换那一帧)。 */
  spec: MotionSpec | null;
  /** 不含反向变换那一帧的规格(首次生长 enter 档 / 之后 state 档);柔光层的补间用它。 */
  rest: MotionSpec | null;
  /** state 档规格(退场层用)。 */
  stateSpec: MotionSpec | null;
  /** 仍在首次生长的规格下(带错峰延迟)。 */
  entering: boolean;
  /** 有动效(级别非 none 且系统未要求减少动态)。 */
  motionOn: boolean;
}

/**
 * 首次生长用 enter 档(带错峰);之后数值变化的补间用 state 档,补过一次后过渡规格即换成 state 档。
 * 流式补间(`stream`)不做首次生长与反向变换:每段是整轨宽叠放,CSS 过渡自己从当前画面位置接着走。
 */
function useProgressMotion(motion: MotionProp | undefined, placed: readonly FlipSegment[], track: RefObject<HTMLElement | null>, stream: boolean): ProgressMotion {
  const enterSpec = useMotion("enter", motion);
  const stateSpec = useMotion("state", motion);
  const first = useEntryOnce();
  const [mountedFirst] = useState(first);
  const growSpec = mountedFirst && !stream ? enterSpec : null;
  const grown = useGrown(growSpec !== null);
  const flip = useSegmentFlip(placed, stateSpec !== null && !stream, track, Math.round((stateSpec?.duration ?? 0) * 1000));
  const entering = growSpec !== null && !flip.tweened;
  const rest = entering ? growSpec : stateSpec;
  return { grown, flip, spec: flip.from ? null : rest, rest, stateSpec, entering, motionOn: stateSpec !== null };
}

/** 消失 / 缩到 0 的段的退场层:绝对定位在旧位置,过渡到 scaleX(0)(不参与布局,aria-hidden)。 */
function GhostSegment({ ghost, spec }: { ghost: FlipGhost; spec: MotionSpec | null }) {
  return (
    <span
      aria-hidden="true"
      data-part="segment-ghost"
      data-tone={ghost.tone}
      className="absolute inset-y-0 origin-left"
      style={{
        left: `${ghost.start}%`,
        width: `${ghost.width}%`,
        backgroundColor: `rgb(var(${PROGRESS_TONE_VAR[ghost.tone as ProgressTone] ?? PROGRESS_TONE_VAR.accent}))`,
        transform: ghost.collapsing ? "scaleX(0)" : "scaleX(1)",
        transition: ghost.collapsing && spec ? "transform var(--easy-motion-duration) var(--easy-motion-ease)" : undefined,
        ...motionStyle(spec),
      }}
    />
  );
}

interface TrackContentProps {
  segments: readonly ProgressSegment[];
  placed: readonly FlipSegment[];
  widths: readonly number[];
  motion: ProgressMotion;
  stream: boolean;
  single: boolean;
  percent: number;
  /** 总量已到满值。 */
  full: boolean;
  props: ProgressBarProps;
}

/** 流式补间的段几何:整轨宽叠放,按起点平移、按宽度缩放(CSS 过渡可被新值打断并从当前位置接着走)。 */
function streamTransform(placed: FlipSegment | undefined): string {
  if (!placed) return "scaleX(0)";
  const round = (value: number) => Math.round(value * 10000) / 10000;
  return `translateX(${round(placed.start)}%) scaleX(${round(placed.width / 100)})`;
}

function TrackSegments({ segments, placed, widths, motion, stream, single }: TrackContentProps) {
  const { grown, flip, spec, stateSpec, entering } = motion;
  return (
    <>
      {segments.map((s, i) => (
        <SegmentBar
          key={s.key ?? i}
          segment={s}
          single={single}
          widthPercent={stream ? null : (widths[i] ?? 0)}
          transform={stream ? streamTransform(placed[i]) : segmentTransform(grown, flip.from, placed[i])}
          transition={stream ? streamTransition(stateSpec !== null) : flowTransition(spec, entering ? motionDelayMs(spec, i) : 0)}
          spec={stream ? null : spec}
        />
      ))}
      {flip.ghosts.map((ghost) => (
        <GhostSegment key={`ghost-${ghost.key}`} ghost={ghost} spec={stateSpec} />
      ))}
    </>
  );
}

/** 运行中的柔光层:补间与已填部分同一套(流式用线性长补间,否则用首次生长 / state 档)。 */
function SheenLayer({ motion, stream, percent }: { motion: ProgressMotion; stream: boolean; percent: number }) {
  return (
    <ActiveSheen
      percent={percent}
      grown={stream || motion.grown}
      transition={stream ? streamTransition(true) : flowTransition(motion.rest)}
      spec={stream ? null : motion.rest}
    />
  );
}

/** 柔光只在运行中、未满值、有动效时画;不确定态由游动条表达进行中,不叠柔光。 */
function showsSheen({ props, full, motion }: TrackContentProps): boolean {
  return Boolean(props.active) && !props.indeterminate && !full && motion.motionOn;
}

/** 游动条:有动效时画;无动效时只在没有已填部分时停一段静态三分之一条(有已填就只画已填)。 */
function showsRunner({ props, motion, percent }: TrackContentProps): boolean {
  return Boolean(props.indeterminate) && (motion.motionOn || percent <= 0);
}

/** 轨道里的全部内容:各段、退场层、运行中的柔光、不确定态的游动条。 */
function TrackContent(content: TrackContentProps) {
  const { segments, motion, stream, percent } = content;
  return (
    <>
      <TrackSegments {...content} />
      {showsSheen(content) && <SheenLayer motion={motion} stream={stream} percent={percent} />}
      {showsRunner(content) && <IndeterminateRunner color={`rgb(var(${PROGRESS_TONE_VAR[segments[0]?.tone ?? "accent"]}))`} animated={motion.motionOn} />}
    </>
  );
}

/** 数值槽:`valueLabel` 优先,其次 `showPercent`(不确定态不显示)。 */
function useValueNode(props: ProgressBarProps, info: ProgressValueInfo): ReactNode {
  const locale = resolveUiLocale(undefined, useUiLocale());
  if (props.valueLabel !== undefined) return renderValueLabel(props.valueLabel, info);
  return props.showPercent && !props.indeterminate ? formatProgressPercent(info.percent, locale) : undefined;
}

/**
 * 进度条 / 堆叠条。首次出现时各段按 scaleX 从左向右错峰生长;
 * 之后数值变化时,各段(按 key 对应)用 state 档规格从旧几何补间到新几何(只动 transform:scaleX / translateX,布局立即到位),
 * 缩到 0 或被移除的段留一层退场层收起;`tween="stream"` 改为线性长补间(轮询数据);
 * `indeterminate` 画游动条,`active` 在已填部分上扫柔光;级别 none 或系统减少动态时静态呈现,数据刷新不重播生长。
 */
export function ProgressBar(props: ProgressBarProps) {
  const { segments, max, total } = normalize(props);
  const track = useRef<HTMLDivElement>(null);
  const widths = segments.map((s) => clampPercent(s.value, max));
  const placed = flipSegments(segments.map((s, i) => ({ key: String(s.key ?? `#${i}`), tone: s.tone ?? "accent", width: widths[i] ?? 0 })));
  const stream = props.tween === "stream";
  const motion = useProgressMotion(props.motion, placed, track, stream);
  const single = !props.segments;
  const percent = clampPercent(total, max);
  const valueNode = useValueNode(props, { value: total, max, percent });
  return (
    <div data-test-id={props.testId} data-part="progress" className={`flex flex-col gap-1 ${props.className ?? ""}`.trim()}>
      <ProgressHeader label={props.label} valueNode={valueNode} />
      <WithMarkers markers={props.markers} max={max} testId={props.testId}>
        <div
          ref={track}
          data-part="track"
          data-indeterminate={props.indeterminate ? "true" : undefined}
          {...trackAria(single, max, total, Boolean(props.indeterminate))}
          aria-label={props["aria-label"]}
          className={`relative flex w-full overflow-hidden rounded-full bg-ink/[0.06] ${TRACK_HEIGHT[props.size ?? "lg"]}`}
        >
          <TrackContent segments={segments} placed={placed} widths={widths} motion={motion} stream={stream} single={single} percent={percent} full={total >= max} props={props} />
        </div>
      </WithMarkers>
    </div>
  );
}

/** 有阈值线时给轨道套一层定位框;没有时原样返回轨道(旧宿主的 DOM 不变)。 */
function WithMarkers({ markers, max, testId, children }: { markers: readonly ProgressMarker[] | undefined; max: number; testId?: string; children: ReactNode }) {
  if (!markers || markers.length === 0) return <>{children}</>;
  return (
    <div data-part="progress-track-frame" className="relative">
      {children}
      {markers.map((marker, index) => (
        <MarkerLine key={marker.key ?? index} marker={marker} max={max} testId={testId ? `${testId}-marker-${marker.key ?? index}` : undefined} />
      ))}
    </div>
  );
}

export type StackBarProps = Omit<ProgressBarProps, "value" | "tone" | "segments"> & { segments: readonly ProgressSegment[] };

/** 堆叠条:`ProgressBar` 的分段写法。 */
export function StackBar(props: StackBarProps) {
  return <ProgressBar {...props} />;
}
