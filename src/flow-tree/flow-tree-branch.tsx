"use client";

/**
 * 分支表头与折叠占位按钮。
 * 表头采用胶囊形态(圆角 16px、约 32px 高、轻背景)与步骤卡片在形状上区分,仍严格等宽 `stepWidth`;
 * 含左移、右移、折叠/展开与删除控件,禁用方向用 `aria-disabled` 保持可聚焦。
 */
import type { MouseEvent } from "react";

import { Icon } from "../icons/icon";
import { buttonClasses } from "../primitives/button-classes";
import { TruncatedText } from "../primitives/truncated-text";
import { flowTreeTestId, useFlowTreeView } from "./flow-tree-context";
import {
  controlVisibility,
  dataFlag,
  FlowTreeCornerRemove,
  FlowTreeIssueBanner,
  FlowTreeOnPathText,
  formatFlowTreeIssueText,
  TREE_ICON_BTN_CLASS,
  treeSurfaceClass,
  useTreeItem,
} from "./flow-tree-item";
import type { FlowTreeLabels } from "./flow-tree-labels";
import { branchNestedIssueTone, branchOrderPosition, canMoveBranch } from "./flow-tree-model";
import type { FlowTreeBranch, FlowTreeIssue, FlowTreeItemState } from "./flow-tree-types";

function resolveBranchIssue(
  ownIssue: FlowTreeIssue | null,
  nestedTone: "error" | "warning" | null,
  collapsed: boolean,
  labels: FlowTreeLabels,
): { tone: "error" | "warning"; text: string } | null {
  if (collapsed && nestedTone === "error" && ownIssue?.tone === "warning") {
    return {
      tone: "error",
      text: `${labels.nestedIssueError}；${formatFlowTreeIssueText(ownIssue.tone, ownIssue.message, labels)}`,
    };
  }
  if (ownIssue) {
    return { tone: ownIssue.tone, text: formatFlowTreeIssueText(ownIssue.tone, ownIssue.message, labels) };
  }
  if (!collapsed || !nestedTone) return null;
  return {
    tone: nestedTone,
    text: nestedTone === "error" ? labels.nestedIssueError : labels.nestedIssueWarning,
  };
}

