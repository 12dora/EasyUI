"use client";

/**
 * 流程树条目的统一接线(`useTreeItem`)、共享问题文案/横幅、共享删除按钮与步骤卡片。
 * 卡片、分叉标签与分支表头共用同一套 ARIA treeitem 属性、描述 id 与点击聚焦行为。
 */
import { useId, type MouseEvent } from "react";

import { Icon } from "../icons/icon";
import { buttonClasses } from "../primitives/button-classes";
import { FEEDBACK_GLYPH, FEEDBACK_INK_ON_SOFT, FEEDBACK_SOFT_SURFACE } from "../primitives/feedback-tone";
import { hasContent } from "../primitives/has-content";
import { TruncatedText } from "../primitives/truncated-text";
import { buildItemState, flowTreeTestId, useFlowTreeView } from "./flow-tree-context";
import type { FlowTreeLabels } from "./flow-tree-labels";
import type { FlowTreeIssue, FlowTreeItemState, FlowTreeStep } from "./flow-tree-types";

const SURFACE_BASE =
  "overflow-hidden border text-left transition-[border-color,box-shadow,opacity] duration-[var(--duration-fast)] ease-[var(--ease-out-paper)]";
const SURFACE_SELECTED = "border-action ring-2 ring-action/20";
const SURFACE_IDLE = "border-hairline hover:border-hairline-strong";
const PILL_IDLE = "border-hairline-strong hover:border-ink/30";

export const TREE_ICON_BTN_CLASS = `${buttonClasses({ variant: "ghost", size: "xs", iconOnly: true })} aria-disabled:opacity-40 aria-disabled:cursor-not-allowed`;
const REMOVE_BTN_CLASS = buttonClasses({ variant: "ghost-danger", size: "xs", iconOnly: true });
/** 骑在卡片右上角:不占内容区,隐藏时卡片文字不留空位。 */
const REMOVE_CORNER_CLASS = "absolute -top-2.5 -right-2.5 z-10 inline-flex rounded-full border border-hairline-strong bg-paper";

/** 次要控件只在悬停、聚焦、选中或粗指针时显示。 */
export function controlVisibility(selected: boolean): string {
  return selected ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100";
}

export function treeSurfaceClass(selected: boolean, dimmed: boolean, variant: "card" | "pill" = "card"): string {
  const shape = variant === "pill" ? "rounded-2xl bg-paper-subtle" : "rounded-[var(--radius-surface)] bg-paper";
  const idle = variant === "pill" ? PILL_IDLE : SURFACE_IDLE;
  return `${SURFACE_BASE} ${shape} ${selected ? SURFACE_SELECTED : idle} ${dimmed ? "opacity-45" : ""}`.trim();
}

export function dataFlag(value: boolean): "true" | undefined {
  return value ? "true" : undefined;
}

/** 唯一的问题语气文案格式化:卡片、分支表头与分叉标签共用。 */
export function formatFlowTreeIssueText(
  tone: "error" | "warning",
  message: string | undefined,
  labels: FlowTreeLabels,
): string {
  const toneLabel = tone === "error" ? labels.issueError : labels.issueWarning;
  return message ? `${toneLabel}：${message}` : toneLabel;
}

export interface UseTreeItemArgs {
  readonly id: string;
  readonly label: string;
  readonly highlighted: boolean;
  readonly hasIssue: boolean;
  readonly level: number;
  readonly setSize: number;
  readonly posInSet: number;
  readonly part: "flow-tree-card" | "flow-tree-fork-tag" | "flow-tree-branch-heading";
  readonly testIdSuffix: string;
  readonly expanded?: boolean;
}

export interface TreeItemBinding {
  readonly state: FlowTreeItemState;
  readonly isActive: boolean;
  readonly tabIndex: 0 | -1;
  readonly pathDescId: string | undefined;
  readonly issueDescId: string | undefined;
  readonly treeItemProps: {
    readonly role: "treeitem";
    readonly tabIndex: 0 | -1;
    readonly "aria-label": string;
    readonly "aria-level": number;
    readonly "aria-setsize": number;
    readonly "aria-posinset": number;
    readonly "aria-selected": boolean;
    readonly "aria-expanded"?: boolean;
    readonly "aria-describedby": string | undefined;
    readonly "data-part": string;
    readonly "data-item-id": string;
    readonly "data-highlighted": "true" | undefined;
    readonly "data-dimmed": "true" | undefined;
    readonly "data-test-id": string | undefined;
    readonly onClick: (event: MouseEvent<HTMLDivElement>) => void;
  };
}

/** 卡片、分叉标签、分支表头共用的 treeitem 接线(ARIA、roving tabindex、数据钩子与点击聚焦选中)。 */
export function useTreeItem(args: UseTreeItemArgs): TreeItemBinding {
  const ctx = useFlowTreeView();
  const state = buildItemState(ctx, args.id, args.highlighted);
  const isActive = ctx.activeId === args.id;
  const tabIndex: 0 | -1 = isActive ? 0 : -1;
  const uid = useId();
  const pathDescId = state.highlighted ? `${uid}-path` : undefined;
  const issueDescId = args.hasIssue ? `${uid}-issue` : undefined;
  const describedBy = [pathDescId, issueDescId].filter(Boolean).join(" ") || undefined;

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    event.stopPropagation();
    ctx.focusElement(event.currentTarget);
    ctx.onSelect?.(args.id);
  };

  return {
    state,
    isActive,
    tabIndex,
    pathDescId,
    issueDescId,
    treeItemProps: {
      role: "treeitem",
      tabIndex,
      "aria-label": args.label,
      "aria-level": args.level,
      "aria-setsize": args.setSize,
      "aria-posinset": args.posInSet,
      "aria-selected": state.selected,
      ...(args.expanded !== undefined ? { "aria-expanded": args.expanded } : {}),
      "aria-describedby": describedBy,
      "data-part": args.part,
      "data-item-id": args.id,
      "data-highlighted": dataFlag(state.highlighted),
      "data-dimmed": dataFlag(state.dimmed),
      "data-test-id": flowTreeTestId(ctx.testId, args.testIdSuffix),
      onClick,
    },
  };
}

