"use client";

import { useCallback, useId, useState, type ReactNode } from "react";

import type { MotionProp } from "../motion-policy";
import { CollapseReveal } from "./collapse-reveal";
import { DisclosureChevron } from "./disclosure-chevron";
import { hasContent } from "./has-content";
import { partId } from "./test-id";

export type DisclosureSize = "sm" | "md";
export type DisclosureChevronPosition = "start" | "end";

export interface UseDisclosureOptions {
  /** 受控展开态。 */
  open?: boolean;
  /** 非受控初始展开态;缺省 `false`。 */
  defaultOpen?: boolean;
  /** 展开态变化回调(受控与非受控均会触发)。 */
  onOpenChange?: (open: boolean) => void;
  /** 锁定展开(如内含校验错误时不能收起):`open` 恒为 true,点击不收起。 */
  forceOpen?: boolean;
  /** 禁用切换。 */
  disabled?: boolean;
  /** 自定义面板 id;缺省由 `useId()` 生成。 */
  panelId?: string;
}

export interface DisclosureTriggerProps {
  type: "button";
  "aria-expanded": boolean;
  "aria-controls": string;
  disabled?: boolean;
  onClick: () => void;
}

export interface DisclosurePanelProps {
  id: string;
}

export interface UseDisclosureResult {
  open: boolean;
  setOpen: (next: boolean) => void;
  toggle: () => void;
  panelId: string;
  triggerProps: DisclosureTriggerProps;
  panelProps: DisclosurePanelProps;
}

/**
 * 无头披露状态:统一处理受控 / 非受控、`forceOpen`、`disabled` 与 `aria-expanded` / `aria-controls` 接线。
 * 自定义触发器时配合 `CollapseReveal` 使用。
 */
export function useDisclosure(options: UseDisclosureOptions = {}): UseDisclosureResult {
  const { open: controlled, defaultOpen = false, onOpenChange, forceOpen = false, disabled = false, panelId: givenId } = options;
  const autoId = useId();
  const panelId = givenId ?? autoId;
  const [inner, setInner] = useState(defaultOpen);
  const raw = controlled ?? inner;
  const open = forceOpen || raw;

  const setOpen = useCallback(
    (next: boolean) => {
      if (disabled || (forceOpen && !next)) return;
      if (controlled === undefined) setInner(next);
      onOpenChange?.(next);
    },
    [controlled, disabled, forceOpen, onOpenChange],
  );

  const toggle = useCallback(() => {
    if (disabled || forceOpen) return;
    setOpen(!raw);
  }, [disabled, forceOpen, raw, setOpen]);

  return {
    open,
    setOpen,
    toggle,
    panelId,
    triggerProps: {
      type: "button",
      "aria-expanded": open,
      "aria-controls": panelId,
      ...(disabled ? { disabled: true } : {}),
      onClick: toggle,
    },
    panelProps: { id: panelId },
  };
}

export interface DisclosureProps extends Omit<UseDisclosureOptions, "panelId"> {
  /** 触发行主标题(空间不足时自动省略;传字符串时附 `title`)。 */
  title: ReactNode;
  /** 标题后的淡色摘要(收起时也可见的要点,如「已传 1/4」;空间不足时自动省略)。 */
  summary?: ReactNode;
  /** 触发行右侧附加文字 / 标记(不收缩,位于按钮内最右,如「已隐藏」/ 计数)。 */
  extra?: ReactNode;
  /** 触发行最右侧附加节点(位于按钮之外,用于可点击操作 / 拖动柄等交互元素)。 */
  trailing?: ReactNode;
  /** 收起时保持正文挂载(表单字段需随表单提交时用);缺省 `false`(收起动画结束后卸载)。 */
  keepMounted?: boolean;
  /** 尺寸档:`sm`(caption / 14px 箭头)或 `md`(body / 16px 箭头,缺省)。 */
  size?: DisclosureSize;
  /** 箭头位置:`start`(标题前,缺省)或 `end`(文字后)。 */
  chevronPosition?: DisclosureChevronPosition;
  /** 动效覆盖;缺省跟随 `MotionPolicy` 与系统减少动态。 */
  motion?: MotionProp;
  /** 根 testId;子部件 `${testId}-toggle` / `${testId}-extra` / `${testId}-body`。 */
  testId?: string;
  className?: string;
  triggerClassName?: string;
  bodyClassName?: string;
  children: ReactNode;
}

