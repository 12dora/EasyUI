"use client";

import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";

import { useEntryOnce, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import type { ProgressTone } from "./progress-bar";

/**
 * 迷你折线(统计卡右下角的趋势)。
 *
 * 零依赖内联 SVG:单调三次曲线(Fritsch–Carlson 的等距版,不会在两点之间冲出数据范围),
 * 1.5px 描边,可选一层自上而下变淡的面积。挂载时用 `stroke-dashoffset` 过渡「画」出来
 * (`pathLength=1` 让 dash 与真实长度无关),时长取 enter 档;`motion="none"` / MotionPolicy none /
 * 系统减少动态直接静态显示。用 CSS transition 而非关键帧:不需要往 theme.css 加新类。
 */
/** `ProgressTone` 去掉 warning(折线只表达好 / 坏 / 中性 / 强调)。 */
export type SparklineTone = Exclude<ProgressTone, "warning">;

/** y 轴范围;某一端给 `undefined` 时那一端按数据自动取。 */
export type SparklineDomain = readonly [min: number | undefined, max: number | undefined];

export interface SparklineProps {
  /**
   * 按时间顺序的数值。x 位置按下标等距分布;`null` 与非有限值(NaN / Infinity,例如缺数据的那一期)
   * 保留它的位置,折线与面积在那里断开(`M … C … M …`),不会把前后两段硬连起来、也不会
   * 把后面的点往前挤;前后都是缺口的孤立点画成圆点。
   */
  values: readonly (number | null)[];
  /** 固定 y 轴范围(如完成率 `[0, 100]`、从 0 起 `[0, undefined]`);超出范围的值贴边画。缺省按数据最小 / 最大值。 */
  domain?: SparklineDomain;
  /** 没有任何有效值时代替图形显示的内容(占同样宽高);缺省渲染同尺寸的空 SVG,版面不跳。 */
  empty?: ReactNode;
  width?: number;
  height?: number;
  tone?: SparklineTone;
  /** 折线下方的柔和渐变面积。 */
  area?: boolean;
  /** 给了就是 `role="img"` 的可读图形(`empty` 外层同样带上);不给则视为装饰(`aria-hidden`)。 */
  "aria-label"?: string;
  /** enter 档动效覆盖(画线过渡);"none" 时静态显示。缺省跟随 MotionPolicy(减少动态总是优先)。 */
  motion?: MotionProp;
  className?: string;
  /** SVG(或 `empty` 外层)的 data-test-id。 */
  testId?: string;
}

const TONE_COLOR: Record<SparklineTone, string> = {
  neutral: "rgb(var(--ink-soft))",
  success: "rgb(var(--evergreen))",
  danger: "rgb(var(--signal))",
  accent: "rgb(var(--action))",
};

const STROKE_WIDTH = 1.5;
/** 孤点圆点半径:比描边粗一圈,一眼能看出是「只有这一期」。 */
const DOT_RADIUS = 1.75;
/** 留出描边的一半 + 圆角线帽,避免最高 / 最低点被 viewBox 削掉。 */
const PAD = 2;

export interface SparklinePoint {
  x: number;
  y: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function isValue(v: number | null): v is number {
  return v !== null && Number.isFinite(v);
}

/** y 范围:`domain` 给的端优先,另一端按有效值;没有有效值返回 null。 */
function resolveDomain(values: readonly (number | null)[], domain?: SparklineDomain): { min: number; max: number } | null {
  const finite = values.filter(isValue);
  if (finite.length === 0) return null;
  const min = domain?.[0] ?? Math.min(...finite);
  const max = domain?.[1] ?? Math.max(...finite);
  return { min: Math.min(min, max), max: Math.max(min, max) };
}

/**
 * 把数值切成若干段连续的有效点:x 按原始下标等距(缺口保留位置),y 按范围归一(超出范围贴边)。
 */
function toRuns(values: readonly (number | null)[], width: number, height: number, domain?: SparklineDomain): SparklinePoint[][] {
  const range = resolveDomain(values, domain);
  if (!range) return [];
  const span = range.max - range.min;
  const innerH = height - PAD * 2;
  const step = values.length > 1 ? (width - PAD * 2) / (values.length - 1) : 0;
  const yOf = (v: number) => {
    // 范围为 0(全部相等)时画在正中间的一条平线。
    if (span === 0) return height / 2;
    const t = Math.min(1, Math.max(0, (v - range.min) / span));
    return PAD + (1 - t) * innerH;
  };
  const runs: SparklinePoint[][] = [];
  let current: SparklinePoint[] = [];
  values.forEach((v, i) => {
    if (!isValue(v)) {
      if (current.length > 0) runs.push(current);
      current = [];
      return;
    }
    current.push({ x: r2(values.length > 1 ? PAD + i * step : width / 2), y: r2(yOf(v)) });
  });
  if (current.length > 0) runs.push(current);
  return runs;
}

export interface SparklineGeometry {
  /** 至少两点的段拼成的折线路径;每段各自起笔(`M`)。 */
  line: string;
  /** 至少两点的段闭合到底边的面积路径。 */
  area: string;
  /** 前后都是缺口的孤立点(圆心)。 */
  dots: SparklinePoint[];
}

/** 折线、面积与孤点。 */
export function sparklinePaths(values: readonly (number | null)[], width: number, height: number, domain?: SparklineDomain): SparklineGeometry {
  const runs = toRuns(values, width, height, domain);
  const segments = runs.filter((run) => run.length > 1);
  const line = segments.map((run) => sparklinePath(run)).join("");
  const area = segments.map((run) => `${sparklinePath(run)}L${run[run.length - 1].x},${height}L${run[0].x},${height}Z`).join("");
  const dots = runs.filter((run) => run.length === 1).map((run) => run[0]);
  return { line, area, dots };
}

/** 等距点的单调切线:相邻斜率同号取调和平均,否则为 0(极值点处切线水平)。 */
function tangents(points: readonly SparklinePoint[]): number[] {
  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x || 1));
  return points.map((_, i) => {
    if (i === 0) return slopes[0] ?? 0;
    if (i === points.length - 1) return slopes[i - 1];
    const a = slopes[i - 1];
    const b = slopes[i];
    return a * b <= 0 ? 0 : 2 / (1 / a + 1 / b);
  });
}

