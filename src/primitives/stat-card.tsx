"use client";

import type { UiLocale } from "../label-locale";
import { isValidElement, useId, useState, type KeyboardEvent, type ReactNode } from "react";

import { roundDecimal } from "../decimal-round";
import { clampDecimals, formatPercent } from "../format";
import { renderRouterLink, type RouterLinkBehavior, type RouterLinkRenderBehavior } from "../router";
import { pickLinkBehavior } from "../router/router";
import type { MotionProp } from "../motion-policy";
import { isActivationKey } from "./activation-key";
import { AnimatedNumber } from "./animated-number";
import { AsyncStateTransition } from "./async-state-transition";
import { ProgressBar, type ProgressTone } from "./progress-bar";
import { useDefaultLabels } from "../use-default-labels";
import { DELTA_LABEL_CATALOG, type DeltaLabels } from "./delta-labels";
import { hasContent } from "./has-content";
import { Sparkline, type SparklineTone } from "./sparkline";
import { TruncatedText, TruncationPopover, TRUNCATION_FOCUS_CLASS, truncationTriggerProps, useTruncated, useTruncationTooltip } from "./truncated-text";

/* ===== Delta —— 涨跌幅小胶囊 ===== */

// 方向说明的默认文案住在纯数据的 `delta-labels.ts`(服务端也可 import),这里按原名再导出。
export { DELTA_LABEL_CATALOG, type DeltaLabels } from "./delta-labels";

export interface DeltaProps {
  /** 比值:`0.052` = +5.2%。 */
  value: number;
  /**
   * 读屏用的方向说明,放在数字前面;缺省取 `DELTA_LABEL_CATALOG`(「上升」「下降」「持平」),逐键覆盖。
   * 给了 `caption` 时基准已被念出,这里只写方向,避免重复;某个方向传 `""` 则只念数字。
   */
  labels?: Partial<DeltaLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 越低越好的指标(逾期、退货率):下降算好、上升算坏。 */
  invert?: boolean;
  /** 百分比小数位,默认 1。 */
  decimals?: number;
  /**
   * 必填:可见的对比基准,如「较上月」「较上季同期」。渲染在百分比胶囊之前(同一行,12px,ink-faint)——
   * 一个孤零零的 `+5.2%` 不说明比的是什么(UI-RULES §3;lint `easy-ui/badge-usage` 的 deltaBare 查缺这一项)。
   * `className` / `testId` 仍挂在胶囊上,外层只是排版容器。
   */
  caption: NonNullable<ReactNode>;
  className?: string;
  testId?: string;
}

type Direction = "up" | "down" | "flat";

/** 方向字形用 8px 内联 SVG(文字字形受 12px 字号下限约束,显得过大)。 */
const DELTA_GLYPH_PATH: Record<Direction, string> = { up: "M4 1L7.5 7H0.5Z", down: "M4 7L0.5 1H7.5Z", flat: "M1 3.25H7V4.75H1Z" };

function DeltaGlyph({ direction }: { direction: Direction }) {
  return (
    <svg width={8} height={8} viewBox="0 0 8 8" aria-hidden="true" focusable="false" className="shrink-0" data-part="glyph" data-glyph={direction}>
      <path d={DELTA_GLYPH_PATH[direction]} fill="currentColor" />
    </svg>
  );
}

const DELTA_TONE = {
  good: "bg-evergreen-soft text-evergreen-ink",
  bad: "bg-signal-soft text-signal-ink",
  flat: "bg-[rgb(var(--ink)/0.05)] text-ink-soft",
} as const;

function deltaDirection(value: number, decimals: number): Direction {
  // 舍入后为 0 的变化(0.0004 → 0.0%)按持平处理,避免「▲ 0.0%」。
  const rounded = roundDecimal(value, clampDecimals(decimals), 2);
  if (rounded > 0) return "up";
  if (rounded < 0) return "down";
  return "flat";
}

function deltaTone(direction: Direction, invert: boolean): keyof typeof DELTA_TONE {
  if (direction === "flat") return "flat";
  return (direction === "up") !== invert ? "good" : "bad";
}

/**
 * 涨跌幅:▲ / ▼ 字形 + 带符号的百分数(`+5.2%` / `−3.0%`)。好坏用颜色区分,但方向
 * 永远由字形和符号表达 —— 颜色不是唯一信号。`caption`(对比基准)必填,显示在胶囊前。
 */
