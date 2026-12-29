"use client";

import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from "react";

import { useMotion, type MotionProp } from "../motion-policy";
import { useDelayedFlag } from "./use-delayed-flag";

/** 变淡深浅:default 0.6 / strong 0.5(大块表格,旧数据更明显地退后)/ light 0.75(小卡片、频繁轮询)。 */
export type KeepPreviousFrameDim = "default" | "strong" | "light";

export interface KeepPreviousFrameProps {
  /** 新数据加载中:保留上一帧内容但整体变淡、不可交互。 */
  stale: boolean;
  children: ReactNode;
  className?: string;
  testId?: string;
  /**
   * stale 期间框内控件的交互策略,默认 `"block"`:指针与键盘激活(点击、Enter / Space)都被拦掉,焦点原地不动。
   * `"allow"` = 旧行为:只挡指针,键盘仍可激活框内控件(宿主确实需要在刷新时继续键盘操作时才用)。
   */
  interaction?: "block" | "allow";
  /** 变淡深浅,默认 `"default"`(60% 不透明度)。 */
  dim?: KeepPreviousFrameDim;
  /** 变淡 / 变亮过渡(state 类,默认 160ms):"none" 关闭,或预设名 / 局部 spec;缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  /**
   * stale 持续多少毫秒后才变淡,默认 0。快速返回的刷新(< delayMs)不闪一下;交互拦截不等待,从 stale 起立即生效。
   * 变亮(stale 结束)永远立即开始。
   */
  delayMs?: number;
}

// 完整字面量,保证 Tailwind 扫描得到。
const DIM_CLASS: Record<KeepPreviousFrameDim, string> = {
  default: "opacity-60",
  strong: "opacity-50",
  light: "opacity-75",
};

const TRANSITION_CLASS = "transition-opacity duration-[var(--duration-fast)] ease-[var(--ease-out-paper)]";

function frameClassName(parts: { transition: string; dimClass: string; stale: boolean; className: string }): string | undefined {
  const joined = `${parts.transition} ${parts.dimClass} ${parts.stale ? "pointer-events-none" : ""} ${parts.className}`;
  return joined.replace(/\s+/g, " ").trim() || undefined;
}

const IDLE_ATTRIBUTES = {};
const STALE_ATTRIBUTES = { "aria-busy": true, "data-stale": "true" } as const;
const STALE_BLOCKING_ATTRIBUTES = {
  ...STALE_ATTRIBUTES,
  onClickCapture: blockClick,
  onKeyDownCapture: blockActivationKey,
  onKeyUpCapture: blockActivationKey,
} as const;

/** stale 时的忙碌标记与(默认)捕获阶段拦截;非 stale 时一个都不出现。常量对象:每次渲染不新建。 */
function staleAttributes(stale: boolean, interaction: "block" | "allow") {
  if (!stale) return IDLE_ATTRIBUTES;
  return interaction === "block" ? STALE_BLOCKING_ATTRIBUTES : STALE_ATTRIBUTES;
}

/** 过渡:state 规格;局部 spec 对象改时长 / 曲线(内联),级别名走令牌(subtle 由 CSS 缩放);null 不挂过渡。 */
function useFrameTransition(motion: MotionProp | undefined): { className: string; style: CSSProperties | undefined } {
  const spec = useMotion("state", motion);
  if (spec === null) return { className: "", style: undefined };
  if (typeof motion !== "object") return { className: TRANSITION_CLASS, style: undefined };
  return {
    className: TRANSITION_CLASS,
    style: { transitionDuration: `${spec.duration}s`, transitionTimingFunction: `cubic-bezier(${spec.ease.join(", ")})` },
  };
}

/** 键盘能「激活」的元素:按钮、链接、复选/单选/按钮型 input、select、summary 及常见 ARIA 角色。文本框不在内(打字不算激活)。 */
const ACTIVATABLE_SELECTOR = [
  "a[href]",
  "button",
  "summary",
  "select",
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="file"]',
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="tab"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="option"]',
  '[role="treeitem"]',
].join(",");

/**
 * 事件真的发生在框自己的 DOM 里才拦。React 事件会沿组件树穿过 portal,下拉、弹窗、Popconfirm、
 * Select 浮层的事件也会冒到这里,但它们的 DOM 在框外、从没被 `pointer-events-none` 盖住,必须放行。
 */
