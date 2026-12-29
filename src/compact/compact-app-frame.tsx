"use client";

import { useCallback, useRef, type CSSProperties, type ReactNode, type Ref } from "react";
import { MotionPolicy, motionDomLevel, useMotionLevel, type MotionLevel } from "../motion-policy";
import { WORKSPACE_CLASS, WorkspaceOwnerScope, useInsideWorkspaceOwner, useWorkspaceObserver } from "../shell/workspace";
import { COMPACT_MAX_WIDTH_CLASS, CompactWidthProvider, type CompactAppFrameMaxWidth } from "./compact-width";

export type { CompactAppFrameMaxWidth } from "./compact-width";

/**
 * 底部 chrome 占位高度(CSS 变量,含底部安全区):有 `tabBar` 时 = 底栏块高,没有时 `0px`。
 * 写在外框根节点上,框内任意元素可读。底栏在文档流里,main 内的吸底条**不需要**它;
 * 只给流外叠加物(框内 `fixed` 的悬浮按钮、宿主自己仍占视口底的条)抬高用。
 */
export const COMPACT_CHROME_BOTTOM_VAR = "--easy-chrome-bottom";

export interface CompactAppFrameProps {
  children: ReactNode;
  /** 底栏(通常是 `BottomTabBar`),排在 `<main>` 之后的文档流里。登录落地等无导航页不传。 */
  tabBar?: ReactNode;
  /**
   * 动效档位。与 AppShell 相同:外框渲染一层 `<MotionPolicy wrapper={false}>`,省略时沿用外层宿主的
   * Policy(外层 `"none"` 照样生效),没有外层就是 `"default"`。低端 WebView 想减动效时显式传 `"subtle"`。
   * 档位标记写在根节点 `data-easy-motion` 上;页面内再嵌 `<MotionPolicy>` 仍然就近优先。
   */
  motionLevel?: MotionLevel | (string & {});
  /**
   * 内容列(= 工作区)最大宽度,缺省 `"xl"`(36rem);`"full"` 不限宽(平板横屏)。
   * 框内的 `BottomTabBar` 不传 `maxWidth` 时跟随它。
   */
  maxWidth?: CompactAppFrameMaxWidth;
  /** 根节点 `data-test-id`;滚动区为 `${testId}-main`。 */
  testId?: string;
  /** 追加到内容列(居中、限宽、`easy-workspace`,children 的直接父节点)上的类。 */
  mainClassName?: string;
  /** 宿主拿到可滚动的 `<main>`(全宽滚动区,例如路由切换时滚回顶部)。 */
  mainRef?: Ref<HTMLElement>;
  className?: string;
  style?: CSSProperties;
}

/**
 * 滚动区(全宽 `<main>`):上下留白与 AppShell 同名变量写在这里 —— 吸底条按滚动区的
 * `--app-shell-main-pb` 抵消底部留白。有底栏时把安全区令牌归零:底栏已经让开 Home 指示条,
 * main 里的 `FormFooter` 等 `.easy-safe-bottom` 元素不再重复留白。
 */
const SCROLLER =
  "flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-y-auto [--app-shell-main-pt:16px] pt-[var(--app-shell-main-pt)] [--app-shell-main-pb:16px] pb-[var(--app-shell-main-pb)]";
const SAFE_BOTTOM_HANDLED = "[--easy-safe-bottom-inset:0px]";

/** 内容列:居中限宽的工作区;左右留白(`--app-shell-main-px`)在这里,工作区宽度 = 列内容盒。 */
const COLUMN = `${WORKSPACE_CLASS} mx-auto flex w-full min-w-0 flex-1 flex-col px-4 [--app-shell-main-px:16px]`;

/** 底栏块高 = 56px 格 + 1px 顶边线 + 底部安全区(与 `BottomTabBar` 一致)。 */
const CHROME_BOTTOM_WITH_BAR = "[--easy-chrome-bottom:calc(3.5rem+1px+env(safe-area-inset-bottom))]";
const CHROME_BOTTOM_NONE = "[--easy-chrome-bottom:0px]";