const SIZE_STYLE: Record<DisclosureSize, { text: string; gap: string; chevron: 14 | 16; body: string }> = {
  sm: { text: "text-caption", gap: "gap-1.5", chevron: 14, body: "pt-1.5" },
  md: { text: "text-body", gap: "gap-2", chevron: 16, body: "pt-2" },
};

const TRIGGER_BASE =
  "easy-hit flex min-w-0 flex-1 cursor-pointer items-center rounded-[var(--radius-control)] border-0 bg-transparent p-0 text-left [font:inherit] text-ink outline-none " +
  "hover:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))] " +
  "disabled:cursor-not-allowed disabled:opacity-60";

function stringTitle(node: ReactNode): string | undefined {
  return typeof node === "string" ? node : undefined;
}

interface DisclosureHeaderProps {
  title: ReactNode;
  summary?: ReactNode;
  extra?: ReactNode;
  trailing?: ReactNode;
  open: boolean;
  size: DisclosureSize;
  chevronPosition: DisclosureChevronPosition;
  motion?: MotionProp;
  triggerProps: DisclosureTriggerProps;
  triggerClassName?: string;
  testId?: string;
}

function DisclosureHeader({
  title,
  summary,
  extra,
  trailing,
  open,
  size,
  chevronPosition,
  motion,
  triggerProps,
  triggerClassName,
  testId,
}: DisclosureHeaderProps) {
  const spec = SIZE_STYLE[size];
  const chevron = <DisclosureChevron open={open} size={spec.chevron} motion={motion} part="disclosure-chevron" className="text-ink-soft" />;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <button
        {...triggerProps}
        className={`${TRIGGER_BASE} ${spec.text} ${spec.gap} ${triggerClassName ?? ""}`.trim()}
        data-part="disclosure-toggle"
        data-test-id={partId(testId, "toggle")}
      >
        {chevronPosition === "start" ? chevron : null}
        <span className="min-w-0 truncate" title={stringTitle(title)}>
          {title}
        </span>
        {hasContent(summary) ? (
          <span className="min-w-0 truncate text-caption text-ink-soft" title={stringTitle(summary)}>
            {summary}
          </span>
        ) : null}
        {hasContent(extra) ? (
          <span className="ml-auto shrink-0 text-caption text-ink-faint" data-part="disclosure-extra" data-test-id={partId(testId, "extra")}>
            {extra}
          </span>
        ) : null}
        {chevronPosition === "end" ? chevron : null}
      </button>
      {hasContent(trailing) ? (
        <div className="shrink-0" data-part="disclosure-trailing">
          {trailing}
        </div>
      ) : null}
    </div>
  );
}

/**
 * 通用展开 / 收起披露原语:带旋转箭头的触发按钮 + `CollapseReveal` 内容区。
 * 支持受控与非受控、`summary` 摘要、`extra` 右侧附加文案、`trailing` 按钮外右侧槽、`keepMounted` 与尺寸档;
 * 遵守 `MotionPolicy` 与 `prefers-reduced-motion`,自动接线 `aria-expanded` / `aria-controls`。
 */
export function Disclosure({
  title,
  summary,
  extra,
  trailing,
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  forceOpen = false,
  disabled = false,
  keepMounted = false,
  size = "md",
  chevronPosition = "start",
  motion,
  testId,
  className,
  triggerClassName,
  bodyClassName,
  children,
}: DisclosureProps) {
  const { open, triggerProps, panelProps } = useDisclosure({
    open: controlled,
    defaultOpen,
    onOpenChange,
    forceOpen,
    disabled,
  });
  const spec = SIZE_STYLE[size];
  return (
    <div className={`flex min-w-0 flex-col ${className ?? ""}`.trim()} data-part="disclosure" data-open={String(open)} data-size={size} data-test-id={testId}>
      <DisclosureHeader
        title={title}
        summary={summary}
        extra={extra}
        trailing={trailing}
        open={open}
        size={size}
        chevronPosition={chevronPosition}
        motion={motion}
        triggerProps={triggerProps}
        triggerClassName={triggerClassName}
        testId={testId}
      />
      <div {...panelProps}>
        <CollapseReveal open={open} keepMounted={keepMounted} motion={motion} className="easy-collapse-overflow-open" testId={partId(testId, "body")}>
          <div className={`${spec.body} ${bodyClassName ?? ""}`.trim()} data-part="disclosure-body">
            {children}
          </div>
        </CollapseReveal>
      </div>
    </div>
  );
}
