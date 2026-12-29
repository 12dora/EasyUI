"use client";

/**
 * 分叉点标签与旁侧控件:标签严格居中于主干且不超过 `stepWidth - 88`,
 * 右上角共用圆角删除按钮,右侧 12px 放置轮廓文字「添加分支」按钮。
 */
import { Icon } from "../icons/icon";
import { buttonClasses } from "../primitives/button-classes";
import { FEEDBACK_GLYPH, FEEDBACK_ICON_ON_PAPER } from "../primitives/feedback-tone";
import { flowTreeTestId, useFlowTreeView } from "./flow-tree-context";
import {
  FlowTreeCornerRemove,
  FlowTreeOnPathText,
  formatFlowTreeIssueText,
  useTreeItem,
} from "./flow-tree-item";
import type { FlowTreeForkLayout } from "./flow-tree-model";
import type { FlowTreeIssue } from "./flow-tree-types";

const FORK_TAG_BASE =
  "inline-flex max-w-full items-center gap-1.5 rounded-[var(--radius-control)] border bg-paper px-2.5 py-1 text-caption font-medium text-ink transition-[border-color,box-shadow,opacity] duration-[var(--duration-fast)] ease-[var(--ease-out-paper)]";
const FORK_ADD_CLASS = buttonClasses({ variant: "outline", size: "xs" });

function forkTagClass(selected: boolean, dimmed: boolean): string {
  const border = selected
    ? "border-action ring-2 ring-action/20"
    : "border-hairline-strong hover:border-ink/30";
  return `cursor-pointer ${FORK_TAG_BASE} ${border} ${dimmed ? "opacity-45" : ""}`.trim();
}

function ForkTagIssue({ id, issue }: { id: string; issue: FlowTreeIssue }) {
  const ctx = useFlowTreeView();
  const fullText = formatFlowTreeIssueText(issue.tone, issue.message, ctx.labels);
  return (
    <span className={`inline-flex shrink-0 items-center ${FEEDBACK_ICON_ON_PAPER[issue.tone].text}`} title={fullText}>
      <Icon glyph={FEEDBACK_GLYPH[issue.tone]} size={14} />
      <span id={id} className="sr-only">
        {fullText}
      </span>
    </span>
  );
}

export interface FlowTreeForkTagProps {
  fork: FlowTreeForkLayout;
  level: number;
  setSize: number;
  posInSet: number;
}

export function FlowTreeForkTag({ fork, level, setSize, posInSet }: FlowTreeForkTagProps) {
  const ctx = useFlowTreeView();
  const { step } = fork;
  const issue = ctx.issues?.[step.id] ?? null;
  const item = useTreeItem({
    id: step.id,
    label: step.label,
    highlighted: fork.highlighted,
    hasIssue: Boolean(issue),
    level,
    setSize,
    posInSet,
    part: "flow-tree-fork-tag",
    testIdSuffix: `fork-${step.id}`,
  });
  const showAdd = ctx.editable && Boolean(ctx.onAddBranch);
  const showRemove = ctx.editable && Boolean(ctx.onRemove) && !step.pinned;

  return (
    <div className="group relative inline-flex max-w-full shrink-0 items-center justify-center">
      <div
        {...item.treeItemProps}
        style={{ maxWidth: Math.max(0, ctx.stepWidth - 88) }}
        className={forkTagClass(item.state.selected, item.state.dimmed)}
      >
        {issue && item.issueDescId ? <ForkTagIssue id={item.issueDescId} issue={issue} /> : null}
        <span className="min-w-0 truncate">{step.label}</span>
        <FlowTreeOnPathText id={item.pathDescId} />
      </div>
      {showRemove ? (
        <FlowTreeCornerRemove ownerId={step.id} label={step.label} tabIndex={item.tabIndex} selected={item.state.selected} />
      ) : null}
      {showAdd ? (
        <div className="absolute top-1/2 left-full flex -translate-y-1/2 items-center pl-3">
          <button
            type="button"
            tabIndex={item.tabIndex}
            aria-label={ctx.labels.addBranch}
            title={ctx.labels.addBranch}
            data-control-owner={step.id}
            data-control-name="add-branch"
            data-test-id={flowTreeTestId(ctx.testId, `add-branch-${step.id}`)}
            className={FORK_ADD_CLASS}
            onClick={(event) => {
              event.stopPropagation();
              ctx.onAddBranch?.(step.id);
            }}
          >
            <Icon glyph="plus" size={14} />
            <span>{ctx.labels.addBranchShort}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
