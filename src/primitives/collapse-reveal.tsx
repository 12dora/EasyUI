"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject, type TransitionEvent } from "react";
import { DURATION } from "../motion";
import { useMotion, useMotionLevel, type MotionProp, type MotionSpec } from "../motion-policy";
import { useExitPresence } from "./use-overlay-motion";

const EXIT_MS = Math.round(DURATION.page * 1000);

function specStyle(spec: MotionSpec): CSSProperties {
  return {
    transitionDuration: `${spec.duration}s`,
    transitionTimingFunction: `cubic-bezier(${spec.ease.join(",")})`,
  };
}

interface CollapseTiming {
  /** null = 不动画:关闭时立即卸载,且内联关掉 transition。 */
  exitMs: number | null;
  style: CSSProperties | undefined;
}

/**
 * 默认级别且未覆盖 → 沿用历史 --duration-page(开/合都是 0.3s),markup 不变;
 * 其它级别/覆盖 → 展开用 enter 档、收起用 exit 档;none/减弱动效/0 时长 → 无过渡。
 */
function useCollapseTiming(open: boolean, motion: MotionProp | undefined): CollapseTiming {
  const enter = useMotion("enter", motion);
  const exit = useMotion("exit", motion);
  const level = useMotionLevel();
  if (!enter || !exit || exit.duration <= 0) return { exitMs: null, style: { transition: "none" } };
  if (motion === undefined && level === "default") return { exitMs: EXIT_MS, style: undefined };
  return { exitMs: Math.round(exit.duration * 1000), style: specStyle(open ? enter : exit) };
}

interface OpeningFlipArgs {
  shown: boolean;
  exiting: boolean;
  animated: boolean;
  node: RefObject<HTMLElement | null>;
  animateOnMount: boolean;
}

/**
 * 展开动画:每次从「收起 / 不在场」变为打开,先按收起几何(0fr / 透明)提交一帧,
 * 绘制前强制样式计算后再切到打开 —— 否则过渡没有起点。
 * 若上一次渲染正在退场途中(`prev.exiting === true`),重新打开直接从当前高度反转到 1fr,不跳回 0fr。
 * 首次挂载就是打开的不播(除非显式 `animateOnMount`);无动效(MotionPolicy none / 减弱动效)不播。
 */
function useOpeningFlip({ shown, exiting, animated, node, animateOnMount }: OpeningFlipArgs): boolean {
  const [prev, setPrev] = useState({ shown, exiting });
  const [opening, setOpening] = useState(() => animateOnMount && shown && animated);
  if (prev.shown !== shown || prev.exiting !== exiting) {
    const reopenFromExit = !prev.shown && shown && prev.exiting;
    setPrev({ shown, exiting });
    if (prev.shown !== shown) setOpening(shown && animated && !reopenFromExit);
  }
  useLayoutEffect(() => {
    if (!opening) return;
    // 读一次布局,把收起态的样式落定;随后的状态切换才会触发 grid-template-rows / opacity 过渡。
    void node.current?.getBoundingClientRect();
    setOpening(false);
  }, [opening, node]);
  return opening;
}

/**
 * `closing="content"`(且 `!keepMounted`)专用:退场期间保留最后一次打开的 React 子树
 * (即使宿主在关闭时把 children 传成 null),直至退场结束卸载;不在 `keepMounted` 模式下持有任何旧引用。
 */
function useHeldChildren(open: boolean, enabled: boolean, present: boolean, children: ReactNode): ReactNode {
  const lastOpen = useRef<ReactNode>(open && enabled ? children : null);
  useLayoutEffect(() => {
    if (!enabled || !present) lastOpen.current = null;
    else if (open) lastOpen.current = children;
  });
  if (!enabled || open) return children;
  return lastOpen.current;
}

/**
 * `closing="space"` 专用:展开时记录内容区高度;关闭瞬间子节点立即卸载,退场期用同高空占位撑住释放的空间再平滑收到 0。
 */
function useSpaceHeight(active: boolean, innerRef: RefObject<HTMLDivElement | null>): number {
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!active || !el) return undefined;
    const sync = () => {
      const next = el.getBoundingClientRect().height;
      setHeight((prev) => (prev === next ? prev : next));
    };
    sync();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, [active, innerRef]);
  return height;
}

function collapseClassName(shownOpen: boolean, className: string | undefined): string {
  return `easy-collapse ${shownOpen ? "easy-collapse-open" : "easy-collapse-closed"} ${className ?? ""}`.trim();
}

/** 打开态标记;收起时 aria-hidden + inert(退场 / keepMounted 内容保持挂载但不可聚焦)。 */
function openStateAttributes(open: boolean) {
  if (open) return { "data-open": "true" };
  return { "data-open": "false", "aria-hidden": true, inert: true as const };
}

export type CollapseRevealTag = "div" | "li";
export type CollapseRevealClosing = "content" | "space";

