"use client";

/**
 * 紧凑版式(手机)的筛选折叠区:一个「筛选」开关(带生效条件数徽标)+ `CollapseReveal` 展开的控件区。
 * 手机上一列十个控件就能占满一屏,结果还没露面就得先往下翻,所以除第一格(关键字)外都收进开关后面。
 * 可折叠 `FilterBar` 与表格卡片工具条共用这一个开关(同一几何、同一 test id 约定)。
 *
 * 收起时控件仍挂载(`keepMounted`,惰性 + aria-hidden):下拉 / 日期输入的草稿、Form 字段值与 test id 都不受开关影响。
 * testId 约定:开关 `${testId}-toggle`、徽标 `${testId}-count`、展开区 `testId`。
 */

import { useId, type ReactNode } from "react";

import { CONTROL_SIZE_HEIGHT_CLASS, useStandardControlSize, type StandardControlSize } from "../control-size";
import { Icon } from "../icons/icon";
import { useMotionDomLevel, type MotionProp } from "../motion-policy";
import { CollapseReveal } from "./collapse-reveal";
import { partId } from "./test-id";

export interface FilterDisclosureProps {
  /** 开关文字(如「筛选」)。 */
  label: string;
  /** 生效中的筛选数;> 0 时显示徽标。 */
  activeCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 开关同一行、开关之前的内容(非折叠筛选栏紧凑时留在外面的第一个控件)。 */
  leading?: ReactNode;
  /** 开关同一行右侧的内容(排序下拉、查询 / 重置)。 */
  aside?: ReactNode;
  /** 开关这一行的纵向对齐;`end` 用于 leading 是带上方标签的 FormField(开关与输入框同一底线)。缺省 `center`。 */
  align?: "center" | "end";
  children: ReactNode;
  /** 展开 / 收起的动效覆盖;缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
  testId?: string;
}

// 开关与同一行的控件同高同圆角(控件尺寸档),不是胶囊。
const TOGGLE_CLASS =
  "easy-hit inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-paper px-3 " +
  "leading-4 text-ink-soft transition-colors duration-[var(--duration-fast)] " +
  "hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))] outline-none";

/** 筛选行里按钮类开关(「筛选」开关、FilterToggleChip)按尺寸档的字号。 */
export const TOGGLE_TEXT: Record<StandardControlSize, string> = { sm: "text-caption", md: "text-body", lg: "text-body-plus" };

const CHEVRON_TRANSITION = "transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] motion-reduce:transition-none";

/** 展开 / 收起的箭头:展开时转 180°;系统减弱动效、MotionPolicy 或组件 `motion` 为 none 时不转动画。 */
export function FilterChevron({ open, motion }: { open: boolean; motion?: MotionProp }) {
  const animated = useMotionDomLevel(motion) !== "none";
  return (
    <span
      aria-hidden="true"
      data-part="chevron"
      className={`inline-flex shrink-0 ${animated ? CHEVRON_TRANSITION : ""} ${open ? "rotate-180" : ""}`.replace(/\s+/g, " ").trim()}
    >
      <Icon glyph="chevronDown" size={14} />
    </span>
  );
}

export function FilterDisclosure({ label, activeCount, open, onOpenChange, leading, aside, align = "center", children, motion, testId }: FilterDisclosureProps) {
  const panelId = `${useId()}-filters`;
  const size = useStandardControlSize();
  return (
    <>
      <div className={`flex flex-wrap ${align === "end" ? "items-end" : "items-center"} gap-2`} data-part="filter-disclosure">
        {leading}
        <button
          type="button"
          className={`${TOGGLE_CLASS} ${CONTROL_SIZE_HEIGHT_CLASS[size]} ${TOGGLE_TEXT[size]}`}
          aria-expanded={open}
          aria-controls={panelId}
          data-test-id={partId(testId, "toggle")}
          data-active-count={activeCount}
          onClick={() => onOpenChange(!open)}
        >
          <span>{label}</span>
          {activeCount > 0 && (
            <span
              className="inline-flex min-w-4 items-center justify-center rounded-full bg-action px-1 text-caption leading-4 font-medium text-on-action tabular-nums"
              data-test-id={partId(testId, "count")}
            >
              {activeCount}
            </span>
          )}
          <FilterChevron open={open} motion={motion} />
        </button>
        {aside}
      </div>
      <CollapseReveal open={open} keepMounted motion={motion} testId={testId}>
        <div id={panelId} className="flex flex-col gap-2 pt-0.5 pb-0.5">
          {children}
        </div>
      </CollapseReveal>
    </>
  );
}
