"use client";

import { FloatButton } from "antd";
import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { useMotion, type MotionProp } from "../motion-policy";
import { nearestScrollContainer } from "../primitives/scroll-container";
import { useDefaultLabels } from "../use-default-labels";
import { BACK_TO_TOP_LABEL_CATALOG, FLOAT_ACTION_LABEL_CATALOG, type BackToTopLabels, type FloatActionLabels } from "./float-action-labels";

/**
 * 悬浮按钮的定位走 theme.css `.easy-float-edge`:底边 = `offsetBottom` + 底部导航(BottomTabBar 挂载时自动计入)+ 视口安全区
 *(与底栏共用 `--easy-safe-bottom` 表达式,钉钉等 WebView 设 `--easy-safe-bottom-inset` 两边同时生效);右边计入横屏刘海。
 * BackToTop 与 FloatAction 同页时默认位置重叠:给 FloatAction 传更大的 `offsetBottom`(如 80),或把回到顶部放进 FloatAction 的按钮组。
 */
export interface FloatOffsetProps {
  /** 距底边的基础距离(px),默认 24;底部导航与安全区另行叠加。 */
  offsetBottom?: number;
}

const FLOAT_CLASS = "easy-float-edge easy-hit";

export function floatOffsetStyle({ offsetBottom }: FloatOffsetProps): CSSProperties | undefined {
  return offsetBottom === undefined ? undefined : ({ "--easy-float-offset": `${offsetBottom}px` } as CSSProperties);
}

/** 按钮所在的滚动根:显式 target 优先,否则从占位节点向上找(AppShell 里是 `<main>`),都没有 = 窗口。挂载时判定一次。 */
function useScrollTarget(explicit?: () => HTMLElement | Window) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [found, setFound] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!explicit && anchor.current) setFound(nearestScrollContainer(anchor.current));
  }, [explicit]);
  const detected = useCallback(() => found ?? window, [found]);
  return { anchor, target: explicit ?? detected, key: found ? "root" : "window" };
}

export interface BackToTopProps extends FloatOffsetProps {
  /** 滚动根;缺省自动取最近的滚动容器(AppShell 的 `<main>`),再缺省为窗口。请传稳定引用。 */
  target?: () => HTMLElement | Window;
  /** 滚过多少 px 后出现,默认 400。 */
  visibilityHeight?: number;
  motion?: MotionProp;
  labels?: Partial<BackToTopLabels>;
  locale?: UiLocale;
  "aria-label"?: string;
  testId?: string;
  className?: string;
}

/** 回到顶部:antd FloatButton.BackTop 的薄适配;MotionPolicy none / 系统减少动态时一帧跳顶(antd 的 duration=0 会算出 NaN,故用 1ms)。 */
export function BackToTop({ target, visibilityHeight = 400, motion, labels, locale, testId, className, offsetBottom, ...rest }: BackToTopProps) {
  const text = useDefaultLabels(BACK_TO_TOP_LABEL_CATALOG, labels, locale);
  const spec = useMotion("navigation", motion);
  const scroll = useScrollTarget(target);
  const name = rest["aria-label"] ?? text.backToTop;
  return (
    <>
      <span ref={scroll.anchor} hidden data-test-id={testId ? `${testId}-anchor` : undefined} />
      <FloatButton.BackTop
        key={scroll.key}
        target={scroll.target}
        visibilityHeight={visibilityHeight}
        duration={spec ? Math.max(1, Math.round(spec.duration * 1000)) : 1}
        tooltip={name}
        aria-label={name}
        className={`${FLOAT_CLASS} ${className ?? ""}`}
        style={floatOffsetStyle({ offsetBottom })}
        data-test-id={testId}
      />
    </>
  );
}

export interface FloatActionItem {
  key: string;
  icon: ReactNode;
  /** 可访问名称兼提示文字。 */
  label: string;
  onClick?: () => void;
  href?: string;
}

export interface FloatActionProps extends FloatOffsetProps {
  /** 一项 = 单个悬浮按钮;多项 = 点击展开的按钮组。 */
  items: readonly FloatActionItem[];
  /** 按钮组的主按钮图标(多项时)。 */
  icon?: ReactNode;
  type?: "default" | "primary";
  labels?: Partial<FloatActionLabels>;
  locale?: UiLocale;
  /** 多项时主按钮的可访问名称,缺省「更多操作」。 */
  "aria-label"?: string;
  testId?: string;
  className?: string;
}

interface ActionButtonProps {
  item: FloatActionItem;
  type: "default" | "primary";
  testId?: string;
  className?: string;
  style?: CSSProperties;
}

function ActionButton({ item, type, testId, className, style }: ActionButtonProps) {
  return (
    <FloatButton
      icon={item.icon}
      tooltip={item.label}
      aria-label={item.label}
      href={item.href}
      onClick={item.onClick}
      type={type}
      className={`easy-hit ${className ?? ""}`}
      style={style}
      data-test-id={testId ? `${testId}-${item.key}` : undefined}
    />
  );
}

/** 悬浮操作:antd FloatButton / FloatButton.Group 的薄适配(≥44px 触控、安全区与底部导航避让)。 */
export function FloatAction({ items, icon, type = "primary", labels, locale, testId, className, offsetBottom, ...rest }: FloatActionProps) {
  const text = useDefaultLabels(FLOAT_ACTION_LABEL_CATALOG, labels, locale);
  const style = floatOffsetStyle({ offsetBottom });
  if (items.length === 1) {
    return <ActionButton item={items[0]} type={type} testId={testId} className={`easy-float-edge ${className ?? ""}`} style={style} />;
  }
  return (
    <FloatButton.Group
      trigger="click"
      icon={icon}
      type={type}
      aria-label={rest["aria-label"] ?? text.actions}
      className={`${FLOAT_CLASS} ${className ?? ""}`}
      style={style}
      data-test-id={testId}
    >
      {items.map((item) => (
        <ActionButton key={item.key} item={item} type="default" testId={testId} />
      ))}
    </FloatButton.Group>
  );
}