/** 一段连续点的单调三次贝塞尔路径;不足两点返回空串(孤点由 `sparklinePaths().dots` 画成圆点)。 */
export function sparklinePath(points: readonly SparklinePoint[]): string {
  if (points.length < 2) return "";
  const m = tangents(points);
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const h = (p1.x - p0.x) / 3;
    d += `C${r2(p0.x + h)},${r2(p0.y + m[i - 1] * h)},${r2(p1.x - h)},${r2(p1.y - m[i] * h)},${p1.x},${p1.y}`;
  }
  return d;
}

/** 挂载后的下一帧切到「已画出」,让 stroke-dashoffset 的过渡真正发生。 */
function useDrawn(enabled: boolean): boolean {
  const [drawn, setDrawn] = useState(!enabled);
  useEffect(() => {
    if (!enabled) {
      setDrawn(true);
      return;
    }
    const frame = window.requestAnimationFrame(() => setDrawn(true));
    return () => window.cancelAnimationFrame(frame);
  }, [enabled]);
  return drawn;
}

/** 画线过渡:线条 dashoffset 1 → 0(enter 档两倍时长),面积与圆点稍后淡入;无动效不挂任何过渡。 */
function drawStyles(spec: MotionSpec | null, drawn: boolean): { line?: CSSProperties; fade?: CSSProperties } {
  if (!spec) return {};
  const ease = `cubic-bezier(${spec.ease.join(",")})`;
  return {
    line: {
      strokeDasharray: 1,
      strokeDashoffset: drawn ? 0 : 1,
      transition: `stroke-dashoffset ${r2(spec.duration * 2)}s ${ease}`,
    },
    fade: {
      opacity: drawn ? 1 : 0,
      transition: `opacity ${spec.duration}s ${ease} ${r2(spec.duration / 2)}s`,
    },
  };
}

/** 可读性属性:给了 aria-label 是 `role="img"`,否则整张图对读屏隐藏。 */
function a11yProps(label?: string) {
  return label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const };
}

interface SparklineAreaProps {
  d: string;
  color: string;
  gradientId: string;
  style?: CSSProperties;
}

/** 折线下方的渐变面积。 */
function SparklineArea({ d, color, gradientId, style }: SparklineAreaProps) {
  return (
    <>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.18} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={d} fill={`url(#${gradientId})`} stroke="none" style={style} data-part="area" />
    </>
  );
}

interface SparklineMarksProps {
  geometry: SparklineGeometry;
  color: string;
  area: boolean;
  gradientId: string;
  styles: ReturnType<typeof drawStyles>;
}

/** 面积、折线与孤点。 */
function SparklineMarks({ geometry, color, area, gradientId, styles }: SparklineMarksProps) {
  return (
    <>
      {area && geometry.area ? <SparklineArea d={geometry.area} color={color} gradientId={gradientId} style={styles.fade} /> : null}
      {geometry.line ? (
        <path
          d={geometry.line}
          fill="none"
          stroke={color}
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          style={styles.line}
          data-part="line"
        />
      ) : null}
      {geometry.dots.map((dot) => (
        <circle key={dot.x} cx={dot.x} cy={dot.y} r={DOT_RADIUS} fill={color} stroke="none" style={styles.fade} data-part="dot" />
      ))}
    </>
  );
}

export function Sparkline({
  values,
  domain,
  empty,
  width = 96,
  height = 28,
  tone = "neutral",
  area = false,
  "aria-label": ariaLabel,
  motion,
  className = "",
  testId,
}: SparklineProps) {
  const spec = useMotion("enter", motion);
  // 画线只在首次出现时播;`MotionEntryScope entry={false}` 之下(同分区切页签重挂)直接画好。挂载时锁定。
  const entryOnce = useEntryOnce();
  const [entry] = useState(entryOnce);
  const drawn = useDrawn(spec !== null && entry);
  const gradientId = `easy-spark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const geometry = sparklinePaths(values, width, height, domain);
  const blank = !geometry.line && geometry.dots.length === 0;
  if (blank && empty !== undefined) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center ${className}`.trim()}
        style={{ width, height }}
        data-part="sparkline-empty"
        data-test-id={testId}
        {...a11yProps(ariaLabel)}
      >
        {empty}
      </span>
    );
  }
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`block shrink-0 overflow-visible ${className}`.trim()}
      {...a11yProps(ariaLabel)}
      focusable="false"
      data-test-id={testId}
      data-tone={tone}
    >
      <SparklineMarks geometry={geometry} color={TONE_COLOR[tone]} area={area} gradientId={gradientId} styles={drawStyles(spec, drawn)} />
    </svg>
  );
}
