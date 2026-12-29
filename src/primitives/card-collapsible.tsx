"use client";

import { Children, Fragment, isValidElement, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

import { useMotionDomLevel } from "../motion-policy";
import type { CardProps } from "./card-root";
import { CardFrame } from "./card-frame";
import { COLLAPSE_TOGGLE_BOX, CardCollapseFrameContext, SIZE_SPEC, isCardHeaderElement, type CardCollapseContextValue, type CardSize } from "./card-context";
import { CollapseReveal } from "./collapse-reveal";
import { partId } from "./test-id";

/**
 * 可折叠卡片(`Card collapsible`)的全部实现,按需分包:不可折叠的卡片 / 标题带不带这段代码。
 * - `CollapsibleCard`:展开状态(受控 / 非受控)、按标题带切分子节点、正文面板(`CollapseReveal`,收起时保持挂载);
 * - `CollapsibleTitle`:`CardHeader` 在可折叠卡片里的标题披露按钮(前置箭头、`aria-expanded` / `aria-controls`)。
 * 分包到达前 `card.tsx` / `card-header.tsx` 渲染同版面的占位(按 `open ?? defaultOpen` 展开或收起),到达后换成这里的成品。
 */

const COLLAPSE_TOP_GAP: Record<CardSize, string> = {
  sm: "pt-[var(--ui-card-header-pb,4px)]",
  md: "pt-[var(--ui-gap-lg,8px)]",
  lg: "pt-4",
};

function useCardDisclosure({ open, defaultOpen = true, onOpenChange }: Pick<CardProps, "open" | "defaultOpen" | "onOpenChange">) {
  const [inner, setInner] = useState(defaultOpen);
  const current = open ?? inner;
  const toggle = useCallback(() => {
    const next = !current;
    if (open === undefined) setInner(next);
    onOpenChange?.(next);
  }, [current, open, onOpenChange]);
  return { open: current, toggle };
}

function flattenChildren(children: ReactNode): ReactNode[] {
  const items = Children.toArray(children);
  if (items.length === 1 && isValidElement<{ children?: ReactNode }>(items[0]) && items[0].type === Fragment) {
    return Children.toArray(items[0].props.children);
  }
  return items;
}

/** 第一个被标记的标题带(`CardHeader` / `BlockHeader` / `markCardHeader`)及之前为标题区;没有标记时第一个子节点当标题区。 */
function splitCollapsibleChildren(children: ReactNode): { head: ReactNode[]; body: ReactNode[] } {
  const list = flattenChildren(children);
  const headerIndex = list.findIndex((node) => isValidElement(node) && isCardHeaderElement(node.type));
  const splitAt = headerIndex >= 0 ? headerIndex + 1 : Math.min(1, list.length);
  return { head: list.slice(0, splitAt), body: list.slice(splitAt) };
}

// 库以源码发布,由宿主打包器把 `process.env.NODE_ENV` 内联成字面量;本仓库不带 Node 类型,只声明用到的那一点。
declare const process: { readonly env: { readonly NODE_ENV?: string } };

/** 开发环境:接线检查(按需加载 `card-collapse-wiring.ts`,生产不检查)。 */
function useWarnCollapsibleWiring(props: CardProps, panelId: string | undefined): void {
  const { href, onClick } = props;
  // 每张卡一个身份(报过的问题按它记,同一张卡不重复报)。
  const card = useRef<object>({}).current;
  const clickable = Boolean(href || onClick);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    void import("./card-collapse-wiring").then((module) => module.reportCollapsibleWiring(card, clickable, panelId));
  }, [clickable, card, panelId]);
}

export function CollapsibleCard(props: CardProps) {
  const { collapsible: _collapsible, defaultOpen: _defaultOpen, open: _open, onOpenChange: _onOpenChange, children, size = "md", testId, ...rest } = props;
  const { open, toggle } = useCardDisclosure(props);
  const panelId = useId();
  const { head, body } = splitCollapsibleChildren(children);
  const controls = body.length > 0 ? panelId : undefined;
  useWarnCollapsibleWiring(props, controls);
  const frame = useMemo(() => ({ value: { open, toggle, panelId: controls, testId } satisfies CardCollapseContextValue, panel: true }), [open, toggle, controls, testId]);
  return (
    <CardCollapseFrameContext.Provider value={frame}>
      <CardFrame {...rest} size={size} testId={testId}>
        {head}
        {body.length > 0 ? (
          <div id={panelId} className={open ? "flex min-w-0 flex-1 flex-col" : "min-w-0"}>
            <CollapseReveal open={open} keepMounted className="easy-collapse-overflow-open" testId={partId(testId, "body")}>
              <div className={`flex min-w-0 flex-1 flex-col ${SIZE_SPEC[size].gap} ${COLLAPSE_TOP_GAP[size]}`}>{body}</div>
            </CollapseReveal>
          </div>
        ) : null}
      </CardFrame>
    </CardCollapseFrameContext.Provider>
  );
}

const CHEVRON_TRANSITION = "transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] motion-reduce:transition-none";

// 命中区由 `easy-hit` 外扩,焦点环用 outline-offset 外移,都不占布局宽度。
const TOGGLE_CLASS =
  `easy-hit ${COLLAPSE_TOGGLE_BOX} cursor-pointer rounded-[var(--radius-control)] border-0 bg-transparent p-0 text-left [font:inherit] text-ink outline-none ` +
  "hover:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--amber))]";

function CardDisclosureChevron({ open }: { open: boolean }) {
  const animated = useMotionDomLevel() !== "none";
  return (
    <span
      aria-hidden="true"
      data-part="card-collapse-chevron"
      className={`inline-flex shrink-0 text-ink-soft ${animated ? CHEVRON_TRANSITION : ""} ${open ? "rotate-90" : ""}`.replace(/\s+/g, " ").trim()}
    >
      {/* 同图标库 chevronRight(16px、1.75 描边);内联一份,不为一个字形引入整套图标表。 */}
      <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true" className="inline-block shrink-0">
        <path d="m9 18 6-6-6-6" />
      </svg>
    </span>
  );
}

export interface CollapsibleTitleProps {
  title: ReactNode;
  collapse: CardCollapseContextValue;
}

export function CollapsibleTitle({ title, collapse }: CollapsibleTitleProps) {
  return (
    <button
      type="button"
      className={TOGGLE_CLASS}
      aria-expanded={collapse.open}
      aria-controls={collapse.panelId}
      onClick={collapse.toggle}
      data-part="card-collapse-toggle"
      data-test-id={partId(collapse.testId, "toggle")}
    >
      <CardDisclosureChevron open={collapse.open} />
      <span className="min-w-0 truncate">{title}</span>
    </button>
  );
}