function BranchHeadingBody({
  branch,
  state,
  orderNumber,
  pathDescId,
}: {
  branch: FlowTreeBranch;
  state: FlowTreeItemState;
  orderNumber: number | null;
  pathDescId: string | undefined;
}) {
  const ctx = useFlowTreeView();
  return (
    <div className={`flex min-h-8 items-center gap-1.5 py-1 pr-11 text-label font-medium text-ink ${orderNumber !== null ? "pl-2" : "pl-3"}`}>
      {orderNumber !== null ? (
        <span
          aria-hidden="true"
          data-part="flow-tree-branch-order"
          className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-hairline-strong bg-paper text-caption font-medium tabular-nums text-ink-soft"
        >
          {orderNumber}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        {ctx.renderBranch ? (
          ctx.renderBranch(branch, state)
        ) : (
          <TruncatedText focusable={false} className="text-label font-medium text-ink">
            {branch.label}
          </TruncatedText>
        )}
      </div>
      <FlowTreeOnPathText id={pathDescId} />
    </div>
  );
}

interface BranchMoveButtonsProps {
  branch: FlowTreeBranch;
  branches: readonly FlowTreeBranch[];
  branchIndex: number;
  ordered: boolean;
  tabIndex: number;
}

function BranchMoveButtons({ branch, branches, branchIndex, ordered, tabIndex }: BranchMoveButtonsProps) {
  const ctx = useFlowTreeView();
  const canLeft = canMoveBranch(branches, branchIndex, -1);
  const canRight = canMoveBranch(branches, branchIndex, 1);
  const move = (event: MouseEvent<HTMLButtonElement>, delta: -1 | 1, allowed: boolean) => {
    event.stopPropagation();
    if (allowed) ctx.onMoveBranch?.({ branchId: branch.id, branches, index: branchIndex, ordered, delta });
  };

  return (
    <>
      <button
        type="button"
        tabIndex={tabIndex}
        aria-label={ctx.labels.moveBranchLeft(branch.label)}
        aria-disabled={dataFlag(!canLeft)}
        title={ctx.labels.moveBranchLeft(branch.label)}
        data-control-owner={branch.id}
        data-control-name="move-left"
        data-test-id={flowTreeTestId(ctx.testId, `move-left-${branch.id}`)}
        className={TREE_ICON_BTN_CLASS}
        onClick={(event) => move(event, -1, canLeft)}
      >
        <Icon glyph="chevronLeft" size={14} />
      </button>
      <button
        type="button"
        tabIndex={tabIndex}
        aria-label={ctx.labels.moveBranchRight(branch.label)}
        aria-disabled={dataFlag(!canRight)}
        title={ctx.labels.moveBranchRight(branch.label)}
        data-control-owner={branch.id}
        data-control-name="move-right"
        data-test-id={flowTreeTestId(ctx.testId, `move-right-${branch.id}`)}
        className={TREE_ICON_BTN_CLASS}
        onClick={(event) => move(event, 1, canRight)}
      >
        <Icon glyph="chevronRight" size={14} />
      </button>
    </>
  );
}

interface BranchControlsBarProps {
  branch: FlowTreeBranch;
  branches: readonly FlowTreeBranch[];
  branchIndex: number;
  ordered: boolean;
  collapsed: boolean;
  tabIndex: number;
  selected: boolean;
  showMove: boolean;
}

function BranchControlsBar({
  branch,
  branches,
  branchIndex,
  ordered,
  collapsed,
  tabIndex,
  selected,
  showMove,
}: BranchControlsBarProps) {
  const ctx = useFlowTreeView();
  const collapseLabel = collapsed ? ctx.labels.expandBranch(branch.label) : ctx.labels.collapseBranch(branch.label);

  return (
    <div className="absolute top-1 right-4 flex items-center">
      {showMove ? (
        <span className={`inline-flex items-center rounded-full bg-paper-subtle ${controlVisibility(selected)}`}>
          <BranchMoveButtons
            branch={branch}
            branches={branches}
            branchIndex={branchIndex}
            ordered={ordered}
            tabIndex={tabIndex}
          />
        </span>
      ) : null}
      <button
        type="button"
        tabIndex={tabIndex}
        aria-label={collapseLabel}
        title={collapseLabel}
        data-control-owner={branch.id}
        data-control-name="collapse"
        data-test-id={flowTreeTestId(ctx.testId, `collapse-${branch.id}`)}
        className={`${TREE_ICON_BTN_CLASS} rounded-full`}
        onClick={(event) => {
          event.stopPropagation();
          ctx.onToggleCollapse(branch.id);
        }}
      >
        <Icon glyph={collapsed ? "chevronDown" : "chevronUp"} size={14} />
      </button>
    </div>
  );
}

export interface FlowTreeBranchHeadingProps {
  branch: FlowTreeBranch;
  branches: readonly FlowTreeBranch[];
  branchIndex: number;
  ordered: boolean;
  collapsed: boolean;
  highlighted: boolean;
  level: number;
}

function branchOrderNumber(ordered: boolean, branches: readonly FlowTreeBranch[], index: number): number | null {
  return ordered ? (branchOrderPosition(branches, index, true)?.position ?? null) : null;
}

/** 分支表头:整枚胶囊为 `role="treeitem"` 且严格等宽 `stepWidth`。 */
export function FlowTreeBranchHeading({
  branch,
  branches,
  branchIndex,
  ordered,
  collapsed,
  highlighted,
  level,
}: FlowTreeBranchHeadingProps) {
  const ctx = useFlowTreeView();
  const nestedTone = collapsed ? branchNestedIssueTone(branch, ctx.issues) : null;
  const issueDisplay = resolveBranchIssue(ctx.issues?.[branch.id] ?? null, nestedTone, collapsed, ctx.labels);
  const orderNumber = branchOrderNumber(ordered, branches, branchIndex);
  const accessibleLabel =
    orderNumber !== null ? `${ctx.labels.branchOrder(orderNumber)} ${branch.label}` : branch.label;
  const item = useTreeItem({
    id: branch.id,
    label: accessibleLabel,
    highlighted,
    hasIssue: Boolean(issueDisplay),
    level,
    setSize: branches.length,
    posInSet: branchIndex + 1,
    part: "flow-tree-branch-heading",
    testIdSuffix: `branch-${branch.id}`,
    expanded: !collapsed,
  });
  const canEditBranch = ctx.editable && !branch.pinned;
  const showMove = canEditBranch && Boolean(ctx.onMoveBranch);
  const showRemove = canEditBranch && Boolean(ctx.onRemove);

  return (
    <div className="group relative shrink-0" style={{ width: ctx.stepWidth }}>
      <div
        {...item.treeItemProps}
        style={{ width: ctx.stepWidth }}
        className={`cursor-pointer ${treeSurfaceClass(item.state.selected, item.state.dimmed, "pill")}`}
      >
        <BranchHeadingBody
          branch={branch}
          state={item.state}
          orderNumber={orderNumber}
          pathDescId={item.pathDescId}
        />
        {issueDisplay ? (
          <FlowTreeIssueBanner id={item.issueDescId} tone={issueDisplay.tone} text={issueDisplay.text} />
        ) : null}
      </div>
      <BranchControlsBar
        branch={branch}
        branches={branches}
        branchIndex={branchIndex}
        ordered={ordered}
        collapsed={collapsed}
        tabIndex={item.tabIndex}
        selected={item.state.selected}
        showMove={showMove}
      />
      {showRemove ? (
        <FlowTreeCornerRemove ownerId={branch.id} label={branch.label} tabIndex={item.tabIndex} selected={item.state.selected} />
      ) : null}
    </div>
  );
}

/** 分支折叠后的占位按钮(「展开 N 个步骤」),归属该分支表头。 */
export function FlowTreeCollapsedBranchButton({
  branchId,
  cardCount,
}: {
  branchId: string;
  cardCount: number;
}) {
  const ctx = useFlowTreeView();
  return (
    <button
      type="button"
      tabIndex={ctx.activeId === branchId ? 0 : -1}
      data-control-owner={branchId}
      data-control-name="expand-body"
      data-test-id={flowTreeTestId(ctx.testId, `expand-${branchId}`)}
      className={buttonClasses({ variant: "outline", size: "sm" })}
      onClick={(event) => {
        event.stopPropagation();
        ctx.onToggleCollapse(branchId);
      }}
    >
      {ctx.labels.expandSteps(cardCount)}
    </button>
  );
}