export function Delta({ caption, ...props }: DeltaProps) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="text-caption text-ink-faint" data-part="caption">
        {caption}
      </span>
      <DeltaPill {...props} />
    </span>
  );
}

function DeltaPill({ value, labels, locale, invert = false, decimals = 1, className = "", testId }: Omit<DeltaProps, "caption">) {
  const direction = deltaDirection(value, decimals);
  const tone = deltaTone(direction, invert);
  const label = useDefaultLabels(DELTA_LABEL_CATALOG, labels, locale)[direction];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-px text-caption font-medium leading-5 tabular-nums ${DELTA_TONE[tone]} ${className}`.trim()}
      data-test-id={testId}
      data-direction={direction}
      data-tone={tone}
    >
      <DeltaGlyph direction={direction} />
      {label ? <span className="sr-only">{label} </span> : null}
      <span>{formatPercent(value, { decimals, signed: true })}</span>
    </span>
  );
}

/* ===== StatCard —— 单指标卡片 ===== */

export type StatCardTone = "default" | "attention" | "positive";
/** `metric` = 数字指标(26px 等宽、永不换行);`text` = 名称类文本(16px,超长单行省略)。 */
export type StatCardValueVariant = "metric" | "text";

/** 进度槽的对象写法:渲染库 `ProgressBar`(sm 轨道,无标题 / 数值行);`aria-label` 必填。 */
export interface StatCardProgress {
  value: number;
  /** 满值,默认 100。 */
  max?: number;
  /** 色调,默认 accent。 */
  tone?: ProgressTone;
  "aria-label": string;
}

/** 自定义 `renderLink` 的参数;链接行为字段(`prefetch` / `scroll` / `replace` / `target` / `rel`)给了才出现。 */
export interface StatCardLinkArgs extends RouterLinkRenderBehavior {
  href: string;
  className: string;
  children: ReactNode;
  ariaLabel?: string;
}

/** 卡片链接可带链接行为字段(`prefetch` / `scroll` / `replace` / `target` / `rel`),省略按宿主路由缺省。 */
export interface StatCardProps extends RouterLinkBehavior {
  label: ReactNode;
  /** 数字会走 `AnimatedNumber` 滚动;其余 ReactNode 原样显示。 */
  value: ReactNode | number;
  /**
   * 数值的排版:缺省 `"metric"`(26px 半粗等宽数字,不换行);部门 / 客户名这类文本值用 `"text"` ——
   * 16px 无衬线半粗,超长单行省略,真被截断时悬停 / 聚焦显示全文(`TruncatedText`)。不按值类型自动判断(「1.2%」仍是指标)。
   */
  valueVariant?: StatCardValueVariant;
  /** 数字值的格式化(如 `(n) => formatMoney(n, { compact: true })`)。 */
  format?: (n: number) => string;
  /** 数字后的单位(13px)。 */
  unit?: ReactNode;
  /**
   * 数据范围 / 期间说明(「近 30 天」「8 条」「2026年第3季度」):**标题行右侧**,与标签同一行,12px 弱化色。
   * 永远单行、不折到标签下面(折行会把同一行卡片的数值线错开):放不下时说明先省略(最窄留 3em),之后才轮到标签省略;
   * 真被截断时悬停 / 聚焦显示全文。只写范围 / 期间;对比类文字(「本年 ¥1.2亿 · 同比 +10.0%」)用 `footnote`。
   */
  hint?: ReactNode;
  /**
   * 页脚带里的对比 / 补充文字(「本年 ¥1.2亿 · 同比 +10.0%」「目标 20」):排在涨跌之后,单行,放不下省略。
   * 0.50 之前这类文字写在 `hint`;`hint` 现在只放数据范围,显示在标题行。
   */
  footnote?: ReactNode;
  /**
   * 数值与页脚之间的整宽进度行(`data-part="stat-progress"`):对象写法渲染 4px 轨道,ReactNode 原样放入。
   * 百分比文字写在 `footnote`。不给则不占位;同一行混排有 / 无进度的卡,数值与页脚仍对齐。
   */
  progress?: ReactNode | StatCardProgress;
  /** 通常是 `<Delta />`:页脚带左侧,不被压缩;`footnote` 跟在它后面。 */
  delta?: ReactNode;
  /**
   * 趋势数据,页脚带右下角画一条 `Sparkline`(`null` = 缺数据的一期,折线在那里断开);
   * 页脚放不下整条折线(96px)时自动隐藏,不压住涨跌与对比文字。
   */
  trend?: readonly (number | null)[];
  trendTone?: SparklineTone;
  /** 趋势图的读屏说明;不给则趋势视为装饰。 */
  trendLabel?: string;
  /** 标签前的小图标,放在 28px 的淡色圆里。 */
  icon?: ReactNode;
  /** 给了整张卡就是链接。默认 `RouterLink`(EasyRouterProvider);`renderLink` 单独覆盖。 */
  href?: string;
  renderLink?: (args: StatCardLinkArgs) => ReactNode;
  /** 没有 href 时整张卡作为按钮(Enter / Space 触发)。 */
  onClick?: () => void;
  /** `attention` = 左侧 3px 琥珀线(待处理);`positive` = 常青线。数字颜色不变。 */
  tone?: StatCardTone;
  loading?: boolean;
  /**
   * 入场动效覆盖(enter 类,传给数字滚动 `AnimatedNumber` 与趋势图的画线):"none" 关闭,"subtle" 减弱,或预设名 / 局部 spec;
   * 缺省跟随 MotionPolicy。数字只在首次出现时滚,刷新直接显示新值。
   */
  motion?: MotionProp;
  testId?: string;
  /** 链接 / 按钮的可读名称;静态卡片上作为 `role="group"` 的名称。 */
  "aria-label"?: string;
  className?: string;
}

const TONE_BAR: Record<StatCardTone, string | null> = {
  default: null,
  attention: "bg-[rgb(var(--status-pending))]",
  positive: "bg-[rgb(var(--evergreen))]",
};

const ICON_TINT: Record<StatCardTone, string> = {
  default: "bg-action-soft text-action-ink",
  attention: "bg-status-pending-soft text-[rgb(var(--status-pending-ink))]",
  positive: "bg-evergreen-soft text-evergreen-ink",
};

// 表层是 h-full 的纵向 flex,槽间距 = `--ui-gap-sm`(随「行距」:紧凑 / 适中 4、宽松 8),页脚不带内边距,28px 带高就是内容高。
// 标题行(标签 + 右侧数据范围说明)/ 数值 / 页脚三个槽各有固定最小高度,数值紧跟标题行。页脚带只装涨跌、对比文字、趋势图:
// 有内容的卡渲染 28px 带;没有内容的卡渲染一条默认 `display:none` 的空带,所在 StatGrid 里只要有一张卡有页脚内容,
// 网格就把空带显示出来(见 stat-grid.tsx)—— 同一行的卡自然等高,不靠拉伸去补高度差;整组都没有页脚内容就都没有带。
// 个别卡更高(带进度行)时页脚 `mt-auto` 贴底,整行页脚仍在同一条水平线上。
const SURFACE =
  "paper-card relative flex h-full flex-col gap-[var(--ui-gap-sm,4px)] overflow-hidden rounded-[var(--radius-surface,0.5rem)] p-[var(--ui-card-pad,16px)] " +
  "transition-[box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out-paper)]";
const SURFACE_INTERACTIVE =
  "group-hover:[box-shadow:var(--shadow-raised,0_6px_16px_-4px_rgb(15_23_42/0.10),0_2px_4px_-2px_rgb(15_23_42/0.06))]";
// 悬停上浮 2px 挂在外层可交互元素上;reduced motion 不位移。焦点环用 outline(paper-card
// 的 box-shadow 会盖掉 ring 系列工具类)。
const INTERACTIVE_WRAPPER =
  "group block h-full rounded-[var(--radius-surface,0.5rem)] text-left cursor-pointer " +
  "transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] " +
  "hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))] outline-none";

// 数值永不换行:「1,234.5万」从中间断开、单位「元」孤零零挂在第二行,会让同一行的卡高低不齐。
// 数值层是一个尺寸容器(`stat-value`),窄于 12rem(手机两列网格里卡宽约 165px)时主数字
// 从 text-stat(26px)降到 text-page-title(22px),单位 `shrink-0` 始终与数字同一行。
// 行高只取字号档 token(`text-stat` 带的 32px):不写 `leading-tight`(26 × 1.25 = 32.5px 的小数行高),
// 窄卡降字号时也不改行高 —— 数值层恒为 32px,与加载占位同高,数据到达不跳。
const VALUE_NUMBER = "text-stat @max-[12rem]/stat-value:text-page-title font-semibold text-ink tabular-nums";
// 文本值(部门、客户名):16px 无衬线,行高 28px(窄屏 24px,仍在 32px 数值层内),超长单行省略(`TruncatedText`)。
const VALUE_TEXT = "font-sans text-section-title leading-7 max-md:leading-6 font-semibold text-ink";
/** 数值层高度 = text-stat 的行高(32px);加载占位与数值层共用。 */
const VALUE_HEIGHT = "min-h-8";

type StatValueProps = Pick<StatCardProps, "value" | "format" | "unit" | "motion" | "valueVariant">;

// 数值行 `min-w-0` 可被卡宽压缩:文本值在内层省略;指标值仍不换行(超宽由卡片 overflow-hidden 兜底)。
function StatValue({ value, format, unit, motion, valueVariant = "metric" }: StatValueProps) {
  const text = valueVariant === "text";
  return (
    <span className="inline-flex min-w-0 max-w-full items-baseline gap-1 whitespace-nowrap" data-part="value-line">
      {text ? (
        <TruncatedText className={VALUE_TEXT} data-part="value-number" data-variant={valueVariant}>
          {value}
        </TruncatedText>
      ) : (
        <span className={VALUE_NUMBER} data-part="value-number" data-variant={valueVariant}>
          {typeof value === "number" ? <AnimatedNumber value={value} format={format} motion={motion} /> : value}
        </span>
      )}
      {unit ? <span className="shrink-0 text-body text-ink-soft">{unit}</span> : null}
    </span>
  );
}

function Shimmer({ className }: { className: string }) {
  return <span className={`block rounded-[var(--radius-control)] animate-shimmer ${className}`} aria-hidden="true" />;
}

// 页脚是贴底的 28px 单行带(`mt-auto min-h-7 shrink-0 items-center`,不随卡片拉伸变高):涨跌(不压缩)→ 对比文字(省略)→ 趋势图(靠右)。
// 有趋势图的卡与只有涨跌 / 对比文字的卡并排时,带高一致,基准文字落在同一条水平线上。
const FOOTER_BAND = "mt-auto min-h-7 shrink-0 items-center gap-2 whitespace-nowrap text-caption text-ink-faint";

function StatFooter({ footnote, delta, trend, trendTone, trendLabel, loading, motion }: StatCardProps) {
  const hasNote = hasContent(footnote);
  const points = trend && trend.length > 1 ? trend : null;
  const filled = hasNote || hasContent(delta) || points !== null;
  // 空带默认不显示(`hidden`):单独摆放的卡、整组都没有页脚内容的网格不留空白;StatGrid 里有别的卡带页脚时由网格显示它(等高)。
  if (!filled) return <div className={`${FOOTER_BAND} hidden`} data-part="footer" data-stat-footer="empty" aria-hidden="true" />;
  if (loading) {
    return (
      <div className={`${FOOTER_BAND} flex`} data-part="footer" data-stat-footer="filled">
        <Shimmer className="h-3 w-24" />
      </div>
    );
  }
  // 一行不换行、互不叠压:涨跌 `shrink-0` 保住自己的宽度;趋势图列 `ml-auto` 靠右,theme.css 里收缩权重极大(`flex: 0 100 6rem`),
  // 页脚挤时先让位,窄于 96px 画不下整条折线时它这个尺寸容器把折线藏掉;对比文字拿剩下的宽度,放不下省略。
  return (
    <div className={`${FOOTER_BAND} flex`} data-part="footer" data-stat-footer="filled">
      {hasContent(delta) ? (
        <span className="inline-flex shrink-0 items-center" data-part="footer-start">
          {delta}
        </span>
      ) : null}
      {hasNote ? (
        <span className="min-w-0 truncate" data-part="footnote">
          {footnote}
        </span>
      ) : null}
      {points ? (
        <span className="easy-stat-trend ml-auto h-7 min-w-0" data-part="trend">
          <Sparkline values={points} tone={trendTone} aria-label={trendLabel} motion={motion} area />
        </span>
      ) : null}
    </div>
  );
}

function isProgressObject(progress: StatCardProps["progress"]): progress is StatCardProgress {
  return typeof progress === "object" && progress !== null && !isValidElement(progress) && "value" in progress;
}

// 进度行在数值与页脚之间,`min-h-2` 让加载骨架与 4px 轨道同高(8px 带),数据到达不跳;
// 没给 `progress` 的卡不渲染这一行,页脚 `mt-auto` 仍贴底,同行卡的数值与页脚照旧对齐(多出的高度落在数值与页脚之间)。
function StatProgress({ progress, loading, testId }: Pick<StatCardProps, "progress" | "loading" | "testId">) {
  if (progress == null || progress === false) return null;
  let content: ReactNode = progress as ReactNode;
  if (loading) content = <Shimmer className="h-1 w-full" />;
  else if (isProgressObject(progress)) {
    content = <ProgressBar value={progress.value} max={progress.max} tone={progress.tone} size="sm" aria-label={progress["aria-label"]} className="w-full" />;
  }
  return (
    <div className="flex min-h-2 w-full min-w-0 shrink-0 items-center" data-part="stat-progress" data-test-id={testId ? `${testId}-progress` : undefined}>
      {content}
    </div>
  );
}

// 数据范围 / 精确值说明:标题行右侧(`ml-auto`),12px 等宽数字弱化色。收缩权重 999:行里放不下时它先省略,最窄留 3em(两个字 + 省略号),
// 之后才轮到标签(权重 1)省略。永不折行 —— 标题行恒为 28px 一行,同一行卡片的数值线不会被某张卡的折行错开。
const HINT_CLASS = "block ml-auto min-w-[3em] shrink-[999] truncate text-right text-caption tabular-nums text-ink-faint";
const LABEL_TEXT_CLASS = "block min-w-0 truncate";

interface StatLabelProps {
  label: ReactNode;
  icon?: ReactNode;
  tone: StatCardTone;
  hint?: ReactNode;
  /** 可点卡片:标题行不进 Tab 序列,全文浮层跟随卡片本身的悬停 / 聚焦。 */
  interactive: boolean;
  testId?: string;
}

/**
 * 标题行:标签只占一行(超长省略)——换成两行会把同一行卡片的数值线错开;数据范围说明(`hint`)在同一行右侧。
 * 加载中不显示说明(「8 条」这类说明来自数据),行高不变,数据到达不跳。
 * 全文浮层**整行只有一个**(标题行是唯一的浮层持有者):标签或说明任一被截断时,悬停 / 聚焦显示「标签 · 说明」全文 ——
 * 两段各出一个浮层会叠在同一个锚点上。静态卡片里截断时标题行自己可聚焦(一个 Tab 停顿);可点卡片(`href` / `onClick`)里
 * 标题行不进 Tab 序列(整张卡只有卡片这一个停顿,文字上按 Enter / 空格也不会冒泡成卡片激活),浮层由卡片的悬停 / 聚焦开合。
 */
function StatLabel({ label, icon, tone, hint, interactive, testId }: StatLabelProps) {
  const [row, setRow] = useState<HTMLDivElement | null>(null);
  const [labelNode, setLabelNode] = useState<HTMLSpanElement | null>(null);
  const [hintNode, setHintNode] = useState<HTMLSpanElement | null>(null);
  const withHint = hasContent(hint);
  const labelCut = useTruncated(labelNode, label);
  // 说明被拿掉(或加载中不渲染)后节点已卸载,useTruncated 留着上一次的结果:没有说明就不算它截断,免得留下多余的浮层 / Tab 停顿。
  const hintCut = useTruncated(hintNode, hint) && withHint;
  const truncated = labelCut || hintCut;
  const focusable = !interactive;
  const tooltip = useTruncationTooltip(row, truncated, focusable);
  const rowId = useId();
  return (
    <>
      <div
        id={rowId}
        ref={setRow}
        className={`flex min-h-7 items-center gap-2 text-body text-ink-soft${truncated && focusable ? ` ${TRUNCATION_FOCUS_CLASS}` : ""}`}
        data-part="label"
        {...truncationTriggerProps(focusable, truncated, {}, tooltip, rowId)}
      >
        {icon ? (
          <span className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full ${ICON_TINT[tone]}`} aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <span ref={setLabelNode} className={LABEL_TEXT_CLASS} data-part="label-text">
          {label}
        </span>
        {withHint ? (
          <span ref={setHintNode} className={HINT_CLASS} data-part="hint">
            {hint}
          </span>
        ) : null}
      </div>
      <TruncationPopover tooltip={tooltip} testId={testId ? `${testId}-label-tooltip` : undefined}>
        {label}
        {withHint ? <> · {hint}</> : null}
      </TruncationPopover>
    </>
  );
}

