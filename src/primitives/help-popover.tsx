"use client";

/**
 * 库内唯一的「说明浮层」实现(内部模块,不进公开导出):Field / Checkbox / Switch 的 `help`(经 `FieldHelp`)
 * 与 `InfoTooltip` 共用同一套浮层外观与读屏关联,只是触发图标与对齐不同;开合接线是全库共用的 `useHoverFocusOpen`(`HoverCard` 也用它)。
 */
import { isValidElement, useRef, type ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { AnchoredPopover } from "./anchored-popover";
import type { PopoverAlign, PopoverPlacement } from "./anchored-position";
import { FIELD_LABEL_CATALOG, type FieldLabels } from "./field-labels";
import { HELP_TRIGGER_BOX, HELP_TRIGGER_WRAP } from "./help-trigger-box";
import { POPOVER_TOOLTIP_OFFSET, TOOLTIP_CLASS } from "./popover-timing";
import type { PortalContainer } from "./portal";
import { useHoverFocusOpen } from "./use-hover-focus-open";

const TRIGGER_CLASS =
  `${HELP_TRIGGER_BOX} outline-none transition-colors ` +
  "hover:text-ink-soft focus-visible:text-ink-soft focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45";

/** ReactNode 标签的纯文本(读屏名用);取不到时为空串。`separator` 接在兄弟节点之间(列表项读成一句时给空格)。 */
export function nodeText(node: ReactNode, separator = ""): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map((child: ReactNode) => nodeText(child, separator)).join(separator);
  if (isValidElement<{ children?: ReactNode }>(node)) return nodeText(node.props.children, separator);
  return "";
}

/** 读屏名「说明：<标签>」/ "About <label>";标签取不到文字时用通用名。 */
function useTriggerName(label: ReactNode, labels?: Partial<FieldLabels>, locale?: string): string {
  const text = useDefaultLabels<Required<FieldLabels>>(FIELD_LABEL_CATALOG, labels, locale);
  const subject = nodeText(label).trim();
  return subject ? text.help(subject) : text.helpGeneric;
}

export interface HelpPopoverProps {
  readonly children: ReactNode;
  /** 被说明对象的标签(字段 / 勾选项名):按钮读屏名为「说明：<标签>」,不与控件本身同名。 */
  readonly label: ReactNode;
  /** 说明正文常驻节点的 id:被说明的控件把它写进 aria-describedby,按钮也挂上它。 */
  readonly descriptionId: string;
  readonly icon: ReactNode;
  /** 浮层相对触发点的水平对齐:`start` 左缘对齐、`center` 居中、`end` 右缘对齐(贴容器右侧的 ? 用它)。 */
  readonly align: PopoverAlign;
  readonly part: string;
  readonly labels?: Partial<FieldLabels>;
  /** 文案语言,缺省跟随 UiLocaleProvider。 */
  readonly locale?: UiLocale;
  readonly container?: PortalContainer;
  /** 按钮的 data-test-id;浮层为 `${testId}-content`。 */
  readonly testId?: string;
}

/**
 * 触发按钮 + 常驻的 `hidden` 说明正文(id = descriptionId,读屏在控件上就能读到,不必先打开浮层)
 * + portal 到 body 的浮层(翻转 / 夹边,不被 `.easy-workspace` 或滚动区裁剪)。
 *
 * 无障碍按 APG 披露(disclosure)模式:按钮点击 / Enter 打开,带 `aria-expanded` / `aria-controls`;
 * 浮层是被控制的内容区,不设 `role="tooltip"`(APG tooltip 只随 hover / focus 出现、触发点没有 `aria-expanded`,
 * 与「可点开」互斥)。浮层里只有说明文字,读屏名与描述已由按钮的 `aria-describedby` 提供,不再加 dialog 角色(焦点不进浮层)。
 */
const PLACEMENT: Record<PopoverAlign, PopoverPlacement> = { start: "bottom-start", center: "bottom", end: "bottom-end" };

export function HelpPopover({ children, label, descriptionId, icon, align, part, labels, locale, container, testId }: HelpPopoverProps) {
  const name = useTriggerName(label, labels, locale);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // 按钮本身就是「看说明」:点击 / Enter 打开;Esc / 点外面由 AnchoredPopover 的 onDismiss 经全库层栈接住。
  const { open, hide, trigger, panel } = useHoverFocusOpen({ clickOpens: true });
  // 悬停挂在外层(含命中区外的定位锚),点按 / 聚焦挂在按钮上。
  const { onPointerEnter, onPointerLeave, ...press } = trigger;
  const panelId = `${descriptionId}-panel`;
  return (
    <span className={HELP_TRIGGER_WRAP} data-part={part} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={name}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-describedby={descriptionId}
        className={TRIGGER_CLASS}
        data-part="help-trigger"
        {...press}
        data-test-id={testId}
      >
        {icon}
      </button>
      <span id={descriptionId} hidden>
        {children}
      </span>
      <AnchoredPopover
        open={open}
        anchorRef={buttonRef}
        placement={PLACEMENT[align]}
        offset={POPOVER_TOOLTIP_OFFSET}
        returnFocus={false}
        onDismiss={hide}
        container={container}
        id={panelId}
        onPointerEnter={panel.onPointerEnter}
        onPointerLeave={panel.onPointerLeave}
        className={TOOLTIP_CLASS}
        testId={testId ? `${testId}-content` : undefined}
      >
        {children}
      </AnchoredPopover>
    </span>
  );
}
