"use client";

import type { UiLocale } from "../label-locale";
import type { ReactNode } from "react";

import type { PopoverAlign } from "./anchored-position";
import type { FieldLabels } from "./field-labels";
import { HelpPopover } from "./help-popover";
import { HelpGlyph } from "./help-trigger-box";

export interface FieldHelpProps {
  readonly children: ReactNode;
  /** 被说明的字段 / 勾选项标签:? 按钮读屏名为「说明：<标签>」/ "About <label>",不与控件同名。 */
  readonly label: ReactNode;
  /** 说明正文的元素 id:被说明的控件须把它写进自己的 aria-describedby(Field / Checkbox 已自动接好)。 */
  readonly descriptionId: string;
  /** 文案逐键覆盖(`help(label)` / `helpGeneric`)。 */
  readonly labels?: Partial<FieldLabels>;
  /** 文案语言,缺省跟随 UiLocaleProvider。 */
  readonly locale?: UiLocale;
  /** 浮层对齐,默认 `start`(? 跟在标签后);? 在行尾时用 `end`。 */
  readonly align?: PopoverAlign;
  /** ? 按钮的 data-test-id;浮层为 `${testId}-content`。 */
  readonly testId?: string;
}

/**
 * 标签后的 ?:hover / focus 打开说明浮层,触屏点按切换,Escape / 失焦 / 点外面关闭。
 * 说明正文另以 `hidden` 节点常驻(id = descriptionId),读屏在控件上也能读到,不必先打开浮层。
 * Field / Checkbox / Switch 的 `help` 都渲染它(Checkbox / Switch 经 `LazyFieldHelp` 按需加载);宿主自建控件可直接用它并把 descriptionId 挂到控件上。
 */
export function FieldHelp({ children, label, descriptionId, labels, locale, align = "start", testId }: FieldHelpProps) {
  return (
    <HelpPopover
      label={label}
      descriptionId={descriptionId}
      labels={labels}
      locale={locale}
      testId={testId}
      icon={<HelpGlyph />}
      align={align}
      part="field-help"
    >
      {children}
    </HelpPopover>
  );
}