/** 卡片表层的 class 与语义属性:可交互卡加悬停阴影;静态卡给了 aria-label 时是命名分组。 */
function surfaceProps(props: StatCardProps, tone: StatCardTone) {
  const interactive = Boolean(props.href || props.onClick);
  const name = props["aria-label"];
  const group = !interactive && name ? { role: "group", "aria-label": name } : {};
  return {
    className: `${SURFACE} ${interactive ? SURFACE_INTERACTIVE : ""} ${props.className ?? ""}`.trim(),
    "data-test-id": props.testId,
    // 对齐巡检(stat-value-height)按它认 StatCard,不再靠「data-tone 里的 label + value」猜。
    "data-part": "stat-card",
    "data-tone": tone,
    "aria-busy": props.loading || undefined,
    ...group,
  };
}

function StatCardBody(props: StatCardProps) {
  const { label, icon, tone = "default", loading, testId } = props;
  const bar = TONE_BAR[tone];
  return (
    <div {...surfaceProps(props, tone)}>
      {bar ? <span className={`absolute inset-y-0 left-0 w-0.75 ${bar}`} aria-hidden="true" data-part="tone-bar" /> : null}
      <StatLabel label={label} icon={icon} tone={tone} hint={loading ? undefined : props.hint} interactive={Boolean(props.href || props.onClick)} testId={testId} />
      {/* 测试 id 挂在这个静止的 div 上,不在交叉淡入那一层(淡入层会短暂 opacity: 0)。 */}
      <div className={`@container/stat-value min-w-0 ${VALUE_HEIGHT}`} data-part="value" data-test-id={testId ? `${testId}-value` : undefined}>
        <AsyncStateTransition
          state={loading ? "loading" : "ready"}
          className="min-w-0 max-w-full"
          loading={<Shimmer className="h-8 w-20" />}
          ready={<StatValue value={props.value} format={props.format} unit={props.unit} motion={props.motion} valueVariant={props.valueVariant} />}
        />
      </div>
      <StatProgress progress={props.progress} loading={loading} testId={testId} />
      <StatFooter {...props} />
    </div>
  );
}