function insideFrame(event: { currentTarget: HTMLElement; target: EventTarget }): boolean {
  return event.currentTarget.contains(event.target as Node | null);
}

/**
 * 吞掉事件:`preventDefault` 挡默认行为,`stopPropagation` 让框内控件自己的 React 处理函数不再触发
 * (只靠 preventDefault 挡不住 onClick / onKeyDown)。
 */
function swallow(event: { preventDefault(): void; stopPropagation(): void }): void {
  event.preventDefault();
  event.stopPropagation();
}

/** 捕获阶段吞掉点击(含键盘激活按钮 / 隐式提交合成出来的 click);不碰焦点。 */
function blockClick(event: MouseEvent<HTMLElement>): void {
  if (insideFrame(event)) swallow(event);
}

/** Enter / Space 落在框内可激活元素上才拦;Tab、方向键、文本框里打字都放行,焦点照常移动。 */
function blockActivationKey(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== "Enter" && event.key !== " " && event.key !== "Spacebar") return;
  if (!insideFrame(event)) return;
  if ((event.target as Element).closest?.(ACTIVATABLE_SELECTOR)) swallow(event);
}

/**
 * 「保留上一帧」容器:筛选/翻页重新请求时不闪成骨架屏,而是把旧内容压到 60% 不透明度并挡住交互。
 *
 * - 始终渲染同一个 wrapper div,stale 切换只改 class/属性,子树不会重新挂载(滚动位置、输入状态都保留)。
 * - 刻意不用 `inert`:它会让当前焦点元素失焦(例如刚点过的分页按钮),每次翻页都丢焦点,
 *   还会把内容从无障碍树摘掉。所以改用「挡事件、不动焦点」:指针靠 `pointer-events-none`,
 *   键盘靠捕获阶段拦截 click 与 Enter / Space(`preventDefault` + `stopPropagation`),焦点留在原处;
 *   `aria-busy` 告诉读屏内容正在更新。非 stale 时这些都不出现。
 * - 只拦 DOM 落在框内的事件(`currentTarget.contains(target)`):框内触发的下拉 / 弹窗 / Popconfirm / Select
 *   浮层经 portal 渲染在框外,React 事件虽会冒泡到这里也照常放行,刷新时它们仍可操作。
 *   (浮层若被配置成挂在框内的节点里,则算框内,会被拦。)
 * - 已知局限:① 被拦的按键没有任何语音提示,读屏用户只会听到 `aria-busy`;需要的话由调用方放一个 live region
 *   播报「加载中」。② 文本框里的 Enter 不拦(打字不算激活),输入框自己的 Enter 处理函数(分页快速跳转、
 *   搜索框)刷新期间仍会触发;这类输入框的 Enter 逻辑请自行在 loading 时忽略。
 *   ③ `stopPropagation` 发生在 React 根容器的捕获阶段,只在事件落在框内的被拦激活上发生;此时
 *   document 级的原生冒泡监听也不会收到这次事件。
 * - `interaction="allow"` 恢复旧行为(只挡指针,键盘仍可激活);默认 `"block"`。
 *   Tab / 方向键 / 文本框输入不受影响,只拦「激活」。
 * - 取舍说明:`pointer-events-none` 同时会挡掉框内的滚轮/触摸滚动,所以带内部滚动区的内容,
 *   滚动容器应放在 wrapper 之外。
 * - 变淡 / 变亮走 state 类动效(`--duration-fast` 160ms,跟随 MotionPolicy;级别 none / 减少动态无过渡);
 *   `dim` 调深浅,`delayMs` 让快速刷新不闪。
 */
export function KeepPreviousFrame(props: KeepPreviousFrameProps) {
  const { stale, children, className = "", testId, interaction = "block", dim = "default", motion, delayMs = 0 } = props;
  const dimmed = useDelayedFlag(stale, delayMs);
  const transition = useFrameTransition(motion);
  const classes = frameClassName({ transition: transition.className, dimClass: dimmed ? DIM_CLASS[dim] : "", stale, className });
  return (
    <div
      className={classes}
      style={transition.style}
      data-part="keep-previous-frame"
      data-dim={dimmed ? dim : undefined}
      data-test-id={testId}
      {...staleAttributes(stale, interaction)}
    >
      {children}
    </div>
  );
}