/** 高亮路径的读屏文字(仅当处于高亮路径时渲染)。 */
export function FlowTreeOnPathText({ id }: { id: string | undefined }) {
  const ctx = useFlowTreeView();
  if (!id) return null;
  return (
    <span id={id} className="sr-only">
      {ctx.labels.onPath}
    </span>
  );
}

/** 卡片与分支表头共用的底部问题区:以图标 + 语气文字 + 原因呈现,不单靠颜色区分。 */
export function FlowTreeIssueBanner({
  id,
  tone,
  text,
}: {
  id?: string;
  tone: "error" | "warning";
  text: string;
}) {
  const ink = FEEDBACK_INK_ON_SOFT[tone].text;
  const surface = FEEDBACK_SOFT_SURFACE[tone];
  return (
    <div
      id={id}
      data-part="flow-tree-issue"
      data-tone={tone}
      className={`flex items-start gap-1.5 border-t px-2.5 py-1.5 text-caption ${surface} ${ink}`}
    >
      <Icon glyph={FEEDBACK_GLYPH[tone]} size={14} className="mt-0.5 shrink-0" />
      <span className="min-w-0 break-words">{text}</span>
    </div>
  );
}

export interface CornerRemoveProps {
  ownerId: string;
  label: string;
  tabIndex: number;
  selected: boolean;
}

/** 卡片、分叉标签与分支表头共用的右上角删除按钮(唯一实现与可见性规则)。 */
export function FlowTreeCornerRemove({ ownerId, label, tabIndex, selected }: CornerRemoveProps) {
  const ctx = useFlowTreeView();
  return (
    <span className={`${REMOVE_CORNER_CLASS} ${controlVisibility(selected)}`}>
      <button
        type="button"
        tabIndex={tabIndex}
        aria-label={ctx.labels.remove(label)}
        title={ctx.labels.remove(label)}
        data-control-owner={ownerId}
        data-control-name="remove"
        data-test-id={flowTreeTestId(ctx.testId, `remove-${ownerId}`)}
        className={`${REMOVE_BTN_CLASS} rounded-full`}
        onClick={(event) => {
          event.stopPropagation();
          ctx.onRemove?.(ownerId);
        }}
      >
        <Icon glyph="x" size={14} />
      </button>
    </span>
  );
}

export interface FlowTreeCardProps {
  step: FlowTreeStep;
  highlighted: boolean;
  level: number;
  setSize: number;
  posInSet: number;
}

function FlowTreeCardTitle({ step }: { step: FlowTreeStep }) {
  return (
    <div data-part="flow-tree-card-title" className="flex items-center gap-1.5 bg-paper-subtle px-3 py-2">
      {step.icon ? <Icon glyph={step.icon} size={16} className="shrink-0 text-ink-soft" /> : null}
      <TruncatedText focusable={false} data-part="flow-tree-card-label" className="min-w-1/2 flex-1 text-body font-medium text-ink">
        {step.label}
      </TruncatedText>
      {step.typeLabel ? (
        <span data-part="flow-tree-card-type" className="min-w-0 shrink truncate text-caption text-ink-soft">
          {step.typeLabel}
        </span>
      ) : null}
    </div>
  );
}

/** 步骤卡片:库绘制标题区(图标、名称、类型)与可选正文区(12px 内边距),问题横幅独立置底。 */
export function FlowTreeCard({ step, highlighted, level, setSize, posInSet }: FlowTreeCardProps) {
  const ctx = useFlowTreeView();
  const issue: FlowTreeIssue | null = ctx.issues?.[step.id] ?? null;
  const item = useTreeItem({
    id: step.id,
    label: step.label,
    highlighted,
    hasIssue: Boolean(issue),
    level,
    setSize,
    posInSet,
    part: "flow-tree-card",
    testIdSuffix: `card-${step.id}`,
  });
  const canRemove = ctx.editable && Boolean(ctx.onRemove) && !step.pinned;
  const body = ctx.renderStep ? ctx.renderStep(step, item.state) : null;
  const hasBody = hasContent(body);

  return (
    <div className="group relative shrink-0" style={{ width: ctx.stepWidth }}>
      <div
        {...item.treeItemProps}
        style={{ width: ctx.stepWidth }}
        className={`cursor-pointer ${treeSurfaceClass(item.state.selected, item.state.dimmed)}`}
      >
        <FlowTreeCardTitle step={step} />
        {hasBody ? (
          <div data-part="flow-tree-card-body" className="border-t border-hairline bg-paper p-3">
            {body}
          </div>
        ) : null}
        <FlowTreeOnPathText id={item.pathDescId} />
        {issue ? (
          <FlowTreeIssueBanner
            id={item.issueDescId}
            tone={issue.tone}
            text={formatFlowTreeIssueText(issue.tone, issue.message, ctx.labels)}
          />
        ) : null}
      </div>
      {canRemove ? (
        <FlowTreeCornerRemove ownerId={step.id} label={step.label} tabIndex={item.tabIndex} selected={item.state.selected} />
      ) : null}
    </div>
  );
}