function activateOnKey(onClick: () => void) {
  return (event: KeyboardEvent<HTMLDivElement>) => {
    if (!isActivationKey(event.key)) return;
    event.preventDefault();
    onClick();
  };
}

/**
 * 统计卡:工作台 / 统计面板的单指标卡片。
 *
 * 主数字 26px(窄卡 20px)半粗等宽、永不换行,数字值自动滚动(名称类文本值用 `valueVariant="text"`,16px 单行省略);强调只用左侧一条细线,不给底色 —— 一屏摆一排卡,
 * 任何填充都会先于数字抢走注意力。可点击的卡悬停上浮 2px + 阴影加深,键盘焦点有清晰的环。
 */
export function StatCard(props: StatCardProps) {
  const { href, renderLink, onClick } = props;
  const ariaLabel = props["aria-label"];
  const body = <StatCardBody {...props} />;
  if (href) {
    const args: StatCardLinkArgs = { ...pickLinkBehavior(props), href, className: INTERACTIVE_WRAPPER, children: body, ariaLabel };
    if (renderLink) return <>{renderLink(args)}</>;
    return renderRouterLink(args);
  }
  if (onClick) {
    return (
      <div role="button" tabIndex={0} className={INTERACTIVE_WRAPPER} aria-label={ariaLabel} onClick={onClick} onKeyDown={activateOnKey(onClick)}>
        {body}
      </div>
    );
  }
  return body;
}
