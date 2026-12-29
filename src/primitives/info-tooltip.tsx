"use client";

import type { UiLocale } from "../label-locale";
import { useId, type ReactNode } from "react";

import { Icon } from "../icons/icon";
import type { PopoverAlign } from "./anchored-position";
import type { FieldLabels } from "./field-labels";
import { HelpPopover } from "./help-popover";
import type { PortalContainer } from "./portal";

interface InfoTooltipProps {
  /** 被说明对象的标签(如字段名「Logo」):按钮读屏名为「说明：Logo」/ "About Logo"。传对象名,不传说明正文。 */
  readonly label: ReactNode;
  readonly children: ReactNode;
  /**
   * 说明正文常驻节点的 id。被说明的控件(不在本组件里)把它写进自己的 `aria-describedby`,
   * 读屏在控件上就能听到说明;缺省自动生成,只挂到 ⓘ 按钮上。
   */
  readonly descriptionId?: string;
  /** 文案逐键覆盖(`help(label)` / `helpGeneric`)。 */
  readonly labels?: Partial<FieldLabels>;
  /** 文案语言,缺省跟随 UiLocaleProvider。 */
  readonly locale?: UiLocale;
  /** 按钮的 data-test-id;浮层为 `${testId}-content`。 */
  readonly testId?: string;
  /**
   * 浮层对齐:`center`(默认)以触发点居中;`start` 左缘对齐触发点;`end` 右缘对齐(ⓘ 在行尾 / 卡片右上角时用)。
   * 浮层已 portal 到 body 并按视口夹边,不会被裁;对齐只是版式偏好。
   */
  readonly align?: PopoverAlign;
  /** 浮层挂载目标,默认 PortalContainerProvider → body。 */
  readonly container?: PortalContainer;
}

/**
 * 区块 / 事实行旁的轻量说明(ⓘ):与 Field `help` 同一套浮层与无障碍接线 —— hover、键盘 focus、
 * 触屏点按切换、Escape / 失焦 / 点外面关闭。字段的纯文字说明请用 Field / Checkbox 的 `help`。
 */
export function InfoTooltip({ label, children, descriptionId, labels, locale, testId, align = "center", container }: InfoTooltipProps) {
  const autoId = useId();
  return (
    <HelpPopover
      label={label}
      descriptionId={descriptionId ?? `${autoId}-info`}
      labels={labels}
      locale={locale}
      testId={testId}
      container={container}
      icon={<Icon glyph="info" size={14} />}
      align={align}
      part="info-tooltip"
    >
      {children}
    </HelpPopover>
  );
}
