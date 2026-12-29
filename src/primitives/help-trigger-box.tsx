"use client";

/**
 * 说明触发点(? / ⓘ)的盒子与图标(内部轻量模块):浮层代码按需加载时,占位与成品共用同一盒子,揭示时版面不跳。
 * 不引用浮层 / 定位代码,可被首屏同步导入。
 */
import type { ReactNode } from "react";

import { ICON_STROKE } from "../icons/icon-metrics";

/** 24px 命中区 + -5px 外边距:可点面积够大,在标签行里只占 14px,不把行高撑高。 */
export const HELP_TRIGGER_BOX = "-m-1.25 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-ink-faint";

/** 触发点外层(定位浮层的锚)。 */
export const HELP_TRIGGER_WRAP = "relative inline-flex shrink-0 align-middle";

/** Lucide circle-help,与 Icon 同尺寸 / 描边口径(14px、1.75)。 */
export function HelpGlyph() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={ICON_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden="true"
      data-icon="help"
      className="inline-block shrink-0"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path d="M12 17h.01" />
    </svg>
  );
}

export interface HelpTriggerPlaceholderProps {
  readonly icon: ReactNode;
  readonly part: string;
  /** 给了就同时渲染常驻的 `hidden` 说明正文(同一 id),控件的 aria-describedby 从第一帧起就有效。 */
  readonly descriptionId?: string;
  readonly children?: ReactNode;
}

/** 浮层代码到达前(或分包加载失败时)的静态触发点:同一盒子,不可交互、读屏跳过。 */
export function HelpTriggerPlaceholder({ icon, part, descriptionId, children }: HelpTriggerPlaceholderProps) {
  return (
    <span className={HELP_TRIGGER_WRAP} data-part={`${part}-pending`}>
      <span aria-hidden="true" className={HELP_TRIGGER_BOX}>
        {icon}
      </span>
      {descriptionId ? (
        <span id={descriptionId} hidden>
          {children}
        </span>
      ) : null}
    </span>
  );
}