function assignRef(ref: Ref<HTMLElement> | undefined, node: HTMLElement | null): void {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
}

interface CompactMainProps {
  maxWidth: CompactAppFrameMaxWidth;
  hasTabBar: boolean;
  mainClassName: string;
  mainRef?: Ref<HTMLElement>;
  testId?: string;
  children: ReactNode;
}

/**
 * 全宽滚动区 + 居中内容列。内容列登记为工作区所有者;已在另一个外壳 / 外框之内时
 * 滚动区渲染为 `<div>`(不出现第二个 `<main>` 地标),也不登记(最外层所有者说了算)。
 */
function CompactMain({ maxWidth, hasTabBar, mainClassName, mainRef, testId, children }: CompactMainProps) {
  const columnRef = useRef<HTMLElement | null>(null);
  useWorkspaceObserver(columnRef);
  const setColumn = useCallback((node: HTMLElement | null) => {
    columnRef.current = node;
  }, []);
  const setScroller = useCallback((node: HTMLElement | null) => assignRef(mainRef, node), [mainRef]);
  const Scroller = useInsideWorkspaceOwner() ? "div" : "main";
  return (
    <Scroller
      ref={setScroller}
      // 与 AppShell 相同:滚动条出现 / 消失时内容不横向抖动。
      style={{ scrollbarGutter: "stable" }}
      data-part="compact-main"
      data-test-id={testId ? `${testId}-main` : undefined}
      className={`${SCROLLER} ${hasTabBar ? SAFE_BOTTOM_HANDLED : ""}`}
    >
      <div ref={setColumn} data-part="compact-column" className={`${COLUMN} ${COMPACT_MAX_WIDTH_CLASS[maxWidth]} ${mainClassName}`}>
        <WorkspaceOwnerScope>{children}</WorkspaceOwnerScope>
      </div>
    </Scroller>
  );
}

/**
 * 紧凑移动外壳:无侧栏、无顶栏、无页脚,只有一个全宽滚动区(内容居中限宽)+ 可选底栏。
 *
 * 与 AppShell 同一套滚动机制:外框恰好一屏高(`h-dvh` + `overflow-hidden`),`<main>` 自己滚动,
 * 底栏排在 main 之后的文档流里(`shrink-0`),不是 `fixed` —— 内容不会被底栏遮住,
 * main 内的 `FormFooter` 自然贴在底栏上方,不需要偏移,也不重复留安全区。
 *
 * 身份门与 antd 都不在这里:宿主在外面套 `EnterpriseShellGate`(身份)与 `EasyAntdProvider`(按需),
 * 本入口不牵连 antd。
 */
export function CompactAppFrame({
  children,
  tabBar,
  motionLevel,
  maxWidth = "xl",
  testId,
  mainClassName = "",
  mainRef,
  className = "",
  style,
}: CompactAppFrameProps) {
  const inherited = useMotionLevel();
  const hasTabBar = Boolean(tabBar);
  return (
    <MotionPolicy level={motionLevel} wrapper={false}>
      <CompactWidthProvider value={maxWidth}>
        <div
          data-part="compact-app-frame"
          data-test-id={testId}
          data-easy-motion={motionDomLevel(motionLevel ?? inherited)}
          className={`flex h-dvh flex-col overflow-hidden bg-paper ${hasTabBar ? CHROME_BOTTOM_WITH_BAR : CHROME_BOTTOM_NONE} ${className}`}
          style={style}
        >
          <CompactMain maxWidth={maxWidth} hasTabBar={hasTabBar} mainClassName={mainClassName} mainRef={mainRef} testId={testId}>
            {children}
          </CompactMain>
          {tabBar}
        </div>
      </CompactWidthProvider>
    </MotionPolicy>
  );
}
