"use client";

import { useState, type AnimationEvent, type ReactNode } from "react";

import { motionStyle, useMotion } from "../motion-policy";

/**
 * 路由切换时内容区的过渡:
 * - `"none"`(默认):不加过渡。页面模板 / Section 在首次挂载时已有入场,再叠一层会显得拖沓;
 * - `"fade"`:`transitionKey`(AppShell 传 `nav.pathKey`)变化时,内容包裹层淡入一次(navigation 档,只动 opacity,
 *   不留 transform,不改变 fixed / sticky 子孙的包含块)。首屏不播;不重挂内容(不用 key),滚动与状态都保留。
 * 跟随 MotionPolicy:级别 none / 系统减少动态时不播。
 */
export type AppShellContentTransition = "none" | "fade";

export interface ShellContentProps {
  transition: AppShellContentTransition;
  transitionKey: string;
  testId?: string;
  children: ReactNode;
}

/**
 * 全高页(子孙带 `data-shell-fill`)时内容包裹层是 `min-h-0` 的纵向 flex 项,只裁纵向溢出(`overflow-y: clip`):
 * 子孙再高也不会把 `<main>` 撑出可滚动区、滚过页脚;横向保持 visible(clip 不会把另一轴改成 auto),
 * `width="full"` 的负外边距照常外扩。滚动仍由模板根自己负责。
 */
const SHELL_CONTENT_CLASS =
  "min-w-0 flex-1 has-[[data-shell-fill]]:flex has-[[data-shell-fill]]:min-h-0 has-[[data-shell-fill]]:flex-col has-[[data-shell-fill]]:overflow-y-clip";

export function ShellContent({ transition, transitionKey, testId, children }: ShellContentProps) {
  const spec = useMotion("navigation");
  const [lastKey, setLastKey] = useState(transitionKey);
  const [playing, setPlaying] = useState(false);
  if (lastKey !== transitionKey) {
    // 渲染期按 key 变化调整状态(React「随 props 调整 state」写法),同一次提交就带上淡入类。
    setLastKey(transitionKey);
    setPlaying(transition === "fade" && spec !== null);
  }
  const active = playing && transition === "fade" && spec !== null;
  const onAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    // 只认包裹层自己的动画;页面里 Section 等冒泡上来的不算。
    if (event.target === event.currentTarget) setPlaying(false);
  };
  return (
    <div
      className={active ? `${SHELL_CONTENT_CLASS} easy-motion-fade` : SHELL_CONTENT_CLASS}
      style={active ? motionStyle(spec) : undefined}
      data-test-id={testId}
      data-route-transition={active ? "fade" : undefined}
      onAnimationEnd={active ? onAnimationEnd : undefined}
    >
      {children}
    </div>
  );
}