export interface CollapseRevealProps {
  open: boolean;
  children: ReactNode;
  /** 外层元素标签;默认 `div`,放进 `<ul>` / `<ol>` 时传 `li`。 */
  as?: CollapseRevealTag;
  /**
   * 非 `keepMounted` 时的关闭方式:
   * - `"content"`(默认):退场期间保留最后一次打开的 React 子树(`inert` + `aria-hidden`),播完再卸载;退场途中重新打开从当前高度无缝继续、不重挂载。
   * - `"space"`:关闭时立即卸载子节点(隐藏的表单字段不参与校验与提交),仅将释放的高度平滑收起到 0。
   */
  closing?: CollapseRevealClosing;
  className?: string;
  /** Keep closed children mounted and inert. Defaults to false (unmount after exit). */
  keepMounted?: boolean;
  /** 首次挂载且 `open=true` 时也从收起态展开;缺省 `false`(首屏 / SSR 直接展开)。 */
  animateOnMount?: boolean;
  /** 动效覆盖:"none" / "subtle" / 预设名 / 局部参数;缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  testId?: string;
}

function resolveCollapseInner(spaceMode: boolean, open: boolean, spaceHeight: number, held: ReactNode): ReactNode {
  if (!spaceMode || open) return held;
  return <div aria-hidden="true" data-part="collapse-reveal-spacer" style={spaceHeight > 0 ? { height: `${spaceHeight}px` } : undefined} />;
}

function CollapseElement({
  as,
  node,
  innerRef,
  innerContent,
  className,
  style,
  open,
  testId,
  onTransitionEnd,
}: {
  as: CollapseRevealTag;
  node: RefObject<HTMLElement | null>;
  innerRef: RefObject<HTMLDivElement | null>;
  innerContent: ReactNode;
  className: string;
  style: CSSProperties | undefined;
  open: boolean;
  testId: string | undefined;
  onTransitionEnd: (event: TransitionEvent<HTMLElement>) => void;
}) {
  const props = {
    "data-test-id": testId,
    "data-part": "collapse-reveal",
    className,
    style,
    ...openStateAttributes(open),
    onTransitionEnd,
  };
  if (as === "li") {
    return (
      <li ref={node as RefObject<HTMLLIElement | null>} {...props}>
        <div ref={innerRef} className="easy-collapse-inner">{innerContent}</div>
      </li>
    );
  }
  return (
    <div ref={node as RefObject<HTMLDivElement | null>} {...props}>
      <div ref={innerRef} className="easy-collapse-inner">{innerContent}</div>
    </div>
  );
}

function resolveCollapseProps(props: CollapseRevealProps) {
  const keepMounted = props.keepMounted ?? false;
  const closing = props.closing ?? "content";
  return {
    as: props.as ?? "div",
    keepMounted,
    spaceMode: !keepMounted && closing === "space",
    holdContent: !keepMounted && closing === "content",
    animateOnMount: props.animateOnMount ?? false,
  };
}

/**
 * Two-way disclosure: fades + expands height on enter, and reverses on exit.
 * Height animates via CSS `grid-template-rows: 0fr → 1fr` (theme.css
 * `.easy-collapse-*`) so this primitive stays off the `motion/react` critical
 * path. Timing uses `--duration-page` (MOTION.route / DURATION.page)
 * by default; `motion` / `MotionPolicy` retune it (enter 档展开、exit 档收起)
 * or turn it off. `prefers-reduced-motion` always wins.
 *
 * - Default (`closing="content"`): keeps the last live React children mounted, inert
 *   and aria-hidden until exit completes (even if the caller passes `null` while closing),
 *   and reopening mid-exit reverses smoothly from the current height without remounting.
 * - `closing="space"` (see `ConditionalReveal`): unmounts children immediately on close
 *   (so hidden form fields neither validate nor submit) and animates only the freed height to 0.
 * - `keepMounted`: keeps children mounted and inert while closed.
 */
export function CollapseReveal(props: CollapseRevealProps) {
  const { open, children, className, motion, testId } = props;
  const { as, keepMounted, spaceMode, holdContent, animateOnMount } = resolveCollapseProps(props);
  const timing = useCollapseTiming(open, motion);
  const presence = useExitPresence(open, timing.exitMs);
  const present = keepMounted || presence.present;
  const held = useHeldChildren(open, holdContent, present, children);
  const node = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const spaceHeight = useSpaceHeight(spaceMode && open, innerRef);
  const opening = useOpeningFlip({
    shown: open && present,
    exiting: !keepMounted && presence.exiting,
    animated: timing.exitMs !== null,
    node,
    animateOnMount,
  });
  if (!present) return null;

  return (
    <CollapseElement
      as={as}
      node={node}
      innerRef={innerRef}
      innerContent={resolveCollapseInner(spaceMode, open, spaceHeight, held)}
      className={collapseClassName(open && !opening, className)}
      style={timing.style}
      open={open}
      testId={testId}
      onTransitionEnd={(event) => {
        if (event.propertyName === "grid-template-rows") presence.onExitAnimationEnd(event);
      }}
    />
  );
}

export type ConditionalRevealProps = Omit<CollapseRevealProps, "closing" | "keepMounted">;

/**
 * 条件显隐原语(用于依赖表单值的条件字段段):等同于 `<CollapseReveal closing="space" />`。
 * 展开时平滑撑开并淡入;关闭时立即卸载子节点(隐藏字段既不参与校验也不随表单提交),仅将释放的高度平滑收起到 0。
 */
export function ConditionalReveal(props: ConditionalRevealProps) {
  return <CollapseReveal {...props} closing="space" />;
}
