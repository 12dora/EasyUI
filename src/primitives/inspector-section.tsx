"use client";

import type { ReactNode } from "react";

import type { MotionProp } from "../motion-policy";
import { CollapseReveal } from "./collapse-reveal";
import { useDisclosure } from "./disclosure";
import { DisclosureChevron } from "./disclosure-chevron";

export interface InspectorSectionProps {
  title: string;
  children: ReactNode;
  /** 标题是折叠按钮;缺省 `false`(普通小标题,内容常显)。 */
  collapsible?: boolean;
  /** 可折叠分区首次是否展开;缺省 `true`。 */
  defaultOpen?: boolean;
  /** 分区内有问题时传 `true`:强制展开且不能折上(问题不能藏在折叠里)。 */
  forceOpen?: boolean;
  motion?: MotionProp;
  testId?: string;
  className?: string;
}

function partTestId(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

/**
 * 属性面板(设计器右栏)的一个分区:细线分隔 + `text-caption` 小标题。
 * 可折叠时标题是披露按钮(`useDisclosure`:`aria-expanded` / `aria-controls` 指向常驻面板容器,箭头旋转),
 * 正文经 `CollapseReveal` 展开 / 收起并卸载;`forceOpen` 时按钮仍在、`aria-expanded` 恒为 true,点击不收起。
 * testId:`-toggle` / `-body`。
 */
export function InspectorSection({
  title,
  children,
  collapsible = false,
  defaultOpen = true,
  forceOpen = false,
  motion,
  testId,
  className,
}: InspectorSectionProps) {
  const disclosure = useDisclosure({ defaultOpen, forceOpen });
  const body = (
    <div className="mt-3 flex flex-col gap-3" data-part="inspector-section-body" data-test-id={partTestId(testId, "body")}>
      {children}
    </div>
  );
  return (
    <section className={`border-t border-hairline-soft px-4 py-4 first:border-t-0 ${className ?? ""}`.trim()} data-part="inspector-section" data-test-id={testId}>
      {collapsible ? (
        <button
          {...disclosure.triggerProps}
          className="flex w-full cursor-pointer items-center gap-1 rounded-[var(--radius-control)] text-left text-caption font-medium text-ink-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]"
          data-part="inspector-section-toggle"
          data-test-id={partTestId(testId, "toggle")}
        >
          <DisclosureChevron open={disclosure.open} size={14} motion={motion} />
          {title}
        </button>
      ) : (
        <h3 className="text-caption font-medium text-ink-soft">{title}</h3>
      )}
      {collapsible ? (
        <div {...disclosure.panelProps}>
          <CollapseReveal open={disclosure.open} motion={motion} className="easy-collapse-overflow-open">
            {body}
          </CollapseReveal>
        </div>
      ) : (
        body
      )}
    </section>
  );
}
